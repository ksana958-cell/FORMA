(() => {
'use strict';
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
const norm={reminder_enabled:0,reminder_time:'18:00',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Moscow',first_name:'Спортсмен'};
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
function triggerHaptic(){try{tg?.HapticFeedback?.impactOccurred('light')}catch{}}
function updateScreen(){
  $$('.screen').forEach(el=>el.classList.toggle('active',el.id==='workouts-screen'));
  $$('.tab').forEach(el=>{const active=el.dataset.tab===state.tab;el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  $('#main-scroll').scrollTop=0;window.scrollTo(0,0);
  renderWorkouts();
}
function planByDay(d){return Object.values(PLANS).find(p=>p.weekday===d.getDay());}
function nextPlan(){const now=parseISO(today);for(let i=0;i<8;i++){const d=new Date(now);d.setDate(now.getDate()+i);const plan=planByDay(d);if(plan)return {plan,date:dateISO(d),days:i};}return null;}
const sessionForDate=(d)=>state.workouts.filter(s=>s.date===d);
function renderWorkouts(){
  const now=new Date(), nx=nextPlan(), status=dayStatus(today),done=!!status, todayPlan=planByDay(now);
  const plan=todayPlan||nx.plan;
  const mon=new Date();mon.setDate(mon.getDate()-((mon.getDay()+6)%7));
  const active=new Set(state.workouts.filter(w=>w.date>=dateISO(mon)&&w.date<=today&&(strengthCount(w)||!w.exercises?.length)).map(w=>w.date)).size;
  $('#week-summary').innerHTML=`<span>СИЛОВЫЕ ДНИ</span><strong>${active}<span> / 4</span></strong>`;
  $('#today-label').textContent=new Intl.DateTimeFormat('ru-RU',{weekday:'short',day:'numeric',month:'long'}).format(now).toUpperCase();
  const label=done?(status==='partial'?'СЕГОДНЯ · ЧАСТИЧНО':'СЕГОДНЯ · ВЫПОЛНЕНО'):todayPlan?'СЕГОДНЯ · СИЛОВАЯ':'СЕГОДНЯ · ВОССТАНОВЛЕНИЕ';
  const title=done?(status==='partial'?'Часть плана сохранена':'Результат записан'):todayPlan?plan.name:'День отдыха';
  const subtitle=done?'В календаре можно посмотреть запись за сегодня.':todayPlan?plan.focus:(nx.days===1?'ЗАВТРА':formatDate(nx.date).toUpperCase())+' · '+plan.name;
  const facet='<svg viewBox="0 0 180 220" aria-hidden="true"><path d="M55 16L160 44 122 72 64 59 33 194 9 174Z" fill="#C3073F"/><path d="M55 16L64 59 160 44Z" fill="#F72D68"/><path d="M64 59L9 174 33 194Z" fill="#950740"/><path d="M68 87L139 103 107 134 57 120Z" fill="#950740"/><path d="M68 87L107 134 139 103Z" fill="#C3073F"/><path d="M118 155L165 179 132 194Z" fill="#6F2232"/><path d="M148 14L171 23 165 40Z" fill="#950740"/></svg>';
  $('#hero-card').classList.toggle('is-complete',done);
  $('#hero-card').innerHTML=`<div class="hero-label"><span class="hero-dot"></span>${safe(label)}</div><div class="hero-illust" aria-hidden="true">${facet}</div><h2>${safe(title)}</h2><p>${safe(subtitle)}</p>${done?'<div class="hero-details"><span>Запись за сегодня</span></div>':`<div class="hero-details"><span><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M10 5v5l3 2"/></svg>${safe(plan.duration)} мин</span><span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7v6m3-8v10m8-10v10m3-8v6M6 10h8"/></svg>${plan.exercises.length} этапов</span></div>`}<div class="hero-bottom"><button class="hero-button" ${done?'data-open-calendar="'+today+'"':'data-start="'+safe(plan.id)+'"'}>${done?'Посмотреть результат':todayPlan?'Начать тренировку':'Посмотреть план'}</button></div>`;
  const week=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  $('#week-card').innerHTML=week.map((name,i)=>{const d=new Date(mon);d.setDate(mon.getDate()+i);const key=dateISO(d);const completed=dayStatus(key);const scheduled=!!planByDay(d);return `<button class="week-day" data-open-calendar="${key}" aria-haspopup="dialog" ${key===today?'aria-current="date"':''} aria-label="${safe(formatDate(key,{weekday:'long',day:'numeric',month:'long'}))}: ${completed==='partial'?'частично':completed?'выполнено':scheduled?'тренировка':'восстановление'}"><span class="week-day-name">${name}</span><span class="week-day-circle ${key===today?'today':''} ${scheduled?'scheduled':''} ${completed}">${d.getDate()}</span></button>`}).join('');
  $('#plan-list').innerHTML=Object.values(PLANS).map((p,i)=>`<button class="plan-card" data-start="${p.id}"><span class="plan-number">${String(i+1).padStart(2,'0')}</span><span class="plan-info"><span class="plan-weekday">${safe(p.short)}</span><strong>${safe(p.name)}</strong><small>${p.duration} мин · ${p.split==='upper'?'дорожка / скакалка':'ходьба по желанию'}</small></span><span class="plan-arrow" aria-hidden="true">↗</span></button>`).join('');
  const cached=sessionStorageGet();
  $('#resume-session').innerHTML=validSession(cached)?`<button class="small-outline full" data-resume-session>Продолжить сохранённую тренировку · ${safe(formatDate(cached.date))}</button>`:'';
  window.dispatchEvent(new Event('forma:workouts-rendered'));
}
function openModal(html){ window.FORMA_VISUALS?.stop?.();$('#overlay-root').innerHTML=`<div class="overlay"><section class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</section></div>`;window.FORMA_VISUALS?.mount?.(); $('.overlay').addEventListener('click',e=>{if(e.target===e.currentTarget)closeModal();});}
function closeModal(){rope.pause();window.FORMA_VISUALS?.stop?.();stopTimer();$('#overlay-root').innerHTML='';renderWorkouts();}
function modalHead(title){return `<div class="sheet-head"><h2>${safe(title)}</h2><button class="close-btn" data-close aria-label="Закрыть">×</button></div>`}
function validSession(s){return s&&/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&['mon','tue','wed','thu','fri'].includes(s.day_id)&&Array.isArray(s.exercises)&&s.exercises.length>0&&s.exercises.every(row=>EX[row.key]&&Array.isArray(row.sets)&&row.sets.length>0);}
function needsEasyStart(){return new Set(state.workouts.filter(w=>w.exercises?.some(x=>EX[x.key]?.type!=='cardio'&&x.sets?.some(a=>a.done))).map(w=>w.date)).size<4;}
function buildSessionRows(plan,mode,pause=mode==='standard'){return plan.exercises.map(key=>{
 if(key==='pushUp'&&pause)key='pushPause';
 const e=prescription(key,plan.id),isCardio=e.type==='cardio';
 const accessory=['reverseCrunch','reverseCurl','lateralRaise','rearFly','shoulderPress','pushUp','pushPause','calfRaise','gluteBridge'].includes(key);
 const count=mode==='short'&&!isCardio?2:mode==='easy'&&!isCardio?Math.min(accessory?1:2,e.sets):e.sets;
 const last=[...state.workouts].sort((a,b)=>b.date.localeCompare(a.date)||(b.completed_at||'').localeCompare(a.completed_at||'')).flatMap(w=>w.exercises||[]).find(x=>x.key===key&&x.sets?.some(a=>a.done));
 const recorded=(last?.sets||[]).filter(x=>x.done&&Number.isFinite(x.weight));
 return {key,target_reps:e.reps,rest:e.rest,sets:Array.from({length:count},(_,i)=>({reps:isCardio?(mode==='easy'?8:plan.cardio):Number(e.reps.match(/\d+/)?.[0]||10),weight:e.type==='dumbbell'?(recorded[i]?.weight??recorded.at(-1)?.weight??''):0,done:false}))};
});}
function resumeSession(){const cached=sessionStorageGet();if(!validSession(cached))return;state.session=cached;cached.cardio??='walk';const pending=cached.exercises.findIndex(row=>row.sets.some(x=>!x.done));state.sessionIndex=Number.isInteger(cached.cursor)&&cached.exercises[cached.cursor]?cached.cursor:pending<0?cached.exercises.length-1:pending;if(cached.warmup_done===false&&PLANS[cached.day_id])renderBriefing();else renderExercise();}
function startSession(id,replace=false){
 refreshDate();
 triggerHaptic();const plan=PLANS[id];if(!plan)return;const cached=sessionStorageGet();
 if(!replace&&validSession(cached)){
  if(cached.day_id===id&&cached.date===today){resumeSession();return;}
  if(cached.exercises.some(row=>row.elapsedMs>0||row.sets.some(x=>x.done))){openModal(`${modalHead('Есть незавершённая тренировка')}<p class="sheet-sub">За ${safe(formatDate(cached.date))} уже есть прогресс. Можно продолжить занятие или начать новое. При начале нового этот черновик будет заменён.</p><button class="primary full" data-resume-session>Продолжить сохранённую</button><button class="secondary full" style="margin-top:12px" data-replace-session="${safe(id)}">Начать новую тренировку</button>`);return;}
 }
 const mode=needsEasyStart()?'easy':'standard';
 state.session={id:crypto.randomUUID(),day_id:id,date:today,started_at:Date.now(),program_version:window.FORMA_PROGRAM_VERSION,mode,pauseReps:mode==='standard',cardio:'walk',level:'start',warmup_done:false,exercises:buildSessionRows(plan,mode)};
 if(plan.split==='upper'){state.session.bar=mode==='standard'?'pull':'off';configure(state.session);}
 state.sessionIndex=0;if(replace)localStorage.removeItem('forma-active-session');renderBriefing();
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
 const text=sets.map(t=>isAerobic(row)?t.reps+' мин':EX[row.key]?.type==='dumbbell'?t.weight+' кг × '+t.reps:t.reps+' повт.').join(' · ');
 return `<li><b>${safe(EX[row.key]?.name||row.key)}</b><span>${safe(text)}${row.key==='rope'?(row.level==='steady'?' · 20/40':' · 15/45'):''}</span></li>`;
}
function historyCard(w){
 const title=PLANS[w.day_id]?.name||'Прежняя программа';
 if(!w.exercises?.length)return `<p class="helper">${safe(title)} · ручная отметка</p><button class="small-outline" data-delete-workout="${safe(w.id)}">Убрать отметку</button>`;
 return `<div class="history-entry"><strong>${safe(title)}</strong>
 <p>${completedWorkout(w)?'Выполнено':'Часть плана'} · Силовых подходов: ${strengthCount(w)}</p>
 <ul class="log-list">${w.exercises.map(historyRow).join('')}</ul></div>`;
}
function configure(s){
 const plan=PLANS[s.day_id];
 const short=s.mode==='short';
 let rows=buildSessionRows(plan,s.mode,s.pauseReps).filter(row=>!isAerobic(row));
 if(short)rows=rows.filter(row=>plan.shortKeys.includes(row.key));
 if(plan.split==='upper'&&['pull','bandPull'].includes(s.bar)){
  const key=s.bar, ex=EX[key],n=s.mode==='standard'?3:2;
  const row=rows.find(r=>r.key==='oneRow');
  if(short)rows=rows.filter(r=>r!==row);
  else if(row)row.sets=row.sets.slice(0,s.mode==='standard'?2:1);
  rows.unshift({key,target_reps:ex.reps,rest:120,sets:Array.from({length:n},()=>({reps:key==='pull'?1:4,weight:0,done:false}))});
 }
 if(s.cardio==='walk')rows.push(buildSessionRows(plan,short?'easy':s.mode).at(-1));
 if(s.cardio==='rope' && plan.split==='upper' && !short){
  const level=s.level==='steady'?'steady':'start';
  rows.push({key:'rope',level,rest:0,sets:[{reps:rope.position(level,0).total/60,weight:0,done:false}]});
 }
 s.exercises=rows;
}
function options(attr,choices,selected){
 return `<div class="choice-strip">${choices.map(([value,label])=>`<button class="choice" data-${attr}="${value}" aria-pressed="${selected===value}">${label}</button>`).join('')}</div>`;
}
function renderBriefing(){
 const s=state.session,p=PLANS[s.day_id];if(!p)return;
 const upper=p.split==='upper',short=s.mode==='short',easy=s.mode==='easy';
 const choices=[['walk','Дорожка'],['none','Без кардио']];
 if(upper&&!short)choices.splice(1,0,['rope','Скакалка']);
 const jumping=s.cardio==='rope';
 const guide=upper?['3 минуты спокойной ходьбы.','По 8–10 кругов плечами и сведений лопаток. Затем несколько отжиманий от стены.','Разомни плечи. Перед турником сделай 3–5 лёгких движений лопатками с опорой ног, перед жимом и тягой — лёгкий подход.']:['3 минуты спокойной ходьбы.','Без веса сделай по 6–8 приседаний и отведений таза назад в комфортной амплитуде.','Разомнись с лёгким весом перед первым упражнением и румынской тягой.'];
 const count=s.exercises.filter(x=>!isAerobic(x)).reduce((n,r)=>n+r.sets.length,0);
 const minutes=jumping?rope.position(s.level,0).total/60:s.exercises.find(isAerobic)?.sets[0].reps||0;
 const duration=short?'25–35':easy?(upper?'30–40':'22–30'):(upper?'45–60':'28–38');
 openModal(`${modalHead(p.name)}
 <div class="overline">${p.short} · объём</div>
 ${options('session-mode',[['easy','Лёгкий'],['standard','Полный'],['short','Короткий']],s.mode)}
 <p class="plan-help">${short?'Четыре упражнения по два подхода. Удобно перед учёбой.':easy?'По 1–2 подхода на упражнение. Для старта, после перерыва или в неделю репетиций.':'Обычный объём при хорошем восстановлении. Оставляй 2–3 повтора в запасе.'}</p>
 ${upper&&!short?`<div class="overline">Отжимания</div>
 ${options('push-style',[['plain','Обычные'],['pause','С паузой']],s.exercises.some(r=>r.key==='pushPause')?'pause':'plain')}
 <p class="plan-help">${s.exercises.some(r=>r.key==='pushPause')?'3 секунды вниз, пауза 1–2 секунды, затем вверх. Оставь 2–3 повтора в запасе.':'Сохраняй полную амплитуду. При необходимости подними опору для рук.'}</p>`:''}
 ${upper?`<div class="overline">Турник · цель 10 подряд</div>
 ${options('bar',[['pull','Прямой хват'],['bandPull','С петлёй'],['off','Без турника']],s.bar||'off')}
 <p class="plan-help">${s.bar==='pull'?'Начни с одного чистого повтора за подход. Оставляй хотя бы один в запасе.':s.bar==='bandPull'?'Подбери помощь на 4–6 плавных повторов с запасом.':'В плане остаётся тяга гантели.'}</p>`:''}
 <div class="overline">После силовой</div>
 ${options('cardio',choices,s.cardio)}
 ${jumping?`<section class="rope-setup"><b>Прыжки на двух ногах</b>
 <p>Начни с одного раза в неделю. После двух комфортных занятий без боли в тот и на следующий день можно добавить раунды или второй день. Меняй что-то одно.</p>
 ${options('rope-level',[['start','4 × 15 / 45 с'],['steady','6 × 20 / 40 с']],s.level)}
 <p>2 мин шага, затем чередуй прыжки и шаг. В конце — ещё 2 мин шага. Всего ${s.level==='steady'?10:8} минут.</p>
 <label class="readiness"><input type="checkbox" data-ready ${s.ready?'checked':''}><span>Ходьба, лестница и приседания без боли. Сила и подвижность ног восстановились.</span></label>
 <p>Есть боль или тяжёлая репетиция? Откажись от прыжков. При боли прекрати нагрузку.</p></section>`:`<p class="plan-help">${upper?'После выступления можно обойтись без кардио.':'Если болит нога при ходьбе или на лестнице, отложи нагрузку на ноги. При усталости после танцев выбери лёгкий объём.'}</p>`}
 <div class="plan-summary">${count} силовых подходов · ${duration} мин с разминкой${minutes?' + '+minutes+' мин кардио':''}</div>
 <div class="coach-box"><div class="coach-title">Разминка · 5–7 минут</div>${guide.map((t,i)=>`<div class="coach-step"><span class="coach-index">${i+1}</span><span>${safe(t)}</span></div>`).join('')}</div>
 <details class="fold"><summary>Упражнения и подходы</summary><ol class="session-outline">${s.exercises.map(row=>`<li><span>${safe(EX[row.key].name)}</span><strong>${isAerobic(row)?minutes+' мин':row.sets.length+' × '+safe(row.target_reps)}</strong></li>`).join('')}</ol></details>
 <button class="primary full" data-warmup-done ${jumping&&!s.ready?'disabled':''}>${jumping&&!s.ready?'Сначала проверь готовность ног':'Разминка выполнена'}</button>`);
}
function programGuide(){
 openModal(`${modalHead('Как тренироваться')}
 <div class="coach-box"><div class="coach-title">Пн / Вт / Чт / Пт</div><p>Пн и Чт — верх тела, Вт и Пт — ноги и корпус. Между блоками — отдых. Не догоняй пропущенные дни двойной нагрузкой.</p></div>
 <h3>Выбери объём</h3><p>Первые четыре силовых дня — лёгкие. Полный объём подходит, если к следующей тренировке восстановился. В коротком варианте четыре упражнения по два подхода. В неделю выступлений снизь объём и пропусти прыжки.</p>
 <h3>Турник · цель 10 подряд</h3><p>Пн и Чт после разминки. В полном режиме начни с 1 + 1 + 1, отдыхай 2–3 минуты. Когда два занятия подряд остаётся запас хотя бы в один повтор в каждом подходе, добавь один повтор всего: 2 + 1 + 1, затем 2 + 2 + 1. Не добирай через рывки. Раз в четыре недели вместо обычного блока проверь один чистый подход и внеси максимум в «Прогресс». Петля — отдельный вариант.</p>
 <h3>Как прибавлять</h3><p>Оставляй 2–3 повтора в запасе. Добавляй по одному повтору. Дважды подряд достиг верхней границы во всех подходах с одинаковым весом и хорошей техникой? Возьми следующий доступный вес и вернись к нижней границе. На 15 кг можно добавить паузу в трудной точке или замедлить опускание.</p>
 <p>На жимы, тяги и ноги выделяй 90–120 секунд отдыха, при необходимости до 3 минут. На руки, разведения и корпус — 60–90 секунд. Если два раза подряд результат падает, попробуй лёгкую неделю.</p>
 <h3>Талия и корпус</h3><p>Во вторник — «мёртвый жук» для стабилизации, в пятницу — обратные скручивания для контроля таза. Они укрепляют пресс, но не убирают жир точечно. Сравнивай окружности раз в неделю в «Прогрессе» и следи, сохраняется ли сила.</p>
 <h3>Кардио по самочувствию</h3><p>После силовой — ходьба или отдых. В дни верха вместо ходьбы можно выбрать скакалку. Начни с 4 раундов по 15 секунд прыжков и 45 секунд шага один раз в неделю. Быстрые прогулки и танцы тоже дают нагрузку.</p>
 <p>Если боль мешает ходить или подниматься по лестнице, отложи прыжки и силовые на ноги. При сохраняющейся боли обратись к врачу.</p>
 <a class="source-link" href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noopener noreferrer">Рекомендации ACSM по силовым тренировкам</a>`);
}
function sessionStorageGet(){try{return JSON.parse(localStorage.getItem('forma-active-session')||'null')}catch{return null}}
function saveSessionCache(){
 if(!state.session)return;
 try{localStorage.setItem('forma-active-session',JSON.stringify(state.session));}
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
 const setsHTML=row.sets.map((t,i)=>`<div class="set-row"><div class="set-number">${i+1}</div><label>${isCardio?'Минуты':'Повторы'}<input type="number" min="1" max="300" step="1" data-set-value="${i}" data-key="reps" value="${safe(t.reps)}" ${t.done?'readonly':''}></label>${e.type==='dumbbell'?`<label>Гантель, кг<input type="number" min="0" max="15" step="0.5" placeholder="Вес" data-set-value="${i}" data-key="weight" value="${safe(t.weight??'')}" ${t.done?'readonly':''}></label>`:'<div style="flex:1"></div>'}<button class="set-check ${t.done?'checked':''}" data-mark-set="${i}" aria-pressed="${t.done}" aria-label="Подход ${i+1}: ${t.done?'снять отметку':'отметить выполненным'}">${t.done?'✓':'○'}</button></div>`).join('');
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
 ${jump?`<div id="rope-control">${row.sets[0].done?'':rope.view(row)}</div><p class="plan-help">${row.level==='steady'?'6 × 20 с прыжков / 40 с шага':'4 × 15 с прыжков / 45 с шага'}. Прыгай невысоко и мягко. При боли остановись. Таймер ставится на паузу при сворачивании.</p>`:''}
 ${technique}
 ${jump?'':window.FORMA_V2?.coachHint(row.key,row.sets,e.reps)||''}
 ${e.type==='dumbbell'?'<p class="helper">Вес одной гантели. 0 кг — без отягощения.</p>':''}
 ${e.reps.includes('/')?'<p class="helper">Повторы на каждую сторону. Ставь отметку после обеих сторон.</p>':''}
 <div class="sets-title">${isCardio?'Укажи фактическое время с ходьбой':`Подходы · ${row.sets.length} × ${e.reps}`}</div>${setsHTML}
 ${jump&&!row.sets[0].done?'<button class="small-outline full" data-change-walk>Заменить на ходьбу</button>':''}
 <div class="sheet-footer"><button class="secondary" data-prev-ex ${index===0?'disabled':''}>Назад</button><button class="primary" data-next-ex>${index===s.exercises.length-1?'Завершить тренировку':row.sets.every(t=>t.done)?'Дальше':'Дальше / пропустить'}</button></div>
 ${finished&&index<s.exercises.length-1?'<button class="text-button end-early" data-finish-early>Закончить досрочно</button>':''}`);
}
function stopTimer(){if(state.timerHandle)clearInterval(state.timerHandle);state.timerHandle=null;state.timerUntil=0;}
function startRest(seconds){stopTimer();if(!seconds)return;state.timerUntil=Date.now()+seconds*1000;const update=()=>{const el=$('#rest-placeholder');if(!el){stopTimer();return;}const remain=Math.max(0,Math.ceil((state.timerUntil-Date.now())/1000));el.innerHTML=remain?`<div class="rest-pill">◷ Отдых ${Math.floor(remain/60)}:${String(remain%60).padStart(2,'0')} <button data-skip-rest style="border:0;background:none;color:inherit;font-weight:800">Пропустить ×</button></div>`:'';if(!remain)stopTimer();};update();state.timerHandle=setInterval(update,1000);}
async function finishSession(){const s=state.session;if(!s)return;rope.pause();const anyDone=s.exercises.some(x=>x.sets.some(a=>a.done));if(!anyDone){toast('Отметь хотя бы один выполненный подход.');return;}
 const payload={id:s.id,date:s.date,day_id:s.day_id,duration_sec:Math.max(0,Math.round((Date.now()-s.started_at)/1000)),exercises:s.exercises.map(({key,sets,level})=>({key,sets,...(level?{level}:{})}))};
 if(state.savePending)return;state.savePending=true;
 try{if(!state.demo)await api('workouts',{method:'POST',body:JSON.stringify(payload)});state.workouts.unshift({...payload,completed_at:new Date().toISOString()});demoSave();state.session=null;try{localStorage.removeItem('forma-active-session')}catch{};stopTimer();renderWorkouts();const total=strengthCount(s),minutes=s.exercises.filter(isAerobic).flatMap(doneSets).reduce((n,t)=>n+t.reps,0),complete=s.exercises.every(x=>x.sets.every(y=>y.done));openModal(`<div class="finish-state"><div class="finish-mark">✓</div><h2>${complete?'Тренировка выполнена!':'Тренировка сохранена'}</h2><p>${complete?'Отличная работа. Результат сохранён в календаре и журнале.':'В журнал записаны фактически отмеченные подходы. Часть плана осталась невыполненной — не нужно догонять её через силу.'}</p><div class="finish-stats"><div class="finish-stat"><b>${total}</b><span>Силовых подходов</span></div><div class="finish-stat"><b>${minutes} мин</b><span>Кардио</span></div></div><button class="primary full" data-close>Готово</button></div>`);triggerHaptic();}catch(err){toast('Не удалось сохранить: '+err.message)}finally{state.savePending=false;}}
function openCalendar(date=today){state.selectedCalDay=date;state.calendarDate=date;renderCalendar();}
function renderCalendar(){const view=parseISO(state.calendarDate);const y=view.getFullYear(),m=view.getMonth();const first=new Date(y,m,1);const offset=(first.getDay()+6)%7;const end=new Date(y,m+1,0).getDate();const cell=Array.from({length:offset},()=>'<div class="cal-day empty"></div>');for(let d=1;d<=end;d++){const key=dateISO(new Date(y,m,d,12));const completed=dayStatus(key);const wd=new Date(y,m,d).getDay();cell.push(`<button data-calendar-day="${key}" class="cal-day ${completed} ${planByDay(new Date(y,m,d))?'scheduled':''} ${key===today?'today':''} ${key===state.selectedCalDay?'selected':''}">${d}</button>`);}
 const hist=sessionForDate(state.selectedCalDay);const selectedText=hist.length?'Записей: '+hist.length:planByDay(parseISO(state.selectedCalDay))?.name||'День восстановления';
 openModal(`${modalHead('Календарь занятий')}<div class="calendar-month-nav"><button data-cal-shift="-1">‹</button><strong>${safe(new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric'}).format(view))}</strong><button data-cal-shift="1">›</button></div><div class="calendar-grid">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(s=>`<div class="cal-weekday">${s}</div>`).join('')}${cell.join('')}</div><div class="calendar-legend">● Точки — плановые дни. Малиновый — выполнено, штриховка — часть плана.</div><div class="calendar-day-info"><strong>${formatDate(state.selectedCalDay,{day:'numeric',month:'long',weekday:'long'})}</strong><div>${safe(selectedText)}</div>${hist.map(historyCard).join('')}${!hist.length && state.selectedCalDay<=today && planByDay(parseISO(state.selectedCalDay))?'<button class="small-outline" style="margin-top:10px" data-manual-complete>✓ Отметить выполнено вручную</button>':''}</div>`);
}
async function markCalendarDone(){const date=state.selectedCalDay, p=planByDay(parseISO(date));if(!p||date>today||sessionForDate(date).length)return;const item={id:crypto.randomUUID(),date,day_id:p.id,duration_sec:0,exercises:[],completed_at:new Date().toISOString()};try{if(!state.demo)await api('workouts',{method:'POST',body:JSON.stringify(item)});state.workouts.unshift(item);demoSave();renderCalendar();renderWorkouts();toast('День отмечен как выполненный ✓');}catch(e){toast(e.message)}}
async function deleteManualWorkout(id){const workout=state.workouts.find(x=>x.id===id);if(!workout||workout.exercises?.length)return;try{if(!state.demo)await api('workouts/'+encodeURIComponent(id),{method:'DELETE'});state.workouts=state.workouts.filter(x=>x.id!==id);demoSave();renderCalendar();renderWorkouts();toast('Отметка убрана');}catch(e){toast(e.message)}}
function settingsModal(){const u=state.user;openModal(`${modalHead('Настройки')}<p class="sheet-sub">Напоминания о занятиях. Данные сохраняются в ${state.demo?'этом браузере':'твоём Telegram-аккаунте'}.</p><form id="settings-form"><label class="toggle"><input type="checkbox" name="reminder_enabled" ${u.reminder_enabled?'checked':''}>Напоминать о тренировках</label><p class="helper">Бот пришлёт уведомление по понедельникам, вторникам, четвергам и пятницам, если ты запустил с ним чат командой /start.</p><div class="field-group"><label class="label" for="reminder-time">Время напоминания</label><select id="reminder-time" class="field" name="reminder_time">${Array.from({length:96},(_,i)=>{const min=i*15;const v=`${String(Math.floor(min/60)).padStart(2,'0')}:${String(min%60).padStart(2,'0')}`;return `<option value="${v}" ${v===u.reminder_time?'selected':''}>${v}</option>`}).join('')}</select></div><div class="field-group"><label class="label" for="reminder-timezone">Часовой пояс</label><input id="reminder-timezone" class="field" name="timezone" value="${safe(u.timezone)}" readonly></div><button type="submit" class="primary full">Сохранить настройки</button></form><p class="plan-help">00:00 — начало выбранного дня. Замеры — в разделе «Прогресс».</p>${state.demo?'<div class="note-card"><span class="note-icon">!</span><div><strong>Локальный деморежим</strong><p>История доступна только в текущем браузере. Напоминания от бота работают после установки на BotHost.</p></div></div>':''}`);}

async function saveSettings(form){const fd=new FormData(form);const patch={reminder_enabled:!!fd.get('reminder_enabled'),reminder_time:String(fd.get('reminder_time')),timezone:state.user.timezone};try{if(!state.demo)await api('settings',{method:'POST',body:JSON.stringify(patch)});state.user={...state.user,...patch};demoSave();closeModal();renderWorkouts();toast('Настройки сохранены ✓')}catch(e){toast(e.message)}}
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
 const option=e.target.closest('[data-bar],[data-push-style],[data-session-mode],[data-cardio],[data-rope-level],[data-ready]');
 if(option&&state.session?.warmup_done===false){
  const s=state.session, d=option.dataset;
  if(['easy','standard','short'].includes(d.sessionMode)){
   const wasShort=s.mode==='short';
   if(!s.barChosen&&PLANS[s.day_id].split==='upper')s.bar=d.sessionMode==='standard'?'pull':'off';
   if(s.mode!==d.sessionMode)s.pauseReps=d.sessionMode==='standard';
   s.mode=d.sessionMode;
   if(s.mode==='short'||wasShort){s.cardio=s.mode==='short'?'none':'walk';s.ready=false;s.level='start';}
  }else if(['pull','bandPull','off'].includes(d.bar)&&PLANS[s.day_id].split==='upper'){s.bar=d.bar;s.barChosen=true;
  }else if(['plain','pause'].includes(d.pushStyle)){s.pauseReps=d.pushStyle==='pause';
  }else if(['walk','none','rope'].includes(d.cardio)){
   if(d.cardio==='rope'&&(PLANS[s.day_id].split!=='upper'||s.mode==='short'))return;
   s.cardio=d.cardio;s.ready=false;s.level='start';
  }else if(['start','steady'].includes(d.ropeLevel)){s.level=d.ropeLevel;s.ready=false;}
  else if('ready' in d)s.ready=option.checked;
  const scroll=$('.sheet')?.scrollTop||0;
  configure(s);saveSessionCache();renderBriefing();
  if($('.sheet'))$('.sheet').scrollTop=scroll;
  return;
 }
 if(e.target.closest('[data-warmup-done]')&&state.session){
  const s=state.session;
  if(s.cardio==='rope'&&!s.ready)return;
  refreshDate();s.date=today;s.warmup_done=true;s.started_at=Date.now();saveSessionCache();renderExercise();return;
 }
 const current=state.session?.exercises[state.sessionIndex];
 if(current?.key==='rope'){
  if(e.target.closest('[data-rope-audio]')){rope.setAudio(current,e.target.checked);return;}
  if(e.target.closest('[data-rope-toggle]')){rope.toggle(current,saveSessionCache,triggerHaptic);return;}
  if(e.target.closest('[data-rope-reset]')){if(confirm('Сбросить весь таймер скакалки?'))rope.reset(current,saveSessionCache);return;}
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
 if(row.key==='rope'&&!item.done && row.elapsedMs>0 && item.reps*60000>row.elapsedMs+30000 &&
    !confirm('Таймер прошёл меньше указанного времени. Учесть минуты, выполненные без таймера?'))return;
 if(!item.done&&(!Number.isInteger(item.reps)||item.reps<1||item.reps>300||(EX[row.key].type==='dumbbell'&&(item.weight==null||item.weight===''||!Number.isFinite(Number(item.weight))||item.weight<0||item.weight>15)))){toast(isAerobic(row)?'Укажи фактические минуты.':'Проверь целое число повторов и вес гантели.');return;}item.done=!item.done;
 if(item.done&&EX[row.key].type==='dumbbell')for(const next of row.sets)if(!next.done&&next.weight==='')next.weight=item.weight;
 saveSessionCache();renderExercise();if(item.done&&row.sets.some(x=>!x.done))startRest(row.rest??EX[row.key].rest);return;}
 const prev=e.target.closest('[data-prev-ex]');if(prev){state.sessionIndex=Math.max(0,state.sessionIndex-1);renderExercise();return;}
 const next=e.target.closest('[data-next-ex]');if(next){rope.pause();if(state.sessionIndex<state.session.exercises.length-1){state.sessionIndex++;renderExercise();}else if(state.session.exercises.every(r=>r.sets.every(t=>t.done))||!state.session.exercises.some(r=>doneSets(r).length)||confirm('Есть пропущенные подходы. Сохранить только выполненное и завершить?'))await finishSession();return;}
 if(e.target.closest('[data-skip-rest]')){stopTimer();const el=$('#rest-placeholder');if(el)el.innerHTML='';return;}

});
document.addEventListener('input',e=>{const el=e.target.closest('[data-set-value]');if(el&&state.session){const row=state.session.exercises[state.sessionIndex];const n=number(el.dataset.setValue);const key=el.dataset.key;if(!row?.sets[n]||!['reps','weight'].includes(key))return;if(row.sets[n].done)return;row.sets[n][key]=el.value===''?'':Number(el.value);saveSessionCache();}});
document.addEventListener('submit',async e=>{if(e.target.id==='settings-form'){e.preventDefault();await saveSettings(e.target);}});
window.FORMA_BRIDGE={state,api,toast,demoSave,renderWorkouts,openModal,closeModal,modalHead,get today(){return today},strengthCount,safe,number,formatDate};
async function init(){if(state.demo){loadDemo();$('#demo-tag').classList.remove('hidden');}else{try{const data=await api('bootstrap');state.user=cleanUser(data.user);state.workouts=data.workouts||[];state.weights=data.weights||[];}catch(err){state.user={...norm};toast('Ошибка подключения: '+err.message);openModal(`${modalHead('Не удалось войти')}<p class="inline-error">${safe(err.message)}</p><p class="sheet-sub">Открой мини-приложение из Telegram-бота. Если проблема осталась — проверь настройки сервера и ID владельца.</p><button class="primary full" onclick="location.reload()">Повторить</button>`);}}updateScreen();window.FORMA_APP_READY=true;setTimeout(()=>window.dispatchEvent(new Event('forma:ready')),0);}
function refreshDate(){
 const local=dateISO();
 if(today!==local){today=local;renderWorkouts();}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDate()});
window.addEventListener('focus',refreshDate);
setInterval(refreshDate,30000);
init();
})();
