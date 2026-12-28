(() => {
'use strict';
const A=window.FORMA3;
const EX = window.FORMA_EXERCISES, PLANS = window.FORMA_PLANS;
const prescription=(key,dayId)=>({...EX[key],...PLANS[dayId]?.prescriptions?.[key]});
const tg = window.Telegram?.WebApp;
try { tg?.ready(); tg?.expand(); tg?.setHeaderColor?.('#1A1A1D'); tg?.setBackgroundColor?.('#1A1A1D'); } catch {}
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => Array.from(root.querySelectorAll(s));
const safe = x => String(x ?? '').replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const number = (v, fallback=0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const dateISO=(d=new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const parseISO=str=>{ const [y,m,d]=str.split('-').map(Number);return new Date(y,m-1,d,12); };
const formatDate=(str,format={day:'numeric',month:'long'})=>new Intl.DateTimeFormat('ru-RU',format).format(parseISO(str));
let today=dateISO();
const norm={user_id:null,prefs:A.defaults(today),reminder_enabled:0,reminder_time:'18:00',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Moscow',first_name:'Спортсмен'};
const cleanUser=user=>Object.fromEntries(Object.keys(norm).map(key=>[key,user?.[key]??norm[key]]));
const state={demo:!(tg?.initData),user:{...norm},workouts:[],weights:[],tab:'workouts',calendarDate:today,selectedCalDay:today,session:null,sessionIndex:0,timerHandle:null,timerUntil:0,savePending:false};
const storeKey='forma-demo-v1'; // v1 сохраняем для совместимости
let toastTimeout=null;
function toast(message){const root=$('#toast-root');root.innerHTML=`<div class="toast">${safe(message)}</div>`;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>root.innerHTML='',3700);}
function demoSave(){
  if(!state.demo)return;
  try{const saved=JSON.parse(localStorage.getItem(storeKey)||'{}');localStorage.setItem(storeKey,JSON.stringify({...saved,user:{...saved.user,...state.user},workouts:state.workouts,weights:state.weights}));}
  catch{toast('Не удалось сохранить данные в браузере. Проверь доступное место.');}
}
function loadDemo(){try{const d=JSON.parse(localStorage.getItem(storeKey)||'{}');state.user=cleanUser(d.user);state.workouts=Array.isArray(d.workouts)?d.workouts:[];state.weights=Array.isArray(d.weights)?d.weights:[];}catch{}}
async function api(path, opts={}){
  if(state.demo)throw Error('В деморежиме облачные функции недоступны. Открой приложение из Telegram после публикации.');
  const res=await fetch('/api/'+path,{...opts,headers:{'Content-Type':'application/json','X-Telegram-Init-Data':tg.initData,...opts.headers}});
  const content=await res.json().catch(()=>({error:'Неизвестный ответ сервера'}));
  if(!res.ok)throw Error(content.error||'Ошибка соединения');
  return content;
}
function triggerHaptic(){if(!prefs().haptic)return;try{tg?.HapticFeedback?.impactOccurred('light')}catch{}}
function updateScreen(){
  $$('.screen').forEach(el=>el.classList.toggle('active',el.id==='workouts-screen'));
  $$('.tab').forEach(el=>{const active=el.dataset.tab===state.tab;el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  $('#main-scroll').scrollTop=0;window.scrollTo(0,0);
  renderWorkouts();
}
function planByDay(d){return PLANS[scheduled(dateISO(d))?.id];}
function nextPlan(){const now=parseISO(today);for(let i=0;i<16;i++){const d=new Date(now);d.setDate(now.getDate()+i);const plan=planByDay(d);if(plan)return {plan,date:dateISO(d),days:i};}return null;}
const sessionForDate=(d)=>state.workouts.filter(s=>s.date===d);
function renderWorkouts(){
  cycle();
  const now=new Date(), nx=nextPlan(), status=dayStatus(today),done=!!status, todayPlan=planByDay(now);
  const plan=todayPlan||nx?.plan||PLANS.mon;
  const event=prefs().events[today],rest=['show','rest'].includes(event);
  const w=weekOf(todayPlan?today:nx?.date||today);
  const duration=event==='rehearsal'?'15–25':w===12?'25–40':w<=2?'30–50':plan.duration;
  const after=A.week(prefs(),today)>12;
  const mon=new Date();mon.setDate(mon.getDate()-((mon.getDay()+6)%7));
  const active=new Set(state.workouts.filter(w=>w.date>=dateISO(mon)&&w.date<=today&&(strengthCount(w)||!w.exercises?.length)).map(w=>w.date)).size;
  $('#week-summary').innerHTML=`<span>СИЛОВЫЕ ДНИ</span><strong>${active}<span> / 4</span></strong>`;
  $('#today-label').textContent=new Intl.DateTimeFormat('ru-RU',{weekday:'short',day:'numeric',month:'long'}).format(now).toUpperCase();
  const label=done?(status==='partial'?'СЕГОДНЯ · ЧАСТИЧНО':'СЕГОДНЯ · ВЫПОЛНЕНО'):after?'ATHLETIC · 12 / 12':rest?'СЕГОДНЯ · ОТДЫХ':todayPlan?'СЕГОДНЯ · СИЛОВАЯ':'СЕГОДНЯ · ВОССТАНОВЛЕНИЕ';
  const title=done?(status==='partial'?'Часть плана сохранена':'Результат записан'):after?'Цикл завершён':rest?A.events[event]:todayPlan?plan.name:'День отдыха';
  const subtitle=!done&&after?'Сравни показатели и выбери старт нового цикла.':!done&&prefs().events[today]?A.events[prefs().events[today]]+' · '+(prefs().events[today]==='rehearsal'?'режим ЮТА':'рекомендуем отдых'):done?'В календаре можно посмотреть запись за сегодня.':todayPlan?plan.focus:!nx?"Открой программу":(nx.days===1?'ЗАВТРА':formatDate(nx.date).toUpperCase())+' · '+plan.name;
  const facet='<svg viewBox="0 0 180 220" aria-hidden="true"><path d="M55 16L160 44 122 72 64 59 33 194 9 174Z" fill="#C3073F"/><path d="M55 16L64 59 160 44Z" fill="#F72D68"/><path d="M64 59L9 174 33 194Z" fill="#950740"/><path d="M68 87L139 103 107 134 57 120Z" fill="#950740"/><path d="M68 87L107 134 139 103Z" fill="#C3073F"/><path d="M118 155L165 179 132 194Z" fill="#6F2232"/><path d="M148 14L171 23 165 40Z" fill="#950740"/></svg>';
  $('#hero-card').classList.toggle('is-complete',done);
  $('#hero-card').innerHTML=`<div class="hero-label"><span class="hero-dot"></span>${safe(label)}</div><div class="hero-illust" aria-hidden="true">${facet}</div><h2>${safe(title)}</h2><p>${safe(subtitle)}</p>${!done&&(rest||after)?'':done?'<div class="hero-details"><span>Запись за сегодня</span></div>':`<div class="hero-details"><span><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M10 5v5l3 2"/></svg>${safe(duration)} мин</span><span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7v6m3-8v10m8-10v10m3-8v6M6 10h8"/></svg>${A.phase(w)}</span></div>`}<div class="hero-bottom"><button class="hero-button" ${done?'data-open-calendar="'+today+'"':after?'data-renew':rest?'data-open-calendar':todayPlan?'data-start="'+safe(plan.id)+'"':'data-program'}>${done?'Посмотреть результат':after?'Начать новый цикл':rest?'Открыть календарь':todayPlan?'Начать тренировку':'Посмотреть план'}</button></div>`;
  const week=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  $('#week-card').innerHTML=week.map((name,i)=>{const d=new Date(mon);d.setDate(mon.getDate()+i);const key=dateISO(d);const completed=dayStatus(key);const scheduled=!!planByDay(d)&&!['rest','show'].includes(prefs().events[key]);return `<button class="week-day" data-open-calendar="${key}" aria-haspopup="dialog" ${key===today?'aria-current="date"':''} aria-label="${safe(formatDate(key,{weekday:'long',day:'numeric',month:'long'}))}: ${completed==='partial'?'частично':completed?'выполнено':scheduled?'тренировка':'восстановление'}"><span class="week-day-name">${name}</span><span class="week-day-circle ${key===today?'today':''} ${scheduled?'scheduled':''} ${completed}">${d.getDate()}</span></button>`}).join('');
  $('#plan-list').innerHTML=Object.values(PLANS).map((p,i)=>`<button class="plan-card" data-start="${p.id}"><span class="plan-number">${String(i+1).padStart(2,'0')}</span><span class="plan-info"><span class="plan-weekday">${formatDate(prefs().moves[dateISO(new Date(mon.getFullYear(),mon.getMonth(),mon.getDate()+p.weekday-1))]||dateISO(new Date(mon.getFullYear(),mon.getMonth(),mon.getDate()+p.weekday-1)),{weekday:'short',day:'numeric',month:'short'})}</span><strong>${safe(p.name)}</strong><small>${w<=2?'30–50':w===12?'25–40':p.duration} мин · ${p.split==='upper'?'дорожка / скакалка':'ходьба по желанию'}</small></span><span class="plan-arrow" aria-hidden="true">↗</span></button>`).join('');
  const cached=sessionStorageGet();
  $('#resume-session').innerHTML=validSession(cached)?`<button class="small-outline full" data-resume-session>Продолжить сохранённую тренировку · ${safe(formatDate(cached.date))}</button>`:'';
  window.dispatchEvent(new Event('forma:workouts-rendered'));
}
let beforeDialog;
function openModal(html){
 const app=$('#app');if(!app.inert)beforeDialog=document.activeElement;app.inert=true;
  window.FORMA_VISUALS?.stop?.();$('#overlay-root').innerHTML=`<div class="overlay"><section class="sheet" role="dialog" aria-label="FORMA" aria-modal="true" tabindex="-1"><div class="sheet-grip"></div>${html}</section></div>`;window.FORMA_VISUALS?.mount?.();$('.sheet')?.focus?.({preventScroll:true}); $('.overlay').addEventListener('click',e=>{if(e.target===e.currentTarget)closeModal();});}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.sheet'))closeModal()});
function closeModal(){$('#app').inert=false;beforeDialog?.focus?.({preventScroll:true});rope.pause();window.FORMA_VISUALS?.stop?.();stopTimer();$('#overlay-root').innerHTML='';renderWorkouts();}
function modalHead(title){return `<div class="sheet-head"><h2>${safe(title)}</h2><button class="close-btn" data-close aria-label="Закрыть">×</button></div>`}
function validSession(s){return s&&/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&['mon','tue','wed','thu','fri'].includes(s.day_id)&&Array.isArray(s.exercises)&&s.exercises.length>0&&s.exercises.every(row=>EX[row.key]&&Array.isArray(row.sets)&&row.sets.length>0);}
const prefs=()=>state.user.prefs;
const scheduled=d=>A.slot(prefs(),d);
const weekOf=d=>Math.min(12,Math.max(1,scheduled(d)?.week??A.week(prefs(),d)));
function buildSessionRows(plan,mode,pause=true,w=weekOf(today),bar='off'){
 const p=prefs(),short=mode==='short',upper=plan.split==='upper';
 let keys=short?[...plan.shortKeys]:plan.exercises.filter(k=>k!=='treadmill');
 if(mode==='yuta')keys=upper?['floorPress','oneRow','lateralRaise','deadBug']:['deadBug','gluteBridge','sidePlank','plank'];
 else if(upper&&['pull','bandPull'].includes(bar)){
  if(short)keys=keys.filter(k=>k!=='oneRow');
  keys.unshift(bar);
 }
 const rows=keys.map((k,i)=>{
  const key=k==='pushUp'&&pause?'pushPause':plan.id==='thu'&&p.rings&&k==='oneRow'?'ringRow':k;
  const e=prescription(key,plan.id);
  const wrist=key==='wristCurl'||key==='wristExtension';
  const n=mode==='yuta'||(wrist&&w<=2)?1:short?2:mode==='easy'?Math.min(e.sets,i<2?2:1):A.count(e.sets,w,i);
  const goal=A.suggest(key,n,e.reps,state.workouts.filter(h=>h.date<=today),p,mode,w);
  const last=state.workouts.filter(h=>h.exercises?.some(r=>r.key===key&&r.sets.some(t=>t.done))).map(h=>h.date).sort().at(-1);
  if(last&&A.add(last,10)<today){delete goal.proposal;goal.tip='Был перерыв. Начни с лёгкой нагрузки и оцени самочувствие.';}
  if(state.workouts.some(h=>h.date===today&&h.exercises?.some(r=>r.key===key))){
   delete goal.proposal;goal.tip='Сегодня уже есть запись. Не увеличивай нагрузку.';
  }
  const assigned=goal.reps.map(reps=>({reps,weight:goal.weight}));
  return {key,target_reps:e.reps,rest:e.rest,goal,assigned,sets:assigned.map(t=>({...t,done:false}))};
 });
 rows.push({key:'treadmill',rest:0,sets:[{reps:mode==='standard'?plan.cardio:8,weight:0,done:false}]});
 return rows;
}
const zones={calf:'Икры',ankle:'Голеностоп',thigh:'Бедро'};
function ropeAllowed(s){
 return PLANS[s.day_id]?.split==='upper'&&!['short','yuta'].includes(s.mode)&&
  !s.check?.pain&&!s.check?.event&&!prefs().events[today]&&!Object.keys(zones).some(z=>s.check?.[z]);
}
function ropeLogs(){
 return state.workouts.flatMap(h=>(h.exercises||[]).filter(r=>r.key==='rope'&&r.sets[0]?.done&&Number.isInteger(r.jumps)).map(r=>({date:h.date,jumps:r.jumps,test:r.level==='test'})));
}
function testWeek(w){
 return [4,8,12].includes(w)&&!ropeLogs().some(r=>r.test&&r.date<=today&&A.add(r.date,28)>today);
}
function ropeSummary(w){
 const logs=ropeLogs().filter(r=>r.date<=today),monday=A.add(today,-((parseISO(today).getDay()+6)%7));
 const sum=since=>logs.filter(r=>r.date>=since).reduce((n,r)=>n+r.jumps,0);
 const tests=logs.filter(r=>r.test).sort((a,b)=>b.date.localeCompare(a.date));
 const best=Math.max(prefs().ropeBest||0,...tests.map(r=>r.jumps));
 return `<details class="fold"><summary>Скакалка · статистика и тест</summary>
 <div class="v2-nums">${[[monday,'С понедельника'],[today.slice(0,7),'За месяц'],['','За всё время']].map(([d,label])=>`<div class="v2-stat"><b>${sum(d)}</b><span>${label}</span></div>`).join('')}</div>
 <p class="helper">Прыжки по введённым результатам. Двойной считается одним прыжком.</p>
 <strong>Рекорд за минуту: ${best||'—'} · цель 220</strong>
 <p class="plan-help">${tests.length?'Последний тест: '+formatDate(tests[0].date)+' · '+tests[0].jumps+'. ':''}Прошлый рекорд можно указать в настройках.</p>
 <p class="plan-help">Тест на 4-й, 8-й и 12-й неделях, не чаще раза в 28 дней. В тренировке верха выбери «Скакалка» → «Тест 60 с» вместо интервалов.</p>
 ${['mon','thu'].map(day=>{const level=rope.plan(day,w);return `<p><b>${PLANS[day].short} · ${rope.position(level,0).total/60} мин</b><br>${rope.description(level)}</p>`}).join('')}
 <button class="small-outline full" data-detail="rope">Техника прыжков</button></details>`;
}
function configure(s){
 const plan=PLANS[s.day_id];
 s.week??=weekOf(today);
 if(s.cardio==='rope'&&!ropeAllowed(s)){s.cardio='walk';s.ready=false;}
 if(s.mode==='yuta')s.cardio='none';
 const rows=buildSessionRows(plan,s.mode,s.pauseReps,s.week,s.bar);
 if(s.cardio!=='walk')rows.pop();
 if(s.cardio==='rope'&&plan.split==='upper'&&s.mode!=='short'){
  const level=s.level==='test'&&testWeek(s.week)?'test':['start','steady'].includes(s.level)?s.level:rope.plan(s.day_id,s.week);
  s.level=level;
  rows.push({key:'rope',level,rest:0,sets:[{reps:rope.position(level,0).total/60,weight:0,done:false}]});
 }
 s.exercises=s.check?.tiredGrip?rows.filter(r=>!['wristCurl','wristExtension','hammer','reverseCurl','farmerHold'].includes(r.key)):rows;
 if(s.check?.tiredGrip)for(const row of s.exercises){
  if(row.goal?.proposal){delete row.goal.proposal;row.goal.tip='Сегодня без прибавки. Дай хвату восстановиться.';}
 }
}
function readiness(s){
 const r=s.check||{},rec=A.advise(r);
 return `<details class="fold" ${s.checkOpen?'open':''}><summary>Самочувствие · ${modes[rec]}</summary>
 <div class="overline">Сон</div>${options('sleep',[['ok','Выспался'],['low','Мало сна']],r.sleep)}
 <div class="overline">Энергия</div>${options('energy',[['ok','Есть силы'],['low','Устал']],r.energy)}
 <div class="overline">Время, мин</div>${options('time',[['25','25'],['45','45'],['60','60+']],r.time)}
 <div class="overline">ЮТА</div>${options('event',[['','Нет'],['rehearsal','Репетиция'],['show','Выступление'],['rest','Отдых']],r.event)}
 <label class="readiness"><input type="checkbox" data-pain ${r.pain?'checked':''}> Есть боль при движении</label>
 <p class="plan-help">${rec==='rest'?'Лучше отдохнуть. Не выполняй движения через боль.':'Рекомендация: '+modes[rec]+'. Можно выбрать другой режим ниже.'}</p></details>`;
}
const modes={standard:'По плану',easy:'Лёгкий',short:'Короткий',yuta:'ЮТА',rest:'Отдых'};
const efforts={easy:'4+ в запасе',ok:'2–3',hard:'1',limit:'0',pain:'Боль'};
function coach(row){
 const g=row.goal;
 if(!g)return window.FORMA_V2?.coachHint(row.key,row.sets,EX[row.key].reps)||'';
 return `<div class="v2-indicator">${g.last?'Прошлый раз: '+safe(g.last)+'<br>':''}${safe(g.tip)}
 ${g.proposal&&!doneSets(row).length?`<button class="small-outline full" data-accept>Принять: ${g.proposal.weight?g.proposal.weight+' кг × ':''}${g.proposal.reps.join(' + ')}${EX[row.key].seconds?' с':''}</button>`:''}</div>`;
}
function program(w=weekOf(today)){
 const start=A.add(prefs().start,(w-1)*7);
 const preview=Object.values(PLANS).map(p=>{
  const rows=buildSessionRows(p,'standard',true,w,prefs().bar?'pull':'off').slice(0,-1);
  const date=A.add(start,p.weekday-1);
  return `<details class="fold"><summary>${formatDate(prefs().moves[date]||date)} · ${p.name}</summary>
  <p class="plan-help">${rows.reduce((n,r)=>n+r.sets.length,0)} подходов · ${p.focus}</p>
  ${rows.map(r=>`<button class="v3-line" data-detail="${r.key}"><span>${EX[r.key].name}</span><b>${r.sets.length} × ${r.target_reps}</b></button>`).join('')}
  <p class="helper">По желанию: ${p.cardio} мин ходьбы${p.split==='upper'&&!prefs().events[prefs().moves[date]||date]?' или скакалка '+rope.position(rope.plan(p.id,w),0).total/60+' мин':''}.</p></details>`;
 }).join('');
 openModal(`${modalHead('Программа')}<div class="overline">ATHLETIC · 12 НЕДЕЛЬ / 48 ЗАНЯТИЙ</div>
 <div class="v3-weeks">${Array.from({length:12},(_,i)=>`<button data-week="${i+1}" aria-pressed="${w===i+1}">${i+1}</button>`).join('')}</div>
 <h3>${A.phase(w)} · ${formatDate(start)} — ${formatDate(A.add(start,6))}</h3>
 <p class="plan-help">${w<=2?'Сокращённый объём. Освой движения и запиши рабочие веса.':w<=6?'Постепенно добавляем подходы. Сохраняй запас повторов.':w<12?'Закрепляй технику. Прибавки — только после двух успешных занятий.':'Снизь вес и объём. Сравни замеры и силовой журнал перед новым циклом.'}</p>
 ${preview}${ropeSummary(w)}<button class="small-outline full" data-library>Каталог упражнений</button><button class="text-button" data-program-guide>Как подобрать нагрузку</button>`);
}
function catalog(){
 openModal(modalHead('Каталог')+`<button class="text-button" data-week="${previewWeek}">← Программа</button>`+
 Object.entries(EX).filter(([k])=>k!=='inclinePress').map(([k,x])=>`<button class="v3-line" data-library-key="${k}"><span>${x.name}<small>${x.muscle}</small></span>›</button>`).join(''));
}
let previewWeek=1;
function technique(k,library){
 const x=EX[k];if(!x)return;
 const subs={pull:'bandPull',bandPull:'pull',floorPress:'pushUp',oneRow:'ringRow',ringRow:'oneRow',reverseLunge:'splitSquat',pushUp:'pushPause',pushPause:'pushUp',curl:'hammer',hammer:'curl',tricepsOH:'skullCrusher',skullCrusher:'tricepsOH',rope:'treadmill',plank:'deadBug'};
 openModal(modalHead(x.name)+`<button class="text-button" ${library?'data-library':'data-week="'+previewWeek+'"'}>← ${library?'Каталог':'Программа'}</button>
 <p class="plan-help">${x.muscle}</p>${window.FORMA_VISUALS.render(k==='pushPause'?'pushUp':k)}
 <div class="coach-box">${x.steps.map((v,i)=>`<p>${i+1}. ${v}</p>`).join('')}</div><p>✓ ${x.good}</p><p>Избегай: ${x.bad}</p><p>${x.breath}</p>
 ${subs[k]?`<button class="small-outline full" data-library-key="${subs[k]}">Вариант: ${EX[subs[k]].name}</button>`:''}`);
}

function resumeSession(){const cached=sessionStorageGet();if(!validSession(cached))return;state.session=cached;cached.cardio??='walk';const pending=cached.exercises.findIndex(row=>row.sets.some(x=>!x.done));state.sessionIndex=Number.isInteger(cached.cursor)&&cached.exercises[cached.cursor]?cached.cursor:pending<0?cached.exercises.length-1:pending;if(cached.warmup_done===false&&PLANS[cached.day_id])renderBriefing();else renderExercise();}
function startSession(id,replace=false){
 refreshDate();
 triggerHaptic();const plan=PLANS[id];if(!plan)return;const cached=sessionStorageGet();
 if(!replace&&validSession(cached)){
  if(cached.day_id===id&&cached.date===today){resumeSession();return;}
  if(cached.exercises.some(row=>row.elapsedMs>0||row.sets.some(x=>x.done))){openModal(`${modalHead('Есть незавершённая тренировка')}<p class="sheet-sub">За ${safe(formatDate(cached.date))} уже есть прогресс. Можно продолжить занятие или начать новое. При начале нового этот черновик будет заменён.</p><button class="primary full" data-resume-session>Продолжить сохранённую</button><button class="secondary full" style="margin-top:12px" data-replace-session="${safe(id)}">Начать новую тренировку</button>`);return;}
 }
 const check={sleep:'ok',energy:'ok',time:'60',event:prefs().events[today]||'',pain:false};
 const rec=A.advise(check),mode=rec==='rest'?'easy':rec;
 state.session={id:crypto.randomUUID(),day_id:id,date:today,started_at:Date.now(),program_version:window.FORMA_PROGRAM_VERSION,mode,check,checkOpen:!!check.event,week:weekOf(today),pauseReps:true,cardio:'walk',level:'start',warmup_done:false,bar:prefs().bar?'pull':'off'};
 configure(state.session);
 state.sessionIndex=0;if(replace)localStorage.removeItem(cacheKey());renderBriefing();
}
const rope=window.FORMA_ROPE;
const isAerobic=row=>EX[row.key]?.type==='cardio';
const doneSets=row=>row.sets.filter(t=>t.done);
const strengthCount=w=>(w.exercises||[]).filter(row=>!isAerobic(row)).reduce((n,row)=>n+doneSets(row).length,0);
const completedWorkout=w=>!w.exercises?.length || w.exercises.every(row=>row.sets.length && row.sets.every(t=>t.done));
function dayStatus(date){
 const list=sessionForDate(date);
 return list.some(completedWorkout)?'done':list.length?'partial':'';
}
function historyRow(row){
 const sets=doneSets(row);
 if(!sets.length)return '';
 const text=sets.map(t=>isAerobic(row)?t.reps+' мин':EX[row.key]?.type==='dumbbell'?t.weight+' кг × '+t.reps+(EX[row.key]?.seconds?' с':''):t.reps+(EX[row.key]?.seconds?' с':' повт.')).join(' · ');
 return `<li><b>${safe(EX[row.key]?.name||row.key)}</b><span>${safe(text)}${row.effort?' · '+safe(efforts[row.effort]):''}${row.key==='rope'?(' · '+safe(rope.description(row.level))+(Number.isInteger(row.jumps)?' · прыжков: '+row.jumps:'')):''}</span></li>`;
}
function historyCard(w){
 const title=PLANS[w.day_id]?.name||'Прежняя программа';
 if(!w.exercises?.length)return `<p class="helper">${safe(title)} · ручная отметка</p><button class="small-outline" data-delete-workout="${safe(w.id)}">Убрать отметку</button>`;
 return `<div class="history-entry"><strong>${safe(title)}</strong>
 <p>${completedWorkout(w)?'Выполнено':'Часть плана'} · Силовых подходов: ${strengthCount(w)}${w.week?' · Неделя '+w.week+' · '+safe(modes[w.mode]):''}${w.tiredGrip?' · разгрузка хвата':''}</p>
 <ul class="log-list">${w.exercises.map(historyRow).join('')}</ul></div>`;
}
function settingsFields(p){
 return `<h3>Цикл · 12 недель</h3>
 <label class="field-group">Скакалка · прежний рекорд за минуту<input type="number" class="field" name="ropeBest" value="${p.ropeBest||''}" min="1" max="600" step="1" placeholder="Необязательно"></label>
 <label class="field-group">Первый понедельник<input class="field" name="start" type="date" value="${p.start}" required></label>
 <p class="helper">Изменение даты пересчитает недели. История сохранится.</p>
 <label class="field-group">Веса одной гантели, кг<input class="field" name="weights" value="${p.weights.join(' ')}" placeholder="Например: 3  5  7.5  10  15"></label>
 <p class="helper">Раздели пробелами. Без списка приложение предложит только повторы.</p>
 ${[['bar','Турник'],['band','Петля · подтягивания с помощью'],['rings','Кольца · тяга в четверг'],['quiet','Меньше движения'],['haptic','Вибрация Telegram'],['sound','Звук таймера скакалки'],['report','Итоги месяца в Telegram вместе с напоминаниями']].map(([k,label])=>`<label class="toggle"><input type="checkbox" name="${k}" ${p[k]?'checked':''}>${label}</label>`).join('')}`;
}
function calControls(d){
 const p=prefs(),slot=scheduled(d),source=slot?.source;
 return `<p class="plan-help">${A.events[p.events[d]]||''} ${slot&&source!==d?'· перенесено с '+formatDate(source):p.moves[d]?'Перенесено на '+formatDate(p.moves[d]):''}</p>
 ${options('day-event',[['','Обычно'],['rehearsal','Репетиция'],['show','Выступление'],['rest','Отдых']],p.events[d]||'')}
 ${slot&&!dayStatus(d)?`<form id="move-form"><label class="field-group">Перенести на свободный день<input type="date" name="target" class="field" required min="${today}"></label>
 <button class="small-outline full">Перенести занятие</button></form>`:''}`;
}
async function setPrefs(p){
 if(!A.valid(p))throw Error('Проверь понедельник старта, веса и даты переносов.');
 const patch={...state.user,prefs:p};
 if(!state.demo)await api('settings',{method:'POST',body:JSON.stringify(patch)});
 state.user=patch;demoSave();renderWorkouts();
}
async function moveDay(form){
 const d=state.selectedCalDay,source=scheduled(d)?.source,target=new FormData(form).get('target');
 if(!source||!A.validDate(target)||target<today||dayStatus(target))return toast('Выбери свободный день, начиная с сегодняшнего.');
 const p=prefs(),error=A.moveError(p,source,target);
 if(error)return toast(error);
 const moves={...p.moves,[source]:target};
 if(source===target)delete moves[source];
 try{await setPrefs({...p,moves});openCalendar(target);toast('План перенесён')}catch(e){toast(e.message)}
}
function cycle(){
 const p=prefs(),w=A.week(p,today);
 document.documentElement?.classList.toggle('quiet',p.quiet);
 $('#cycle').innerHTML=`<button class="v3-cycle" ${w>12?'data-renew':'data-program'}>
 <span>${w>12?'Цикл завершён · начать следующий':w<1?'Старт · '+formatDate(p.start):'Неделя '+w+' / 12'}<b>${w>12?'↻':A.phase(w)+' ›'}</b></span>
 <span class="v3-track">${Array.from({length:12},(_,i)=>`<i class="${i<w?'lit':''}"></i>`).join('')}</span></button>`;
}
async function controls(t){
 const d=t.dataset;
 if('program' in d||d.week){previewWeek=Number(d.week)||weekOf(today);program(previewWeek);}
 if('library' in d)catalog();
 if(d.detail||d.libraryKey)technique(d.detail||d.libraryKey,!!d.libraryKey);
 if('renew' in d&&confirm('Начать цикл с ближайшего следующего понедельника? История сохранится.')){
  await setPrefs({...prefs(),start:A.defaults(today).start});toast('Новый цикл запланирован');
 }
 if('dayEvent' in d){
  const events={...prefs().events},date=state.selectedCalDay;
  if(d.dayEvent)events[date]=d.dayEvent;else delete events[date];
  await setPrefs({...prefs(),events});renderCalendar();
 }
 const s=state.session;if(!s)return;
 if('grip' in d&&!s.warmup_done){
  s.check={...s.check,tiredGrip:t.checked};
  configure(s);saveSessionCache();renderBriefing();return;
 }
 const key=['energy','sleep','time','event','pain'].find(k=>k in d);
 if(key&&!s.warmup_done){
  s.check={...s.check,[key]:key==='pain'?t.checked:d[key]};s.checkOpen=true;
  const mode=A.advise(s.check);
  s.mode=mode==='rest'?'easy':mode;
  s.cardio=mode==='standard'?'walk':'none';s.ready=false;
  configure(s);saveSessionCache();renderBriefing();
 }
 const row=s.exercises[state.sessionIndex];
 if(d.effort&&row){
  row.effort=d.effort;saveSessionCache();
  for(const el of $$('[data-effort]'))el.setAttribute('aria-pressed',String(el.dataset.effort===d.effort));
  if(d.effort==='pain')toast('Прекрати движение. При сохраняющейся боли обратись к врачу.');
 }
 if('accept' in d&&row?.goal?.proposal&&!doneSets(row).length){
  const {weight,reps}=row.goal.proposal;
  row.assigned=reps.map(reps=>({weight,reps}));row.sets=row.assigned.map(t=>({...t,done:false}));
  delete row.goal.proposal;row.goal.tip='Новая цель принята. Запиши фактический результат.';renderExercise();
 }
}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-program],[data-week],[data-library],[data-library-key],[data-detail],[data-renew],[data-day-event],[data-energy],[data-sleep],[data-time],[data-event],[data-pain],[data-grip],[data-effort],[data-accept]');
 if(t)controls(t).catch(err=>toast(err.message));
});

function options(attr,choices,selected){
 return `<div class="choice-strip">${choices.map(([value,label])=>`<button class="choice" data-${attr}="${value}" aria-pressed="${selected===value}">${label}</button>`).join('')}</div>`;
}
function renderBriefing(){
 const s=state.session,p=PLANS[s.day_id];if(!p)return;
 const yuta=s.mode==='yuta',blocked=A.advise(s.check||{})==='rest';
 const upper=p.split==='upper',short=s.mode==='short',easy=s.mode==='easy';
 const choices=[['walk','Дорожка'],['none','Без кардио']];
 if(ropeAllowed(s))choices.splice(1,0,['rope','Скакалка']);
 const jumping=s.cardio==='rope';
 const guide=upper?['3 минуты спокойной ходьбы.','По 8–10 кругов плечами и сведений лопаток. Затем несколько отжиманий от стены.','Разомни плечи. Перед турником сделай 3–5 лёгких движений лопатками с опорой ног, перед жимом и тягой — лёгкий подход.']:['3 минуты спокойной ходьбы.','Без веса сделай по 6–8 приседаний и отведений таза назад в комфортной амплитуде.','Разомнись с лёгким весом перед первым упражнением и румынской тягой.'];
 const count=s.exercises.filter(x=>!isAerobic(x)).reduce((n,r)=>n+r.sets.length,0);
 const minutes=jumping?rope.position(s.level,0).total/60:s.exercises.find(isAerobic)?.sets[0].reps||0;
 const duration=yuta?'15–25':short?'20–25':easy?'25–40':s.week===12?'25–40':s.week<=2?'30–50':p.duration;
 openModal(`${modalHead(p.name)}
 ${readiness(s)}
 ${p.id!=='tue'&&!yuta?`<label class="readiness"><input type="checkbox" data-grip ${s.check?.tiredGrip?'checked':''}> Кисти или локти устали</label>
 <p class="plan-help">${s.check?.tiredGrip?'Убраны отдельные упражнения на предплечья. В тягах и на турнике хват всё ещё работает. При боли остановись.':'При усталости можно пропустить прямую нагрузку на предплечья.'}</p>`:''}
 <div class="overline">${p.short} · неделя ${s.week||1}</div>
 ${options('session-mode',[['easy','Лёгкий'],['standard','По плану'],['short','Короткий'],['yuta','ЮТА']],s.mode)}
 <p class="plan-help">${yuta?'Один спокойный круг, без прыжков и тяжёлой нагрузки на ноги.':short?'Четыре упражнения по два подхода. Удобно перед учёбой.':easy?'По 1–2 подхода на упражнение. Для старта, после перерыва или в неделю репетиций.':'Обычный объём при хорошем восстановлении. Оставляй 2–3 повтора в запасе.'}</p>
 ${upper&&!short&&!yuta?`<div class="overline">Отжимания</div>
 ${options('push-style',[['plain','Обычные'],['pause','С паузой']],s.exercises.some(r=>r.key==='pushPause')?'pause':'plain')}
 <p class="plan-help">${s.exercises.some(r=>r.key==='pushPause')?'3 секунды вниз, пауза 1–2 секунды, затем вверх. Оставь 2–3 повтора в запасе.':'Сохраняй полную амплитуду. При необходимости подними опору для рук.'}</p>`:''}
 ${upper&&!yuta?`<div class="overline">Турник · цель 10 подряд</div>
 ${options('bar',[['pull','Прямой хват'],...(prefs().band?[['bandPull','С петлёй']]:[]),['off','Без турника']],s.bar||'off')}
 <p class="plan-help">${s.bar==='pull'?'Начни с одного чистого повтора за подход. Для прибавки оставь два повтора в запасе.':s.bar==='bandPull'?'Подбери помощь на 4–6 плавных повторов с запасом.':'В плане остаётся тяга гантели.'}</p>`:''}
 <div ${yuta?'hidden':''}> <div class="overline">После силовой</div>
 ${upper&&!short&&!yuta?`<details class="fold" ${s.legsOpen?'open':''}><summary>Усталость ног · ${ropeAllowed(s)?'проверить':'без прыжков'}</summary>
 <p class="helper">Отметь уставшие зоны. При усталости или репетиции скакалка недоступна. При боли остановись.</p>
 ${Object.entries(zones).map(([z,label])=>`<label class="readiness"><input type="checkbox" data-leg="${z}" ${s.check?.[z]?'checked':''}>${label}</label>`).join('')}</details>`:''}
 ${options('cardio',choices,s.cardio)}
 ${jumping?`<section class="rope-setup"><b>${s.day_id==='mon'?'Интервалы':'Выносливость'} · неделя ${s.week}</b>
 ${options('rope-level',[[rope.plan(s.day_id,s.week),'По неделе'],['start','15/45 с'],['steady','20/40 с'],...(testWeek(s.week)?[['test','Тест 60 с']]:[])],s.level)}
 <p>${rope.description(s.level)}. Включено по 2 минуты шага в начале и конце. Всего ${minutes} мин.</p>
 <p>После перерыва начни с одного блока в неделю. Не повышай темп и длительность одновременно.</p>
 <label class="readiness"><input type="checkbox" data-ready ${s.ready?'checked':''}><span>Икры, голеностоп и бедро восстановились. Ходьба и приседания без боли.</span></label>
 <p>Есть боль или тяжёлая репетиция? Откажись от прыжков. При боли прекрати нагрузку.</p></section>`:`<p class="plan-help">${upper?'После выступления можно обойтись без кардио.':'Если болит нога при ходьбе или на лестнице, отложи нагрузку на ноги. При усталости после танцев выбери лёгкий объём.'}</p>`}
 </div> <div class="plan-summary">${count} силовых подходов · ${duration} мин с разминкой${minutes?' + '+minutes+' мин кардио':''}</div>
 <div class="coach-box"><div class="coach-title">Разминка · 5–7 минут</div>${guide.map((t,i)=>`<div class="coach-step"><span class="coach-index">${i+1}</span><span>${safe(t)}</span></div>`).join('')}</div>
 <details class="fold"><summary>Упражнения и подходы</summary><ol class="session-outline">${s.exercises.map(row=>`<li><span>${safe(EX[row.key].name)}</span><strong>${isAerobic(row)?minutes+' мин':row.sets.length+' × '+safe(row.target_reps)}</strong></li>`).join('')}</ol></details>
 <button class="primary full" data-warmup-done ${blocked||jumping&&!s.ready?'disabled':''}>${blocked?'Сегодня лучше отдохнуть':jumping&&!s.ready?'Сначала проверь готовность ног':'Разминка выполнена'}</button>`);
}
function programGuide(){
 openModal(`${modalHead('Как тренироваться')}
 <div class="coach-box"><div class="coach-title">Пн / Вт / Чт / Пт</div><p>Пн и Чт — верх тела, Вт и Пт — ноги и корпус. Между блоками — отдых. Не догоняй пропущенные дни двойной нагрузкой.</p></div>
 <h3>Выбери объём</h3><p>Недели 1–2 — адаптация, 3–6 — база, 7–11 — прогрессия, 12 — разгрузка. Полный объём подходит, если к следующей тренировке восстановился. В коротком варианте четыре упражнения по два подхода. В неделю выступлений снизь объём и пропусти прыжки.</p>
 <h3>Турник · цель 10 подряд</h3><p>Пн и Чт после разминки. В полном режиме начни с 1 + 1 + 1, отдыхай 2–3 минуты. Когда два занятия подряд остаётся запас хотя бы в два повтора в каждом подходе, добавь один повтор всего: 2 + 1 + 1, затем 2 + 2 + 1. Не добирай через рывки. Раз в четыре недели вместо обычного блока проверь один чистый подход и внеси максимум в «Прогресс». Петля — отдельный вариант.</p>
 <h3>Как прибавлять</h3><p>Оставляй 2–3 повтора в запасе. Добавляй по одному повтору. Дважды подряд достиг верхней границы во всех подходах с одинаковым весом и хорошей техникой? Возьми следующий доступный вес и вернись к нижней границе. На 15 кг можно добавить паузу в трудной точке или замедлить опускание.</p>
 <p>На жимы, тяги и ноги выделяй 90–120 секунд отдыха, при необходимости до 3 минут. На руки, разведения и корпус — 60–90 секунд. Если два раза подряд результат падает, попробуй лёгкую неделю.</p>
 <h3>Талия и корпус</h3><p>Во вторник — «мёртвый жук» для стабилизации, в пятницу — обратные скручивания для контроля таза. Они укрепляют пресс, но не убирают жир точечно. Сравнивай окружности раз в неделю в «Прогрессе» и следи, сохраняется ли сила.</p>
 <h3>Кардио по самочувствию</h3><p>Пн — интервалы, Чт — выносливость. Сначала один блок в неделю. При усталости выбери ходьбу или отдых. В дни ЮТА пропусти прыжки.</p>
 <p>Если боль мешает ходить или подниматься по лестнице, отложи прыжки и силовые на ноги. При сохраняющейся боли обратись к врачу.</p>
 <a class="source-link" href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noopener noreferrer">Рекомендации ACSM по силовым тренировкам</a>`);
}
function cacheKey(){return state.demo?'forma-active-session':'forma-owner-session-'+state.user.user_id}
function sessionStorageGet(){
 if(!state.demo&&!state.user.user_id)return null;
 try{return JSON.parse(localStorage.getItem(cacheKey())||'null')}catch{return null}
}
function saveSessionCache(){
 if(!state.session)return;
 try{localStorage.setItem(cacheKey(),JSON.stringify(state.session));}
 catch{toast('Не удалось сохранить черновик на устройстве. Не закрывай занятие до завершения.');}
}
function renderExercise(){
 const s=state.session;if(!s)return;
 rope.pause();stopTimer();
 const index=state.sessionIndex,row=s.exercises[index];
 s.cursor=index;saveSessionCache();
 const e={...prescription(row.key,s.day_id),...(row.target_reps?{reps:row.target_reps}:{}),...(row.rest!=null?{rest:row.rest}:{})};
 const isCardio=isAerobic(row),jump=row.key==='rope';
 const finished=s.exercises.reduce((n,it)=>n+doneSets(it).length,0),total=s.exercises.reduce((n,it)=>n+it.sets.length,0);
 const setsHTML=row.sets.map((t,i)=>`<div class="set-row"><div class="set-number">${i+1}</div><label>${isCardio?'Минуты':e.seconds?'Секунды':'Повторы'}<input type="number" min="1" max="300" step="1" data-set-value="${i}" data-key="reps" value="${safe(t.reps)}" ${t.done?'readonly':''}></label>${e.type==='dumbbell'?`<label>Гантель, кг<input type="number" min="0" max="15" step="0.5" placeholder="Вес" data-set-value="${i}" data-key="weight" value="${safe(t.weight??'')}" ${t.done?'readonly':''}></label>`:'<div style="flex:1"></div>'}<button class="set-check ${t.done?'checked':''}" data-mark-set="${i}" aria-pressed="${t.done}" aria-label="Подход ${i+1}: ${t.done?'снять отметку':'отметить выполненным'}">${t.done?'✓':'○'}</button></div>`).join('');
 const technique=`<details class="fold technique" ${!doneSets(row).length&&!jump?'open':''}><summary>Помощник по технике</summary>
 ${row.key==='pushPause'?'<p class="plan-help">На GIF обычные отжимания. Внизу задержись на 1–2 секунды.</p>':''}
 ${window.FORMA_VISUALS?.render(row.key==='pushPause'?'pushUp':row.key)||''}
 <div class="coach-box">${e.steps.map((st,i)=>`<div class="coach-step"><div class="coach-index">${i+1}</div><div>${safe(st)}</div></div>`).join('')}</div>
 <div class="cues-grid"><div class="cue"><b>✓ Делай</b>${safe(e.good)}</div><div class="cue warn"><b>Не делай</b>${safe(e.bad)}</div></div>
 <div class="breath">${safe(e.breath)}</div>
 ${e.source?`<a class="source-link" href="${safe(e.source)}" target="_blank" rel="noopener noreferrer">Справочник техники</a>`:''}</details>`;
 openModal(`<div class="sheet-head"><div><div class="overline">${safe((PLANS[s.day_id]?.short||'Среда · прежняя программа').toUpperCase())} · ${index+1} ИЗ ${s.exercises.length}</div><h2>${safe(e.name)}</h2></div><button class="close-btn" data-close aria-label="Отложить тренировку">×</button></div>
 <div class="progress-line"><div style="width:${Math.round(finished/total*100)}%"></div></div>
 <p class="plan-help">${safe(e.muscle)}</p><div id="rest-placeholder"></div>
 ${jump?`<div id="rope-control">${row.sets[0].done?'':rope.view(row)}</div><p class="plan-help">${rope.description(row.level)}. Прыгай невысоко и мягко. При боли остановись. Таймер ставится на паузу при сворачивании.</p>`:''}
 ${jump?`<label class="field-group">${row.level==='test'?'За 60 с · обязательно':'Всего прыжков · необязательно'}<input class="field" type="number" step="1" inputmode="numeric" min="1" max="${row.level==='test'?600:30000}" data-jumps value="${safe(row.jumps??'')}" ${row.sets[0].done?'readonly':''}></label>
 <p class="helper">${row.level==='test'?'Считай только одиночные за непрерывную минуту. Пауза в тесте перезапустит минуту.':'Один подскок — один прыжок, даже при двух оборотах.'}</p>`:''}
 ${technique}
 ${jump?'':coach(row)}
 ${e.type==='dumbbell'?'<p class="helper">Вес одной гантели. 0 кг — без отягощения.</p>':''}
 ${e.reps.includes('/')?'<p class="helper">Время или повторы на каждую сторону. Ставь отметку после обеих сторон.</p>':''}
 <div class="sets-title">${isCardio?'Укажи фактическое время с ходьбой':`Подходы · ${row.sets.length} × ${e.reps}`}</div>${setsHTML}
 ${jump&&!row.sets[0].done?'<button class="small-outline full" data-change-walk>Заменить на ходьбу</button>':''}
 ${!isCardio?`<div class="overline">${e.seconds?'Как далось удержание':'Запас в последнем подходе'}</div>${options('effort',Object.entries(efforts).map(([v,label])=>[v,e.seconds?({easy:'Легко',ok:'В норме',hard:'Тяжело',limit:'Предел',pain:'Боль'})[v]:label]),row.effort)}`:''}
 <div class="sheet-footer"><button class="secondary" data-prev-ex ${index===0?'disabled':''}>Назад</button><button class="primary" data-next-ex>${index===s.exercises.length-1?'Завершить тренировку':row.sets.every(t=>t.done)?'Дальше':'Дальше / пропустить'}</button></div>
 ${finished&&index<s.exercises.length-1?'<button class="text-button end-early" data-finish-early>Закончить досрочно</button>':''}`);
}
function stopTimer(){if(state.timerHandle)clearInterval(state.timerHandle);state.timerHandle=null;state.timerUntil=0;}
function startRest(seconds){stopTimer();if(!seconds)return;state.timerUntil=Date.now()+seconds*1000;const update=()=>{const el=$('#rest-placeholder');if(!el){stopTimer();return;}const remain=Math.max(0,Math.ceil((state.timerUntil-Date.now())/1000));el.innerHTML=remain?`<div class="rest-pill">◷ Отдых ${Math.floor(remain/60)}:${String(remain%60).padStart(2,'0')} <button data-skip-rest style="border:0;background:none;color:inherit;font-weight:800">Пропустить ×</button></div>`:'';if(!remain)stopTimer();};update();state.timerHandle=setInterval(update,1000);}
async function finishSession(){const s=state.session;if(!s)return;rope.pause();const anyDone=s.exercises.some(x=>x.sets.some(a=>a.done));if(!anyDone){toast('Отметь хотя бы один выполненный подход.');return;}
 const payload={id:s.id,program_version:s.program_version,tiredGrip:!!s.check?.tiredGrip,mode:s.mode,week:s.week,date:s.date,day_id:s.day_id,duration_sec:Math.max(0,Math.round((Date.now()-s.started_at)/1000)),exercises:s.exercises.map(({key,sets,level,effort,assigned,jumps})=>({key,sets,effort,assigned,...(key==='rope'&&sets[0].done&&Number.isInteger(jumps)?{jumps}:{}),...(level?{level}:{})}))};
 if(state.savePending)return;state.savePending=true;
 try{if(!state.demo)await api('workouts',{method:'POST',body:JSON.stringify(payload)});state.workouts.unshift({...payload,completed_at:new Date().toISOString()});demoSave();state.session=null;try{localStorage.removeItem(cacheKey())}catch{};stopTimer();renderWorkouts();const total=strengthCount(s),minutes=s.exercises.filter(isAerobic).flatMap(doneSets).reduce((n,t)=>n+t.reps,0),complete=s.exercises.every(x=>x.sets.every(y=>y.done));openModal(`<div class="finish-state"><div class="finish-mark">✓</div><h2>${complete?'Тренировка выполнена!':'Тренировка сохранена'}</h2><p>${complete?'Отличная работа. Результат сохранён в календаре и журнале.':'В журнал записаны фактически отмеченные подходы. Часть плана осталась невыполненной — не нужно догонять её через силу.'}</p><div class="finish-stats"><div class="finish-stat"><b>${total}</b><span>Силовых подходов</span></div><div class="finish-stat"><b>${minutes} мин</b><span>Кардио</span></div></div><button class="primary full" data-close>Готово</button></div>`);triggerHaptic();}catch(err){toast('Не удалось сохранить: '+err.message)}finally{state.savePending=false;}}
function openCalendar(date=today){state.selectedCalDay=date;state.calendarDate=date;renderCalendar();}
function renderCalendar(){const view=parseISO(state.calendarDate);const y=view.getFullYear(),m=view.getMonth();const first=new Date(y,m,1);const offset=(first.getDay()+6)%7;const end=new Date(y,m+1,0).getDate();const cell=Array.from({length:offset},()=>'<div class="cal-day empty"></div>');for(let d=1;d<=end;d++){const key=dateISO(new Date(y,m,d,12));const completed=dayStatus(key);const wd=new Date(y,m,d).getDay();cell.push(`<button data-calendar-day="${key}" class="cal-day ${prefs().events[key]?"has-event":""} ${!completed&&key<today&&scheduled(key)&&A.week(prefs(),key)>=1&&!prefs().events[key]?"missed":""} ${completed} ${planByDay(new Date(y,m,d))?'scheduled':''} ${key===today?'today':''} ${key===state.selectedCalDay?'selected':''}">${d}</button>`);}
 const hist=sessionForDate(state.selectedCalDay);const selectedText=hist.length?'Записей: '+hist.length:planByDay(parseISO(state.selectedCalDay))?.name||'День восстановления';
 openModal(`${modalHead('Календарь занятий')}<div class="calendar-month-nav"><button data-cal-shift="-1">‹</button><strong>${safe(new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric'}).format(view))}</strong><button data-cal-shift="1">›</button></div><div class="calendar-grid">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(s=>`<div class="cal-weekday">${s}</div>`).join('')}${cell.join('')}</div><div class="calendar-legend">● Точки — плановые дни. Малиновый — выполнено, штриховка — часть плана. Кольцо — событие, зачёркнуто — пропуск.</div><div class="calendar-day-info"><strong>${formatDate(state.selectedCalDay,{day:'numeric',month:'long',weekday:'long'})}</strong><div>${safe(selectedText)}</div>${hist.map(historyCard).join('')}${calControls(state.selectedCalDay)}${!hist.length && state.selectedCalDay<=today && planByDay(parseISO(state.selectedCalDay))?'<button class="small-outline" style="margin-top:10px" data-manual-complete>✓ Отметить выполнено вручную</button>':''}</div>`);
}
async function markCalendarDone(){const date=state.selectedCalDay, p=planByDay(parseISO(date));if(!p||date>today||sessionForDate(date).length)return;const item={id:crypto.randomUUID(),date,day_id:p.id,duration_sec:0,exercises:[],completed_at:new Date().toISOString()};try{if(!state.demo)await api('workouts',{method:'POST',body:JSON.stringify(item)});state.workouts.unshift(item);demoSave();renderCalendar();renderWorkouts();toast('День отмечен как выполненный ✓');}catch(e){toast(e.message)}}
async function deleteManualWorkout(id){const workout=state.workouts.find(x=>x.id===id);if(!workout||workout.exercises?.length)return;try{if(!state.demo)await api('workouts/'+encodeURIComponent(id),{method:'DELETE'});state.workouts=state.workouts.filter(x=>x.id!==id);demoSave();renderCalendar();renderWorkouts();toast('Отметка убрана');}catch(e){toast(e.message)}}
function settingsModal(){const u=state.user;openModal(`${modalHead('Настройки')}<p class="sheet-sub">Напоминания о занятиях. Данные сохраняются в ${state.demo?'этом браузере':'твоём Telegram-аккаунте'}.</p><form id="settings-form">${settingsFields(prefs())}<label class="toggle"><input type="checkbox" name="reminder_enabled" ${u.reminder_enabled?'checked':''}>Напоминать о тренировках</label><p class="helper">Бот пришлёт уведомление по понедельникам, вторникам, четвергам и пятницам, если ты запустил с ним чат командой /start.</p><div class="field-group"><label class="label" for="reminder-time">Время напоминания</label><select id="reminder-time" class="field" name="reminder_time">${Array.from({length:96},(_,i)=>{const min=i*15;const v=`${String(Math.floor(min/60)).padStart(2,'0')}:${String(min%60).padStart(2,'0')}`;return `<option value="${v}" ${v===u.reminder_time?'selected':''}>${v}</option>`}).join('')}</select></div><div class="field-group"><label class="label" for="reminder-timezone">Часовой пояс</label><input id="reminder-timezone" class="field" name="timezone" value="${safe(u.timezone)}" readonly></div><button type="submit" class="primary full">Сохранить настройки</button></form><p class="plan-help">00:00 — начало выбранного дня. Замеры — в разделе «Прогресс».</p>${state.demo?'<div class="note-card"><span class="note-icon">!</span><div><strong>Локальный деморежим</strong><p>История доступна только в текущем браузере. Напоминания от бота работают после установки на BotHost.</p></div></div>':''}`);}
async function saveSettings(form){const fd=new FormData(form);const p={...prefs(),start:fd.get('start')||prefs().start};
 if(fd.get('ropeBest')!=null){
  if(fd.get('ropeBest'))p.ropeBest=Number(fd.get('ropeBest'));else delete p.ropeBest;
 }
 if(fd.get('weights')!=null){
  p.weights=[...new Set(String(fd.get('weights')).trim().split(/\s+/).filter(Boolean).map(v=>Number(v.replace(',','.'))))].sort((a,b)=>a-b);
  for(const k of ['bench','band','bar','rings','sound','quiet','haptic','report'])p[k]=!!fd.get(k);
 }
 if(!A.valid(p))return toast('Выбери понедельник и веса до 15 кг через пробел.');
 const patch={prefs:p,reminder_enabled:!!fd.get('reminder_enabled'),reminder_time:String(fd.get('reminder_time')),timezone:state.user.timezone};try{if(!state.demo)await api('settings',{method:'POST',body:JSON.stringify(patch)});state.user={...state.user,...patch};demoSave();closeModal();renderWorkouts();toast('Настройки сохранены ✓')}catch(e){toast(e.message)}}
document.addEventListener('click',async e=>{
 const tab=e.target.closest('[data-tab]');if(tab){state.tab=tab.dataset.tab;triggerHaptic();updateScreen();return;}
 if(e.target.closest('[data-close]')){closeModal();return;}
 if(e.target.closest('#settings-btn')){settingsModal();return;}
 if(e.target.closest('#calendar-open')){openCalendar();return;}
 const calendarShortcut=e.target.closest('[data-open-calendar]');if(calendarShortcut){openCalendar(calendarShortcut.dataset.openCalendar||today);return;}
 if(e.target.closest('[data-manual-complete]')){await markCalendarDone();return;}
 const workoutDel=e.target.closest('[data-delete-workout]');if(workoutDel){await deleteManualWorkout(workoutDel.dataset.deleteWorkout);return;}
 const calShift=e.target.closest('[data-cal-shift]');if(calShift){const d=parseISO(state.calendarDate);d.setDate(1);d.setMonth(d.getMonth()+number(calShift.dataset.calShift));state.calendarDate=dateISO(d);renderCalendar();return;}
 const calDay=e.target.closest('[data-calendar-day]');if(calDay){state.selectedCalDay=calDay.dataset.calendarDay;renderCalendar();return;}
 if(e.target.closest('[data-program-guide]')){programGuide();return;}
 if(e.target.closest('[data-resume-session]')){resumeSession();return;}
 const replace=e.target.closest('[data-replace-session]');if(replace){startSession(replace.dataset.replaceSession,true);return;}
 const option=e.target.closest('[data-bar],[data-push-style],[data-session-mode],[data-cardio],[data-rope-level],[data-leg],[data-ready]');
 if(option&&state.session?.warmup_done===false){
  const s=state.session, d=option.dataset;
  if(['easy','standard','short','yuta'].includes(d.sessionMode)){
   const wasShort=s.mode==='short';
   if(!s.barChosen&&PLANS[s.day_id].split==='upper')s.bar=prefs().bar?'pull':'off';
   if(s.mode!==d.sessionMode){
    s.pauseReps=d.sessionMode==='standard';
    s.level=d.sessionMode==='easy'?'start':rope.plan(s.day_id,s.week);s.ready=false;
   }
   s.mode=d.sessionMode;
   if(s.mode==='short'||wasShort){s.cardio=s.mode==='short'?'none':'walk';s.ready=false;s.level='start';}
  }else if(['pull','bandPull','off'].includes(d.bar)&&PLANS[s.day_id].split==='upper'){s.bar=d.bar;s.barChosen=true;
  }else if(['plain','pause'].includes(d.pushStyle)){s.pauseReps=d.pushStyle==='pause';
  }else if(['walk','none','rope'].includes(d.cardio)){
   if(d.cardio==='rope'&&!ropeAllowed(s))return;
   s.cardio=d.cardio;s.ready=false;s.level=s.mode==='easy'?'start':rope.plan(s.day_id,s.week);
  }else if(Object.hasOwn(zones,d.leg)){
   s.check={...s.check,[d.leg]:option.checked};s.legsOpen=true;s.ready=false;
  }else if(d.ropeLevel&&['start','steady','test',rope.plan(s.day_id,s.week)].includes(d.ropeLevel)){s.level=d.ropeLevel;s.ready=false;}
  else if('ready' in d)s.ready=option.checked;
  const scroll=$('.sheet')?.scrollTop||0;
  configure(s);saveSessionCache();renderBriefing();
  if($('.sheet'))$('.sheet').scrollTop=scroll;
  return;
 }
 if(e.target.closest('[data-warmup-done]')&&state.session){
  const s=state.session;
  refreshDate();
  if(s.cardio==='rope'&&!ropeAllowed(s)){
   s.cardio='walk';s.ready=false;configure(s);renderBriefing();return toast('Сегодня прыжки отключены.');
  }
  if(A.advise(s.check||{})==='rest'||s.cardio==='rope'&&!s.ready)return;
  if(s.cardio==='rope')rope.setAudio(s.exercises.at(-1),prefs().sound);
  refreshDate();s.date=today;s.warmup_done=true;s.started_at=Date.now();saveSessionCache();renderExercise();return;
 }
 const current=state.session?.exercises[state.sessionIndex];
 if(current?.key==='rope'){
  if(e.target.closest('[data-rope-audio]')){rope.setAudio(current,e.target.checked);return;}
  if(e.target.closest('[data-rope-toggle]')){rope.toggle(current,saveSessionCache,triggerHaptic);return;}
  if(e.target.closest('[data-rope-reset]')){if(confirm('Сбросить весь таймер скакалки?')){rope.reset(current,saveSessionCache);if(current.level==='test'){delete current.jumps;renderExercise();}}return;}
  if(e.target.closest('[data-change-walk]')&&!current.sets[0].done){
   rope.pause();
   state.session.exercises[state.sessionIndex]=buildSessionRows(PLANS[state.session.day_id],'easy').at(-1);
   state.session.cardio='walk';saveSessionCache();renderExercise();return;
  }
 }
 if(e.target.closest('[data-finish-early]')){
  if(confirm('Сохранить только отмеченные подходы и завершить занятие?'))await finishSession();return;
 }
 const start=e.target.closest('[data-start]');if(start){startSession(start.dataset.start);return;}
 const mark=e.target.closest('[data-mark-set]');if(mark){const row=state.session?.exercises[state.sessionIndex];if(!row||state.session.warmup_done===false)return;const item=row.sets[number(mark.dataset.markSet)];if(!item)return;rope.pause();
 if(row.key==='rope'&&!item.done){
  const testing=row.level==='test';
  if(testing&&item.reps<3)return toast('Укажи минуты вместе с разминкой.');
  if(testing&&!(row.elapsedMs>=180000))return toast('Сначала пройди минутный тест по таймеру.');
  if((testing||row.jumps!=null)&&(!Number.isInteger(row.jumps)||row.jumps<1||row.jumps>(testing?600:30000)))return toast('Укажи целое число прыжков от 1 до '+(testing?600:30000));
 }
 if(row.key==='rope'&&!item.done && row.elapsedMs>0 && item.reps*60000>row.elapsedMs+30000 &&
    !confirm('Таймер прошёл меньше указанного времени. Учесть минуты, выполненные без таймера?'))return;
 if(!item.done&&row.effort==='pain'){toast('При боли остановись и пропусти оставшиеся подходы.');return;}
 if(!item.done&&(!Number.isInteger(item.reps)||item.reps<1||item.reps>300||(EX[row.key].type==='dumbbell'&&(item.weight==null||item.weight===''||!Number.isFinite(Number(item.weight))||item.weight<0||item.weight>15)))){toast(isAerobic(row)?'Укажи фактические минуты.':'Проверь целое число повторов и вес гантели.');return;}item.done=!item.done;
 if(item.done&&EX[row.key].type==='dumbbell')for(const next of row.sets)if(!next.done&&next.weight==='')next.weight=item.weight;
 saveSessionCache();renderExercise();if(item.done&&row.sets.some(x=>!x.done))startRest(row.rest??EX[row.key].rest);return;}
 const prev=e.target.closest('[data-prev-ex]');if(prev){state.sessionIndex=Math.max(0,state.sessionIndex-1);renderExercise();return;}
 const next=e.target.closest('[data-next-ex]');if(next){rope.pause();if(state.sessionIndex<state.session.exercises.length-1){state.sessionIndex++;renderExercise();}else if(state.session.exercises.every(r=>r.sets.every(t=>t.done))||!state.session.exercises.some(r=>doneSets(r).length)||confirm('Есть пропущенные подходы. Сохранить только выполненное и завершить?'))await finishSession();return;}
 if(e.target.closest('[data-skip-rest]')){stopTimer();const el=$('#rest-placeholder');if(el)el.innerHTML='';return;}
});
document.addEventListener('input',e=>{
 const field=e.target.closest('[data-jumps]');
 if(!field)return;
 const row=state.session?.exercises[state.sessionIndex];
 if(row?.key!=='rope'||row.sets[0].done)return;
 row.jumps=field.value===''?null:Number(field.value);saveSessionCache();
});
document.addEventListener('input',e=>{const el=e.target.closest('[data-set-value]');if(el&&state.session){const row=state.session.exercises[state.sessionIndex];const n=number(el.dataset.setValue);const key=el.dataset.key;if(!row?.sets[n]||!['reps','weight'].includes(key))return;if(row.sets[n].done)return;row.sets[n][key]=el.value===''?'':Number(el.value);saveSessionCache();}});
document.addEventListener('submit',async e=>{if(e.target.id==='move-form'){e.preventDefault();await moveDay(e.target);return;}if(e.target.id==='settings-form'){e.preventDefault();await saveSettings(e.target);}});
window.FORMA_BRIDGE={state,api,toast,demoSave,renderWorkouts,openModal,closeModal,modalHead,get today(){return today},strengthCount,safe,number,formatDate};
async function init(){if(state.demo){loadDemo();$('#demo-tag').classList.remove('hidden');}else{try{const data=await api('bootstrap');state.user=cleanUser(data.user);
 try{
  const old=localStorage.getItem('forma-active-session');
  if(old&&!localStorage.getItem(cacheKey())&&validSession(JSON.parse(old))&&JSON.parse(old).program_version!=='athletic-3'){
   localStorage.setItem(cacheKey(),old);localStorage.removeItem('forma-active-session');
  }
 }catch{}
 state.workouts=data.workouts||[];
 let size=state.workouts.length;
 while(size===200){const page=await api('archive?offset='+state.workouts.length);size=page.workouts.length;state.workouts.push(...page.workouts);}
 state.weights=data.weights||[];}catch(err){state.user={...norm};state.workouts=[];toast('Ошибка подключения: '+err.message);openModal(`${modalHead('Не удалось войти')}<p class="inline-error">${safe(err.message)}</p><p class="sheet-sub">Открой мини-приложение из Telegram-бота. Если проблема осталась — проверь настройки сервера и ID владельца.</p><button class="primary full" onclick="location.reload()">Повторить</button>`);}}if(!A.valid(state.user.prefs)){
 state.user.prefs=A.defaults(today);
 if(!state.demo&&state.user.user_id)try{await setPrefs(state.user.prefs)}catch(err){toast(err.message)}
 }demoSave();updateScreen();window.FORMA_APP_READY=true;setTimeout(()=>window.dispatchEvent(new Event('forma:ready')),0);}
function refreshDate(){
 const local=dateISO();
 if(today!==local){today=local;renderWorkouts();}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDate()});
window.addEventListener('focus',refreshDate);
setInterval(refreshDate,30000);
init();
})();
