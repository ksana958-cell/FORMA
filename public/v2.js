/* FORMA — progress measurements, training guidance and private progress photos. */
(() => {
'use strict';
const B=window.FORMA_BRIDGE;
if(!B)return;
const S=B.state, $=(s,root=document)=>root.querySelector(s), e=B.safe;
const EXTRA_KEY='forma-demo-v2';
let extra={metrics:[],lower:[],waists:[],photos:[]},photoCache=new Map();
function localRead(){try{const saved=JSON.parse(localStorage.getItem(EXTRA_KEY)||'{}');extra={metrics:Array.isArray(saved.metrics)?saved.metrics:[],lower:Array.isArray(saved.lower)?saved.lower:[],waists:Array.isArray(saved.waists)?saved.waists:[],photos:Array.isArray(saved.photos)?saved.photos:[]};}catch{}}
function localWrite(){if(!S.demo)return;try{const saved=JSON.parse(localStorage.getItem(EXTRA_KEY)||'{}');localStorage.setItem(EXTRA_KEY,JSON.stringify({...saved,...extra}));return true;}catch{B.toast('Место в браузере закончилось: фото лучше сохранить отдельно.')}}
function dName(date){return new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'}).format(new Date(date+'T12:00:00'))}
function chart(data,key,color){const rows=[...data].filter(v=>Number.isFinite(+v[key])).sort((a,b)=>a.date.localeCompare(b.date));if(!rows.length)return `<div class="empty">Пока нет измерений — добавь первую запись</div>`;const last=rows.slice(-14),W=320,H=114,P=15;let vs=last.map(x=>Number(x[key])),min=Math.min(...vs),max=Math.max(...vs);const range=Math.max(max-min,1),pad=range*.35;min-=pad;max+=pad;const pt=last.map((x,i)=>[(P+(W-2*P)*(last.length===1?.5:i/(last.length-1))),H-P-(Number(x[key])-min)/(max-min)*(H-2*P)]);const coords=pt.map(p=>p.join(',')).join(' ');return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="График ${e(key)}"><path d="M${P} ${H-P}H${W-P}" stroke="#6a4656" stroke-width="1"/>${last.length>1?`<polyline points="${coords}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`:''}${pt.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${color}"><title>${e(last[i].date)} · ${e(last[i][key])}</title></circle>`).join('')}</svg><div class="v2-muted">${dName(last[0].date)} — ${dName(last[last.length-1].date)} · ${e(key)}: ${last.at(-1)[key]}</div>`;}
function lowerTrend(){
 const rows=[...extra.lower].sort((a,b)=>b.date.localeCompare(a.date));
 if(!rows.length)return 'Низ живота · добавь первый замер';
 const last=rows[0],fmt=n=>n.toFixed(1).replace('.',',');
 const days=r=>(Date.parse(last.date)-Date.parse(r.date))/86400000;
 const base=rows.filter(r=>days(r)>=21&&days(r)<=35).sort((a,b)=>Math.abs(days(a)-28)-Math.abs(days(b)-28))[0];
 const delta=base?Math.round((last.cm-base.cm)*10)/10:0;
 const diff=base?(delta>0?'+':'')+fmt(delta)+' см за '+days(base)+' дн.':'Для сравнения нужен замер за 21–35 дней до последнего';
 return 'Низ живота · '+fmt(+last.cm)+' см · '+dName(last.date)+'<br>'+diff;
}
function renderMini(){
 const el=$('#progress-compact');if(!el)return;
 const last=[...S.weights].sort((a,b)=>b.date.localeCompare(a.date))[0];
 const waist=[...extra.waists].sort((a,b)=>b.date.localeCompare(a.date))[0];
 const days=new Set(S.workouts.filter(w=>B.strengthCount(w)||!w.exercises?.length).map(w=>w.date)).size;
 el.innerHTML=`<div class="v2-feature"><div class="v2-feature-header"><div><h3>Мои показатели</h3></div><button class="v2-primary" data-v2-progress>Замеры</button></div><div class="v2-nums">
 <div class="v2-stat"><b>${last?e(String(last.kg).replace('.',','))+' кг':'—'}</b><span>Вес</span></div>
 <div class="v2-stat"><b>${waist?e(String(waist.cm).replace('.',','))+' см':'—'}</b><span>Талия</span></div>
 <div class="v2-stat"><b>${days}</b><span>Дней с силовой</span></div></div><p class="lower-trend">${lowerTrend()}</p></div>`;
}
function strengthHistory(){
 const logs=new Map();
 const sorted=[...S.workouts].sort((a,b)=>b.date.localeCompare(a.date)||(b.completed_at||'').localeCompare(a.completed_at||''));
 for(const w of sorted)for(const row of w.exercises||[]){
  const ex=window.FORMA_EXERCISES[row.key],sets=row.sets.filter(t=>t.done);
  if(!ex||ex.type==='cardio'||!sets.length)continue;
  if(!logs.has(row.key))logs.set(row.key,[]);
  const log=logs.get(row.key);
  if(log.length<2)log.push({date:w.date,line:sets.map(t=>ex.type==='dumbbell'?t.weight+' × '+t.reps+(ex.seconds?' с':''):t.reps+(ex.seconds?' с':' повт.')).join(' · ')});
 }
 if(!logs.size)return '<p class="plan-help">Отметь силовые подходы, чтобы сравнить результаты двух занятий.</p>';
 return `<p class="plan-help">Последние два занятия · кг на гантель × повторы или секунды. Для односторонних движений — на каждую сторону.</p>`+
 Array.from(logs,([key,log])=>`<details class="fold"><summary>${e(window.FORMA_EXERCISES[key].name)}</summary>${strengthChart(key)}${log.map(l=>`<div class="log-compare"><span>${dName(l.date)}</span><b>${e(l.line)}</b></div>`).join('')}</details>`).join('');
}
window.addEventListener('forma:workouts-rendered',renderMini);
const indicators=[
 ['shoulders','Плечи, см',50,250],['thigh','Бедро, см',20,130],['forearm','Предплечье без стороны, см',10,80],
 ['forearmLeft','Левое предплечье, см',10,80],['forearmRight','Правое предплечье, см',10,80],
 ['chest','Грудь, см',40,220],['arm','Бицепс в напряжении, см',10,90],
 ['maxPull','Подтягивания без помощи',0,100],['maxPush','Максимум обычных отжиманий',0,500],['height','Рост, см',100,250]
];
const arms=['forearmLeft','forearmRight'];
function metricFields(forArms=false){
 return indicators.filter(([k])=>k!=='forearm'&&arms.includes(k)===forArms).map(([key,label,min,max])=>`<label class="field-group"><span class="label">${label}</span>
 <input class="field" name="${key}" type="number" step="${['maxPull','maxPush'].includes(key)?1:0.1}" min="${min}" max="${max}" inputmode="${['maxPull','maxPush'].includes(key)?'numeric':'decimal'}"></label>`).join('');
}
function pullGoal(){
 const best=Math.max(0,...S.workouts.flatMap(h=>h.exercises?.filter(r=>r.key==='pull').flatMap(r=>r.sets.filter(t=>t.done).map(t=>t.reps))||[]),...extra.metrics.filter(r=>r.metric==='maxPull').map(r=>Number(r.value)));
 return `<div class="lower-trend">Турник · ${best>=10?'цель достигнута!':'цель 10 подряд'}<br>${best?'Рекорд: '+best:'Внеси максимум за один подход'} · прямой хват без помощи</div>`;
}
function metricHistory(){
 return indicators.map(([key,label])=>{
  const rows=extra.metrics.filter(r=>r.metric===key).sort((a,b)=>b.date.localeCompare(a.date));
  if(!rows.length)return '';
  return `<details class="fold"><summary>${label} · ${e(String(rows[0].value).replace('.',','))}</summary>
  ${chart(rows,'value','#ff679a')}${rows.slice(0,12).map(r=>`<div class="log-compare"><span>${dName(r.date)}</span><b>${e(String(r.value).replace('.',','))}</b></div>`).join('')}</details>`;
 }).join('');
}
const A=window.FORMA3,EX=window.FORMA_EXERCISES;
const angles={front:'Спереди',forearmLeft:'Левое предплечье',forearmRight:'Правое предплечье',side:'Сбоку',back:'Со спины',target:'Ориентир',other:'Другой'};
function summary(month=B.today.slice(0,7)){
 const rows=S.workouts.filter(w=>w.date.startsWith(month)),p=S.user.prefs;
 const planned=new Set(),full=new Set(),part=new Set();
 let d=month+'-01';
 while(d.startsWith(month)&&d<=B.today){
  const slot=A.slot(p,d);
  if(slot&&slot.week>0&&slot.week<=12&&!['rest','show'].includes(p.events[d])){
   planned.add(d);
   const logs=rows.filter(w=>w.date===d&&w.day_id===slot.id);
   if(logs.some(A.complete))full.add(d);
   else if(logs.length)part.add(d);
  }
  d=A.add(d,1);
 }
 const min=Math.round(rows.reduce((n,w)=>n+(w.duration_sec||0),0)/60);
 const records=[];
 for(const [key,ex] of Object.entries(EX)){
  if(ex.type==='cardio')continue;
  const weighted=ex.type==='dumbbell';
  const best=logs=>Math.max(0,...logs.flatMap(h=>h.exercises?.find(r=>r.key===key)?.sets.filter(t=>t.done).map(t=>weighted?t.weight:t.reps)||[]));
  const previous=best(S.workouts.filter(h=>h.date<month+'-01')),now=best(rows);
  if(previous&&now>previous)records.push(`<p>${ex.name} · ${now} ${weighted?'кг':ex.seconds?'с':'повт.'}</p>`);
 }
 const change=(title,data,key,unit)=>{
  const sorted=data.filter(r=>r.date.startsWith(month)).sort((a,b)=>a.date.localeCompare(b.date));
  if(sorted.length<2)return '';
  const delta=+(sorted.at(-1)[key]-sorted[0][key]).toFixed(1);
  return `<div class="log-compare"><span>${title}</span><b>${delta>0?'+':''}${delta} ${unit}</b></div>`;
 };
 const weeks=new Map();
 for(const r of S.weights){
  const w=A.add(r.date,-((new Date(r.date).getUTCDay()+6)%7));
  if(!weeks.has(w))weeks.set(w,[]);
  weeks.get(w).push(r.kg);
 }
 const avgs=Array.from(weeks,([date,values])=>({date,kg:+(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1)}));
 const ratios=extra.metrics.filter(r=>r.metric==='chest').map(r=>({date:r.date,value:+(r.value/extra.waists.find(x=>x.date===r.date)?.cm).toFixed(2)})).filter(r=>Number.isFinite(r.value)).sort((a,b)=>a.date.localeCompare(b.date));
 return `<section class="v2-chart-card" id="report">
 <label class="field-group"><strong>Итоги месяца</strong><input class="field" id="report-month" type="month" value="${month}" max="${B.today.slice(0,7)}"></label>
 <div class="v2-nums"><div class="v2-stat"><b>${full.size} / ${planned.size}</b><span>По плану</span></div><div class="v2-stat"><b>${part.size}</b><span>Частично</span></div><div class="v2-stat"><b>${min}</b><span>Минут всего</span></div></div>
 <p class="helper">По плану — прошедшие даты цикла, включая сегодня. Время — все занятия месяца.</p>
 ${change('Вес',S.weights,'kg','кг')}${change('Талия',extra.waists,'cm','см')}${change('Ниже пупка',extra.lower,'cm','см')}
 ${indicators.map(([k,label])=>change(label.split(',')[0],extra.metrics.filter(r=>r.metric===k),'value',k.startsWith('max')?'раз':'см')).join('')}
 ${records.length?`<details class="fold"><summary>Новые рекорды · ${records.length}</summary>${records.join('')}</details>`:''}
 <p class="helper">Изменения — от первого до последнего замера за месяц, если есть оба.</p></section>
 <details class="fold"><summary>Средний вес по неделям</summary>${chart(avgs,'kg','#ff679a')}</details>
 ${ratios.length?`<details class="fold"><summary>Грудь / талия · ${ratios.at(-1).value}</summary>${chart(ratios,'value','#f04982')}</details>`:'<p class="helper">Для соотношения груди и талии добавь оба замера за один день.</p>'}`;
}
function gripProgress(){
 const byLoad=new Map();
 for(const h of S.workouts){
  const row=h.exercises?.find(r=>r.key==='farmerHold');
  for(const set of row?.sets||[]){
   if(!set.done||!(set.weight>0&&set.reps>0))continue;
   const kg=Number(set.weight);
   if(!byLoad.has(kg))byLoad.set(kg,new Map());
   const daily=byLoad.get(kg);
   daily.set(h.date,Math.max(daily.get(h.date)||0,set.reps));
  }
 }
 const charts=Array.from(byLoad).sort(([a],[b])=>b-a).map(([kg,daily])=>{
  const data=Array.from(daily,([date,sec])=>({date,'с':sec}));
  return `<div class="v2-chart-card"><strong>${kg} кг на руку · рекорд ${Math.max(...daily.values())} с</strong>${chart(data,'с','#ff679a')}</div>`;
 });
 return `<details class="fold"><summary>Хват · удержание гантелей</summary>
 <p class="plan-help">Лучшее время за день для каждого веса. Цель — 2 × 45 с с запасом. После двух уверенных занятий приложение предложит следующий доступный вес.</p>
 ${charts.join('')||'<p class="helper">В пятницу отметь время и вес одной гантели, чтобы начать график.</p>'}</details>`;
}
function strengthChart(key){
 if(key==='farmerHold')return '';
 const ex=EX[key],weighted=ex.type==='dumbbell',label=weighted?'кг':ex.seconds?'с':'повт.';
 const logs=[];
 for(const h of S.workouts){
  const sets=h.exercises?.find(r=>r.key===key)?.sets.filter(t=>t.done);
  if(sets?.length)logs.push({date:h.date,[label]:Math.max(...sets.map(t=>weighted?t.weight:t.reps))});
 }
 if(!logs.length)return '';
 return `<div class="v2-chart-card"><strong>Лучший подход · ${Math.max(...logs.map(r=>r[label]))} ${label}</strong>${chart(logs,label,'#ff679a')}</div>`;
}
function compare(source=extra.photos){
 const photos=source.slice().sort((a,b)=>b.date.localeCompare(a.date));
 if(photos.length<2)return '<p class="helper">Для сравнения нужны два снимка выбранного ракурса.</p>';
 const b=photos.find(v=>v.angle!=='target')||photos[0];
 const a=photos.find(v=>v!==b&&v.angle===b.angle)||photos.find(v=>v!==b);
 function pick(name,chosen){return `<label class="field-group">${name}<select class="field" data-compare>${photos.map(p=>`<option value="${e(p.id)}" ${p===chosen?'selected':''}>${angles[p.angle]||'Фото'} · ${e(p.date)}</option>`).join('')}</select></label>`}
 return `<div class="v2-form-grid">${pick('Слева',a)}${pick('Справа',b)}</div>
 <div class="comparison"><img alt="Справа"><img alt="Слева"></div>
 <label class="field-group">Граница сравнения<input id="split" type="range" min="0" max="100" value="50"></label>
 <label class="field-group">Масштаб<input id="zoom" type="range" min="1" max="2.5" step=".1" value="1"></label>`;
}
function refreshComparison(){
 const frame=$('.comparison');if(!frame)return;
 const ids=Array.from(document.querySelectorAll('[data-compare]'),s=>s.value);
 frame.querySelectorAll('img').forEach((img,i)=>{
  const id=ids[1-i],src=photoCache.get(id)||extra.photos.find(p=>p.id===id)?.image;
  if(src)img.src=src;else img.removeAttribute('src');
 });
}
document.addEventListener('change',ev=>{
 const t=ev.target;
 if(t.id==='photo-filter'){
  $('#comparison-area').innerHTML=compare(extra.photos.filter(p=>!t.value||p.angle===t.value));
  refreshComparison();
 }
 if(t.hasAttribute('data-compare'))refreshComparison();
 if(t.id==='report-month'&&A.validDate(t.value+'-01')&&t.value<=B.today.slice(0,7)){
  $('#report').outerHTML=summary(t.value).split('</section>')[0]+'</section>';
 }
});
document.addEventListener('input',ev=>{
 const t=ev.target;
 if(t.id==='split')$('.comparison').style.setProperty('--divide',t.value+'%');
 if(t.id==='zoom')$('.comparison').style.setProperty('--zoom',t.value);
});

function progressHTML(){const waists=[...extra.waists].sort((a,b)=>b.date.localeCompare(a.date));const lastW=[...S.weights].sort((a,b)=>b.date.localeCompare(a.date))[0];const lastWaist=waists[0];const completed=new Set(S.workouts.filter(w=>B.strengthCount(w)||!w.exercises?.length).map(w=>w.date)).size;const weights=S.weights;return `${B.modalHead('Мой прогресс')}<div class="v2-eyebrow">ТЕЛО · СИЛА · РЕГУЛЯРНОСТЬ</div><div class="v2-nums"><div class="v2-stat"><b>${lastW?lastW.kg+' кг':'—'}</b><span>Вес</span></div><div class="v2-stat"><b>${lastWaist?lastWaist.cm+' см':'—'}</b><span>Талия</span></div><div class="v2-stat"><b>${completed}</b><span>Дней с силовой</span></div></div><div class="lower-trend">${lowerTrend()}</div>
 <form id="v2-progress-form"><div class="v2-form-grid"><div class="field-group"><label class="label">Дата</label><input type="date" name="date" value="${B.today}" max="${B.today}" required class="field"></div><div class="field-group"><label class="label">Вес, кг</label><input type="number" step="0.1" min="30" max="300" name="kg" value="" placeholder="кг" class="field"></div></div><div class="v2-form-grid">
 <label class="field-group"><span class="label">На уровне пупка, см</span><input type="number" step="0.1" min="40" max="200" name="cm" inputmode="decimal" placeholder="Талия" class="field"></label>
 <label class="field-group"><span class="label">На 3 см ниже, см</span><input type="number" step="0.1" min="40" max="200" name="lowerCm" inputmode="decimal" placeholder="Низ живота" class="field"></label></div>
 <details class="fold"><summary>Предплечья · левая и правая рука</summary>
 <div class="v2-form-grid">${metricFields(true)}</div>
 <p class="plan-help">Измеряй самое широкое место расслабленного предплечья до тренировки. Для фото выбери сторону в разделе «Фото формы» и повторяй освещение и положение руки.</p></details>
 <details class="fold"><summary>Подтягивания, отжимания и замеры</summary>
 <div class="v2-form-grid">${metricFields()}</div>
 <p class="plan-help">Измеряй одну и ту же руку до тренировки. Максимум обычных отжиманий записывай отдельно от рабочих подходов с паузой. Повторять тест каждую неделю не нужно.</p></details>
 <details class="fold"><summary>Как измерять раз в неделю</summary><p>Утром до завтрака, после туалета. Встань ровно, расслабь живот, измерь на спокойном выдохе. Держи ленту горизонтально, без натяжения кожи. 3 см ниже пупка — личная точка сравнения, а не медицинский норматив.</p><p>Можно заполнить только одно поле. Повторный ввод за ту же дату исправит этот замер. Оценивай изменения за несколько недель, а не за один день.</p></details>
 <button class="primary full" type="submit">Сохранить замер</button></form>
 ${pullGoal()}${gripProgress()}${summary()}${metricHistory()}
 <div class="v2-chart-card"><strong>Низ живота · 3 см ниже пупка</strong>${chart(extra.lower,'cm','#ff679a')}</div>
 <div class="v2-chart-card"><strong>Масса тела</strong>${chart(weights,'kg','#f04982')}</div><div class="v2-chart-card"><strong>Талия · уровень пупка</strong>${chart(extra.waists,'cm','#d98cb1')}</div><div class="v2-chart-card"><strong>Силовой журнал</strong>${strengthHistory()}</div><div class="section-row"><h2>Фото формы</h2><span class="small-muted">Раз в 2 недели</span></div><label class="field-group">Сравнение фото<select id="photo-filter" class="field"><option value="">Все ракурсы</option>${arms.map(k=>`<option value="${k}">${angles[k]}</option>`).join('')}</select></label><div id="comparison-area">${compare()}</div><div class="v2-photo-grid" id="v2-photos">${extra.photos.length?extra.photos.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(p=>`<div class="v2-photo"><img data-v2-photo="${e(p.id)}" alt="Фотография прогресса ${e(p.date)}"><small>${angles[p.angle]||"Фото"} · ${dName(p.date)}</small><button type="button" class="v2-photo-delete" data-v2-delete-photo="${e(p.id)}" aria-label="Удалить фотографию">×</button></div>`).join(''):'<p class="v2-text-note">Фото пока нет. Делай снимки в одинаковом освещении, если это комфортно.</p>'}</div><div class="field-group"><label class="label" for="angle">Ракурс нового снимка</label><select class="field" id="angle">${Object.entries(angles).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select><label class="label" for="v2-photo-file">Добавить фото</label><input type="file" accept="image/*" id="v2-photo-file" class="field"></div><p class="v2-text-note">${S.demo?'В демо фото хранятся в этом браузере.':'Фото доступны только владельцу.'}</p>`;}
function showProgress(){B.openModal(progressHTML());hydratePhotos().then(refreshComparison)}
async function saveMeasure(form){
 const fd=new FormData(form),date=String(fd.get('date')),payload={date};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>B.today)return B.toast('Проверь дату');
 const additions=[];
 for(const [key,label,min,max] of indicators){
  const raw=String(fd.get(key)??'').trim().replace(',','.');
  if(!raw)continue;
  if(!Number.isFinite(+raw)||+raw<min||+raw>max||(['maxPull','maxPush'].includes(key)&&!Number.isInteger(+raw)))return B.toast('Проверь поле: '+label);
  payload[key]=+raw;
  additions.push({date,metric:key,value:+raw});
 }
 const fields=[['kg',S.weights,'kg',30,300],['cm',extra.waists,'cm',40,200],['lowerCm',extra.lower,'cm',40,200]];
 for(const [key,,,min,max] of fields){
  const raw=String(fd.get(key)??'').trim().replace(',','.');
  if(!raw)continue;
  if(!Number.isFinite(+raw)||+raw<min||+raw>max)return B.toast(key==='kg'?'Вес: 30–300 кг':'Окружность: 40–200 см');
  payload[key]=+raw;
 }
 if(Object.keys(payload).length===1)return B.toast('Укажи хотя бы один замер');
 try{
  if(!S.demo)await B.api('measurements',{method:'POST',body:JSON.stringify(payload)});
  extra.metrics=extra.metrics.filter(r=>r.date!==date||!additions.some(a=>a.metric===r.metric)).concat(additions);
  for(const [key,rows,column] of fields){
   if(!(key in payload))continue;
   const index=rows.findIndex(x=>x.date===date);
   if(index>=0)rows.splice(index,1);
   rows.push({date,[column]:payload[key]});
  }
  B.demoSave();localWrite();B.toast('Замер сохранён ✓');renderMini();showProgress();
 }catch(err){B.toast(err.message)}
}
async function imageResize(file){if(file.size>12*1024*1024)throw Error('Фото должно быть не больше 12 МБ');return new Promise((resolve,reject)=>{const im=new Image(),u=URL.createObjectURL(file);im.onload=()=>{const cv=document.createElement('canvas'),k=Math.min(1,680/Math.max(im.width,im.height));cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);URL.revokeObjectURL(u);resolve(cv.toDataURL('image/jpeg',.63));};im.onerror=()=>{URL.revokeObjectURL(u);reject(Error('Не удалось открыть фото'))};im.src=u;})}
async function savePhoto(file){if(!file||!file.type.startsWith('image/'))return;if(extra.photos.length>=64)return B.toast('Лимит 64 снимков. Сохрани копию и освободи место.');try{const image=await imageResize(file);if(image.length>400000)throw Error('Фото слишком большое после сжатия');const rec={id:crypto.randomUUID(),date:B.today,angle:$("#angle")?.value||"front"};if(S.demo){rec.image=image;extra.photos.push(rec);if(!localWrite()){extra.photos.pop();return;}}else{await B.api('progress-photos',{method:'POST',body:JSON.stringify({...rec,image})});extra.photos.push(rec);}photoCache.set(rec.id,image);showProgress();B.toast('Фото сохранено ✓');}catch(err){B.toast(err.message)}}
async function deleteProgressPhoto(id){if(!confirm('Удалить эту фотографию из дневника?'))return;try{if(!S.demo)await B.api('progress-photos/'+encodeURIComponent(id),{method:'DELETE'});extra.photos=extra.photos.filter(x=>x.id!==id);photoCache.delete(id);localWrite();showProgress();B.toast('Фото удалено');}catch(err){B.toast(err.message)}}
async function hydratePhotos(){for(const p of extra.photos){const el=$(`[data-v2-photo="${p.id}"]`);if(!el)continue;if(p.image){el.src=p.image;continue;}if(photoCache.has(p.id)){el.src=photoCache.get(p.id);continue;}if(!S.demo){try{const result=await B.api('progress-photos/'+encodeURIComponent(p.id));photoCache.set(p.id,result.image);const current=$(`[data-v2-photo="${p.id}"]`);if(current)current.src=result.image;}catch{}}}}
function coachHint(key,sets,targetReps){const eX=window.FORMA_EXERCISES[key];if(eX?.type==='cardio')return '<div class="v2-indicator">Ходьба в разговорном темпе. Указанные минуты включают спокойное начало и заминку.</div>';
 const sessions=S.workouts.filter(w=>w.exercises?.some(a=>a.key===key&&a.sets?.some(x=>x.done))).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,2);
 let tip='Выбери нагрузку, при которой остаётся 2–3 чистых повтора в запасе. Вначале важны уверенное движение и восстановление.';
 let lastLine='';
 if(key==='pull'||key==='bandPull'){
  const last=sessions[0]?.exercises.find(r=>r.key===key)?.sets.filter(t=>t.done).map(t=>t.reps).join(' + ');
  return `<div class="v2-indicator">${last?'Прошлый раз: '+e(last)+'. ':''}${key==='bandPull'?'Помощь не идёт в рекорд. Когда все подходы по 6 даются с запасом, попробуй меньшую помощь.':'Начни с одиночных повторов. После двух уверенных занятий с запасом добавь один повтор в один подход. Укажи фактическое число в каждой строке.'}</div>`;
 }
 if(sessions.length){
  const records=sessions.map(w=>w.exercises.find(x=>x.key===key)),range=targetReps||eX.reps;
  const upper=Number(range.match(/\d+[–-](\d+)/)?.[1]||range.match(/\d+/)?.[0]||15),low=Number(range.match(/\d+/)?.[0]||8);
  const recent=records[0].sets.filter(x=>x.done);
  lastLine=recent.map(v=>eX.type==='dumbbell'?v.weight+' кг × '+v.reps:v.reps+' повт.').join(' · ');
  // A full week can prescribe different set counts for the same movement.
  const fullAtTop=(rec,index)=>{
   const plan=window.FORMA_PLANS[sessions[index].day_id];
   const expected=key==='pushPause'?eX.sets:plan?.exercises.includes(key)?(plan.prescriptions?.[key]?.sets??eX.sets):sets.length;
   return rec.sets.length>=expected&&rec.sets.every(x=>x.done&&x.reps>=upper);
  };
  const allWeights=records.flatMap(rec=>rec.sets.filter(x=>x.done).map(x=>x.weight));
  const sameLoad=eX.type==='body'||new Set(allWeights).size===1;
  if(S.session?.mode==='easy')tip='В лёгком режиме не увеличивай вес. Оставь запас и сосредоточься на технике.';
  else if(fullAtTop(records[0],0)){
   tip=records.length===2&&records[0]!==records[1]&&sessions[0].date!==sessions[1].date&&fullAtTop(records[1],1)&&sameLoad
    ?(eX.type==='dumbbell'&&allWeights.every(v=>v>=15)?'Достигнут предел гантелей. Оставь 15 кг, добавь короткую паузу или замедли опускание без потери техники.':eX.type==='body'?'Два занятия у верхней границы. Если вариант упражнения был одинаковым и оставалось 2–3 повтора в запасе, можно добавить паузу или немного усложнить вариант.':'Два занятия выполнены у верхней границы с одинаковым весом. Если техника чистая и остаётся 2–3 повтора в запасе, добавь минимальный шаг веса и вернись к нижней границе повторов. Вес сам не повышается.')
    :'В прошлый раз достиг верхней границы. Закрепи её во всех подходах с тем же весом и вариантом упражнения; пока не спеши добавлять нагрузку.';
  }else if(recent.some(x=>x.reps<low))tip='Часть подходов была ниже диапазона. Отдохни подольше или снизь вес. Не добирай повторы ценой техники.';
  else tip='Продолжай с тем же весом и добавляй чистые повторы внутри диапазона, сохраняя 2–3 в запасе. Сокращённая тренировка тоже считается работой.';
 }
 return `<div class="v2-feature coach-hint"><div class="v2-eyebrow">ПОДСКАЗКА</div>${lastLine?`<p><b>В прошлый раз:</b> ${e(lastLine)}</p>`:''}<p>${e(tip)}</p><p class="v2-muted">Ориентируйся на технику и самочувствие.</p></div>`;
}
window.FORMA_V2={coachHint};
async function initialize(){if(S.demo){localRead();}else{try{const res=await B.api('v2/bootstrap');extra={metrics:res.metrics||[],lower:res.lower||[],waists:res.waists||[],photos:res.photos||[]};}catch(err){B.toast('Прогресс временно недоступен: '+err.message)}}renderMini();}
if(window.FORMA_APP_READY){initialize();}else{window.addEventListener('forma:ready',initialize,{once:true});}
document.addEventListener('click',async ev=>{
 const t=ev.target.closest('[data-v2-progress],[data-v2-delete-photo]');if(!t)return;
 if(t.hasAttribute('data-v2-delete-photo'))return deleteProgressPhoto(t.dataset.v2DeletePhoto);
 if(t.hasAttribute('data-v2-progress'))return showProgress();
});
document.addEventListener('submit',async ev=>{if(ev.target.id==='v2-progress-form'){ev.preventDefault();await saveMeasure(ev.target);}});
document.addEventListener('change',async ev=>{if(ev.target.id==='v2-photo-file'){const file=ev.target.files?.[0];ev.target.value='';await savePhoto(file);}});
})();
