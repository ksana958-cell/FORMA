import '../public/athletic.js';
const A=globalThis.FORMA3;
function decodeWorkout({exercises_json,context,...rest}){
 return {...rest,...JSON.parse(context||'{}'),exercises:JSON.parse(exercises_json)};
}
/** FORMA API: Telegram auth, SQLite journal, private progress photos, Telegram reminders. Compatible with BotHost. */
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(message,status=400)=>json({error:message},status);
const bounded=(x,min,max)=>Number.isFinite(Number(x))?Math.max(min,Math.min(max,Number(x))):min;
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
const validDay=v=>typeof v==='string'&&dayPattern.test(v)&&A.validDate(v);
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{8,64}$/.test(id);
const readBody=async(request,max=90000)=>{const length=Number(request.headers.get('content-length')||0);if(length>max)throw Error('Слишком большой запрос');const text=await request.text();if(text.length>max)throw Error('Слишком большой запрос');return JSON.parse(text);};
async function hmac(key,input){const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(input)));}
function sameHex(bytes,hash){if(!/^[a-f0-9]{64}$/i.test(hash||''))return false;const target=Uint8Array.from(hash.match(/../g).map(x=>parseInt(x,16)));let diff=0;for(let i=0;i<bytes.length;i++)diff|=bytes[i]^target[i];return diff===0;}
async function authUser(request,env){
 if(!env.BOT_TOKEN)throw Object.assign(Error('Не задан BOT_TOKEN'),{status:503});
 if(!env.OWNER_TELEGRAM_ID)throw Object.assign(Error('Задайте OWNER_TELEGRAM_ID в переменных BotHost'),{status:503});
 const raw=request.headers.get('X-Telegram-Init-Data')||'';if(!raw||raw.length>7000)throw Object.assign(Error('Открой приложение внутри Telegram'),{status:401});
 // HMAC validation: remove only `hash`. Telegram's additional `signature` field
 // is itself covered by the bot-token hash (unlike third-party Ed25519 validation).
 const params=new URLSearchParams(raw);
 const given=params.get('hash');
 params.delete('hash');
 const check=Array.from(params.entries())
   .sort(([a],[b])=>a<b?-1:a>b?1:0)
   .map(([k,v])=>`${k}=${v}`).join('\n');
 const key=await hmac(new TextEncoder().encode('WebAppData'),env.BOT_TOKEN);
 const expected=await hmac(key,check);
 if(!sameHex(expected,given)){
   console.warn('[FORMA] Telegram signature mismatch');
   throw Object.assign(Error('Подпись Telegram не прошла проверку'),{status:401});
 }
 const t=Number(params.get('auth_date'));const now=Math.floor(Date.now()/1000);if(!t||t>now+60||now-t>86400)throw Object.assign(Error('Сессия истекла — открой Mini App снова'),{status:401});
 let user;try{user=JSON.parse(params.get('user')||'null')}catch{};if(!user?.id)throw Object.assign(Error('В Telegram не найден пользователь'),{status:401});
 if(String(user.id)!==String(env.OWNER_TELEGRAM_ID))throw Object.assign(Error('Приложение доступно только владельцу'),{status:403});
 return {id:String(user.id),first_name:String(user.first_name||'Спортсмен').slice(0,64)};
}
async function ensureUser(env,user){await env.DB.prepare('INSERT INTO users(user_id, first_name) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET first_name = excluded.first_name').bind(user.id,user.first_name).run();}
async function telegram(env,method,payload){const res=await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await res.json().catch(()=>({ok:false}));if(!res.ok||!data.ok)throw Error('Ошибка Telegram: '+(data.description||res.status));return data;}
async function onTelegram(request,env){
 if(!env.BOT_TOKEN||!env.WEBHOOK_SECRET)return fail('Bot не настроен',503);
 if(request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.WEBHOOK_SECRET)return fail('Forbidden',403);
 let update;try{update=await readBody(request,150000)}catch{return fail('Invalid update')};
 const msg=update.message;if(msg?.chat?.type==='private'&&typeof msg.text==='string'&&msg.text.startsWith('/start')){
   const id=String(msg.from?.id||'');const allowed=env.OWNER_TELEGRAM_ID&&id===String(env.OWNER_TELEGRAM_ID);
   if(!allowed){await telegram(env,'sendMessage',{chat_id:msg.chat.id,text:env.OWNER_TELEGRAM_ID?'Этот бот персональный и не принимает других пользователей.':`Привет! Твой Telegram ID: ${id}\nУкажи его как секрет OWNER_TELEGRAM_ID в переменных BotHost, затем перезапусти /start.`});return json({ok:true});}
   await ensureUser(env,{id,first_name:msg.from?.first_name||'Спортсмен'});
   await env.DB.prepare('UPDATE users SET chat_id = ? WHERE user_id = ?').bind(String(msg.chat.id),id).run();
   const keyboard=env.APP_URL?{inline_keyboard:[[{text:'Открыть FORMA ↗',web_app:{url:env.APP_URL}}]]}:undefined;
   await telegram(env,'sendMessage',{chat_id:msg.chat.id,text:'FORMA 🩷\n\nТвой дневник тренировок готов. Открывай приложение, отмечай подходы и следи за прогрессом.\n\nНапоминания включаются в настройках приложения.',...(keyboard?{reply_markup:keyboard}:{})});
 }
 return json({ok:true});
}
async function handleApi(request,env){
 const path=new URL(request.url).pathname,method=request.method.toUpperCase();
 if(path==='/api/health')return json({ok:true,version:'3.2.0',telegramConfigured:!!env.BOT_TOKEN,databaseConfigured:!!env.DB});
 const user=await authUser(request,env);if(!env.DB)return fail('База данных SQLite не подключена',503);
 await ensureUser(env,user);const uid=user.id;
 if(path==='/api/bootstrap'&&method==='GET'){
  const [settings,workouts,weights]=await Promise.all([
   env.DB.prepare('SELECT user_id,first_name,timezone,reminder_enabled,reminder_time,prefs FROM users WHERE user_id = ?').bind(uid).first(),
   env.DB.prepare('SELECT * FROM workouts WHERE user_id=? ORDER BY date DESC, completed_at DESC,id DESC LIMIT 200').bind(uid).all(),
   env.DB.prepare('SELECT date,kg FROM weights WHERE user_id=? ORDER BY date DESC').bind(uid).all()
  ]);
  return json({user:{...settings,prefs:JSON.parse(settings.prefs)},workouts:workouts.results.map(decodeWorkout),weights:weights.results||[]});
 }
 if(path==='/api/archive'&&method==='GET'){
  const offset=Number(new URL(request.url).searchParams.get('offset'));
  if(!Number.isSafeInteger(offset)||offset<0)return fail('Неверная страница');
  const page=await env.DB.prepare('SELECT * FROM workouts WHERE user_id=? ORDER BY date DESC, completed_at DESC,id DESC LIMIT 200 OFFSET ?').bind(uid,offset).all();
  return json({workouts:page.results.map(decodeWorkout)});
 }
 if(path==='/api/v2/bootstrap'&&method==='GET'){
  const [waists,lower,photos,more]=await Promise.all([
   env.DB.prepare('SELECT date,cm FROM waists WHERE user_id=? ORDER BY date DESC').bind(uid).all(),
   env.DB.prepare('SELECT date,cm FROM lower_abdomen WHERE user_id=? ORDER BY date DESC').bind(uid).all(),
   env.DB.prepare('SELECT id,date,angle FROM progress_photos WHERE user_id=? ORDER BY date DESC LIMIT 64').bind(uid).all(),
   env.DB.prepare('SELECT date,metric,value FROM progress_metrics WHERE user_id=? ORDER BY date DESC').bind(uid).all()
  ]);
  return json({metrics:more.results||[],waists:waists.results||[],lower:lower.results||[],photos:photos.results||[]});
 }
 if(path==='/api/measurements'&&method==='POST'){
  const b=await readBody(request,2000);if(!validDay(b.date))return fail('Некорректная дата');
  const metrics=[
   ['kg','weights','kg',30,300],
   ['cm','waists','cm',40,200],
   ['lowerCm','lower_abdomen','cm',40,200],
   ['chest',null,null,40,220],['arm',null,null,10,90],['shoulders',null,null,50,250],['thigh',null,null,20,130],['forearm',null,null,10,80],['forearmLeft',null,null,10,80],['forearmRight',null,null,10,80],
   ['maxPull',null,null,0,100],['maxPush',null,null,0,500],['height',null,null,100,250]
  ].filter(([key])=>b[key]!==undefined);
  if(!metrics.length)return fail('Укажи хотя бы один замер');
  if(metrics.some(([key,,,min,max])=>!Number.isFinite(+b[key])||+b[key]<min||+b[key]>max))return fail('Проверь значения замеров');
  if(['maxPull','maxPush'].some(k=>b[k]!==undefined&&!Number.isInteger(+b[k])))return fail('Укажи целое число повторов');
  for(const [key,table,column] of metrics){
   if(!table){
    await env.DB.prepare('INSERT INTO progress_metrics(user_id,date,metric,value) VALUES(?,?,?,?) ON CONFLICT(user_id,date,metric) DO UPDATE SET value=excluded.value').bind(uid,b.date,key,+b[key]).run();
    continue;
   }
   await env.DB.prepare(`INSERT INTO ${table}(user_id,date,${column}) VALUES(?,?,?) ON CONFLICT(user_id,date) DO UPDATE SET ${column}=excluded.${column}`).bind(uid,b.date,+b[key]).run();
  }
  return json({ok:true});
 }
 if(path==='/api/progress-photos'&&method==='POST'){
  if(!env.MEDIA)return fail('Хранилище фотографий не настроено. Проверь DATA_DIR на BotHost.',503);
  const b=await readBody(request,450000);if(!validId(b.id)||!validDay(b.date)||typeof b.image!=='string'||b.image.length>400000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(b.image))return fail('Неверный формат фото');
  const angle=b.angle??'other';
  if(!['front','side','back','target','other','forearmLeft','forearmRight'].includes(angle))return fail('Неизвестный ракурс');
  let bytes;
  try{bytes=Uint8Array.from(atob(b.image.split(',')[1]),c=>c.charCodeAt(0))}catch{return fail('Неверный формат')}
  if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail('Нужен JPEG');
  if(bytes.length>300000)return fail('Фото слишком большое');
  const count=await env.DB.prepare('SELECT COUNT(*) AS cnt FROM progress_photos WHERE user_id=?').bind(uid).first();if((count?.cnt||0)>=64)return fail('Максимум 64 фотографий');
  const objKey=`${uid}/${b.id}.jpg`;await env.MEDIA.put(objKey,bytes,{httpMetadata:{contentType:'image/jpeg'}});
  try{
   await env.DB.prepare('INSERT INTO progress_photos(id,user_id,date,object_key,created_at,angle) VALUES(?,?,?,?,?,?)').bind(b.id,uid,b.date,objKey,new Date().toISOString(),angle).run();
  }catch(err){await env.MEDIA.delete(objKey);throw err;}
  return json({ok:true});
 }
 if(path.startsWith('/api/progress-photos/')&&method==='DELETE'){
  const id=path.slice('/api/progress-photos/'.length);if(!validId(id))return fail('Неверный ID');
  const rec=await env.DB.prepare('SELECT object_key FROM progress_photos WHERE id=? AND user_id=?').bind(id,uid).first();if(!rec)return fail('Фото не найдено',404);
  await env.DB.prepare('DELETE FROM progress_photos WHERE id=? AND user_id=?').bind(id,uid).run();
  if(env.MEDIA)await env.MEDIA.delete(rec.object_key);return json({ok:true});
 }
 if(path.startsWith('/api/progress-photos/')&&method==='GET'){
  if(!env.MEDIA)return fail('Фотохранилище не подключено',503);
  const id=path.slice('/api/progress-photos/'.length);if(!validId(id))return fail('Неверный ID');
  const rec=await env.DB.prepare('SELECT object_key FROM progress_photos WHERE id=? AND user_id=?').bind(id,uid).first();if(!rec)return fail('Фото не найдено',404);
  const obj=await env.MEDIA.get(rec.object_key);if(!obj)return fail('Фото отсутствует в хранилище',404);
  const array=new Uint8Array(await obj.arrayBuffer());let result='';for(let i=0;i<array.length;i+=8192)result+=String.fromCharCode(...array.slice(i,i+8192));return json({image:'data:image/jpeg;base64,'+btoa(result)});
 }
 if(path==='/api/workouts'&&method==='POST'){
  const b=await readBody(request,35000);if(!validId(b.id)||!validDay(b.date)||!['mon','tue','wed','thu','fri'].includes(b.day_id)||!Array.isArray(b.exercises)||b.exercises.length>15)return fail('Некорректная тренировка');
  const context={};
  if(b.program_version==='athletic-3'){
   if(!Number.isInteger(b.week)||b.week<1||b.week>12||!['standard','short','easy','yuta'].includes(b.mode))return fail('Проверь неделю и режим');
   Object.assign(context,{program_version:b.program_version,week:b.week,mode:b.mode,tiredGrip:b.tiredGrip===true});
  }
  if(b.exercises.some(r=>!r||typeof r.key!=='string'||!/^[a-zA-Z][a-zA-Z0-9]{0,49}$/.test(r.key)||!Array.isArray(r.sets)||!r.sets.length||r.sets.some(v=>!v)||Array.isArray(r.assigned)&&r.assigned.some(v=>!v)))return fail('Проверь упражнения');
  const levels=['start','steady','mon8','mon10','mon13','mon15','mon16','thu8','thu10','thu12','thu15','thu18','thu20','test'];
  for(const r of b.exercises.filter(x=>x.key==='rope')){
   if(!levels.includes(r.level??'start')||r.sets.length!==1)return fail('Проверь режим скакалки');
   const test=r.level==='test';
   if(r.sets[0].done&&(test||r.jumps!=null)&&(!Number.isInteger(r.jumps)||r.jumps<1||r.jumps>(test?600:30000)))return fail('Проверь число прыжков');
  }
  const exercises=b.exercises.map(x=>({
   ...(['easy','ok','hard','limit','pain'].includes(x.effort)?{effort:x.effort}:{}),
   ...(Array.isArray(x.assigned)?{assigned:x.assigned.slice(0,12).map(v=>({reps:bounded(v.reps,1,300),weight:bounded(v.weight,0,15)}))}:{}),
   ...(x.key==='rope'?{level:x.level??'start',...(x.sets[0].done&&x.jumps!=null?{jumps:x.jumps}:{})}:{}),key:String(x.key||'').slice(0,50),sets:Array.isArray(x.sets)?x.sets.slice(0,12).map(s=>({reps:bounded(s.reps,0,300),weight:bounded(s.weight,0,100),done:!!s.done})):[]}));
  await env.DB.prepare('INSERT OR IGNORE INTO workouts (id,user_id,date,day_id,duration_sec,exercises_json,completed_at,context) VALUES (?,?,?,?,?,?,?,?)').bind(b.id,uid,b.date,b.day_id,Math.round(bounded(b.duration_sec,0,20000)),JSON.stringify(exercises),new Date().toISOString(),JSON.stringify(context)).run();return json({ok:true});
 }
 if(path.startsWith('/api/workouts/')&&method==='DELETE'){
  const id=decodeURIComponent(path.slice('/api/workouts/'.length));if(!validId(id))return fail('Некорректный идентификатор');
  const row=await env.DB.prepare('SELECT exercises_json FROM workouts WHERE id=? AND user_id=?').bind(id,uid).first();
  if(!row)return fail('Запись не найдена',404);
  if(JSON.parse(row.exercises_json||'[]').length)return fail('Можно удалить только ручную отметку',403);
  await env.DB.prepare('DELETE FROM workouts WHERE id=? AND user_id=?').bind(id,uid).run();return json({ok:true});
 }
 if(path==='/api/settings'&&method==='POST'){
  const b=await readBody(request);const time=String(b.reminder_time||'18:00');if(!/^(?:[01][0-9]|2[0-3]):(?:00|15|30|45)$/.test(time))return fail('Время напоминания должно быть с 00:00 до 23:45 с шагом в 15 минут');
  let tz=String(b.timezone||'Europe/Moscow').slice(0,90);try{new Intl.DateTimeFormat('en',{timeZone:tz})}catch{tz='Europe/Moscow'}
  if(b.prefs!==undefined&&!A.valid(b.prefs))return fail('Проверь календарь и снаряжение');
  await env.DB.prepare('UPDATE users SET prefs=COALESCE(?,prefs),reminder_enabled=?,reminder_time=?,timezone=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?').bind(b.prefs?JSON.stringify(b.prefs):null,b.reminder_enabled?1:0,time,tz,uid).run();return json({ok:true});
 }
 if(path==='/api/weight'&&method==='POST'){
  const b=await readBody(request);if(!validDay(b.date)||bounded(b.kg,0,500)<30||bounded(b.kg,0,500)>300)return fail('Неверный вес или дата');await env.DB.prepare('INSERT INTO weights(user_id,date,kg) VALUES(?,?,?) ON CONFLICT(user_id,date) DO UPDATE SET kg=excluded.kg').bind(uid,b.date,bounded(b.kg,30,300)).run();return json({ok:true});
 }
 return fail('Маршрут не найден',404);
}
export async function runReminders(env,now=new Date()){if(!env.DB||!env.BOT_TOKEN)return;const rows=await env.DB.prepare('SELECT user_id,chat_id,timezone,reminder_time,last_reminder_day,prefs FROM users WHERE reminder_enabled=1 AND chat_id IS NOT NULL').bind().all();for(const u of rows.results||[]){try{
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:u.timezone||'Europe/Moscow',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  const date=`${p.year}-${p.month}-${p.day}`;if(u.last_reminder_day===date)continue;const time=`${p.hour.padStart(2,'0')}:${p.minute}`;const [hour,minute]=time.split(':').map(Number);const [targetHour,targetMinute]=u.reminder_time.split(':').map(Number);const delta=(hour*60+minute)-(targetHour*60+targetMinute);if(delta<0||delta>=60)continue;
  if(!env.OWNER_TELEGRAM_ID||String(u.user_id)!==String(env.OWNER_TELEGRAM_ID)||String(u.chat_id)!==String(u.user_id))continue;
  const prefs=JSON.parse(u.prefs||'{}'),configured=A.valid(prefs);
  const plan=A.slot(configured?prefs:{moves:{},start:date},date);
  const event=prefs.events?.[date];
  const monthly=configured&&prefs.report&&p.day==='01';
  if(!monthly&&(!plan||['show','rest'].includes(event)||configured&&(plan.week<1||plan.week>12)))continue;
  const completed=await env.DB.prepare('SELECT id FROM workouts WHERE user_id=? AND date=? LIMIT 1').bind(u.user_id,date).first();if(completed&&!monthly)continue;
  let text='';
  if(monthly){
   const month=A.add(date,-1).slice(0,7);
   const stat=await env.DB.prepare('SELECT COUNT(DISTINCT date) AS days, SUM(duration_sec) AS duration FROM workouts WHERE user_id=? AND date>=? AND date<?').bind(u.user_id,month+'-01',date).first();
   text=`FORMA · ${month}\nДней с записями: ${stat.days} · ${Math.round(stat.duration/60)} мин. Подробности — в разделе «Прогресс».`;
  }
  if(!completed&&plan&&!['show','rest'].includes(event)&&(!configured||plan.week>=1&&plan.week<=12)){
  const type={mon:'верх A: грудь, спина и руки · дорожка или скакалка по самочувствию',tue:'низ A: ноги и корпус · ходьба по желанию',thu:'верх B: грудь, спина, плечи и руки · дорожка или скакалка по самочувствию',fri:'низ B: ноги и корпус · ходьба по желанию'}[plan.id];
  text+=(text?'\n\n':'')+'FORMA · '+(event==='rehearsal'?'ЮТА: лёгкая тренировка без прыжков.':'Сегодня в плане: '+type+'.');
  }
  await telegram(env,'sendMessage',{chat_id:u.chat_id,text,...(env.APP_URL?{reply_markup:{inline_keyboard:[[{text:'Начать тренировку ↗',web_app:{url:env.APP_URL}}]]}}:{})});
  await env.DB.prepare('UPDATE users SET last_reminder_day=? WHERE user_id=?').bind(date,u.user_id).run();
 }catch(error){console.error('Reminder error:',String(error).slice(0,120));}}}
export default {
 async fetch(request,env){const path=new URL(request.url).pathname;try{if(path==='/telegram/webhook'){if(request.method!=='POST')return fail('Method not allowed',405);return await onTelegram(request,env);}if(path.startsWith('/api/'))return await handleApi(request,env);return env.ASSETS.fetch(request);}catch(error){console.error('Worker error:',error?.message||'error');return fail(error?.status?error.message:'Произошла ошибка сервера, попробуй снова.',error?.status||500);}},
 async scheduled(event,env,ctx){ctx.waitUntil(runReminders(env));}
};
