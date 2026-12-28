/* Shared calendar rules: dates are civil days, not local timestamps. */
(()=>{
'use strict';
const days=['','mon','tue','','thu','fri',''];
const add=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
const weekday=date=>new Date(date).getUTCDay();
const week=(p,date)=>Math.floor((Date.parse(date)-Date.parse(p.start))/604800000)+1;
const phase=w=>w<=2?'Адаптация':w<=6?'База':w<=11?'Прогрессия':'Разгрузка';
const defaults=today=>({start:add(today,8-(weekday(today)||7)),moves:{},events:{},weights:[],bench:false,rings:false,band:false,bar:true,quiet:false,sound:false,haptic:true,report:false});
function slot(p,date){
 const source=Object.keys(p.moves).find(k=>p.moves[k]===date)||date;
 if(source===date&&p.moves[date])return null;
 const id=days[weekday(source)];
 return id?{id,source,week:week(p,source)}:null;
}
function moveError(p,source,target){
 if(!days[weekday(source)]||Math.abs(Date.parse(target)-Date.parse(source))>7*86400000)return 'Выбери дату в пределах недели от исходного дня.';
 if(source===target&&!p.moves[source])return 'Выбери другую дату.';
 const copy={...p,moves:{...p.moves}};
 delete copy.moves[source];
 if(source!==target&&(days[weekday(target)]||slot(copy,target)))return 'Здесь уже стоит тренировка. Выбери свободный день.';
 const upper=id=>id==='mon'||id==='thu';
 for(const d of [-1,1]){
  const other=slot(copy,add(target,d));
  if(other&&other.source!==source&&upper(other.id)===upper(days[weekday(source)]))return 'Два дня подряд на одну группу мышц. Выбери другой день.';
 }
 return '';
}
const validDate=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&add(d,0)===d;
function valid(p){
 if(!p||!validDate(p.start)||weekday(p.start)!==1||!Array.isArray(p.weights)||p.weights.length>60||
    !p.weights.every((n,i)=>Number.isFinite(n)&&n>0&&n<=15&&(!i||n>p.weights[i-1])))return false;
 if(!Object.keys(defaults(p.start)).every(k=>Object.hasOwn(p,k))||Object.keys(p).some(k=>k==='ropeBest'?!(Number.isInteger(p[k])&&p[k]>=1&&p[k]<=600):!Object.hasOwn(defaults(p.start),k)||(!['start','moves','events','weights'].includes(k)&&typeof p[k]!=='boolean')))return false;
 for(const x of [p.moves,p.events])if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length>365||!Object.keys(x).every(validDate))return false;
 return Object.values(p.events).every(v=>['show','rehearsal','rest'].includes(v))&&Object.entries(p.moves).every(([d,t])=>validDate(t)&&d!==t&&!moveError(p,d,t));
}
const events={show:'Выступление',rehearsal:'Репетиция',rest:'Отдых'};
function advise({event,sleep,energy,time,pain}){
 if(pain||event==='show'||event==='rest')return 'rest';
 if(event==='rehearsal')return 'yuta';
 if(time==='25')return 'short';
 if(sleep==='low'||energy==='low'||time==='45')return 'easy';
 return 'standard';
}
function count(sets,w,i){
 if(w===12)return Math.max(1,Math.floor(sets*.6+.2));
 if(w<=2)return sets===3?2:i%2===0?1:2;
 if(w<=4&&sets===3&&i>0)return 2;
 return sets;
}
function complete(w){return !w.exercises?.length||w.exercises.every(r=>r.sets.length&&r.sets.every(t=>t.done));}
function suggest(key,n,range,history,p,mode,w){
 const ex=globalThis.FORMA_EXERCISES[key], weighted=ex.type==='dumbbell';
 const [min,max=min]=range.match(/\d+/g).map(Number);
 const logs=history.filter(h=>h.exercises?.some(r=>r.key===key&&r.sets.some(t=>t.done)))
  .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,2);
 const rows=logs.map(h=>h.exercises.find(r=>r.key===key));
 const recent=rows[0]?.sets.filter(t=>t.done)||[];
 const last=recent.map(t=>(weighted?t.weight+' кг × ':'')+t.reps+(ex.seconds?' с':'')).join(' + ');
 const weight=weighted?(recent.at(-1)?.weight??''):0;
 const reps=Array.from({length:n},(_,i)=>Math.min(max,Math.max(min,recent[i]?.reps||min)));
 const out={last,weight,reps,tip:'Оставь 2–3 повтора в запасе. Для прибавки нужны два уверенных занятия с оценкой.'};
 if(ex.seconds)out.tip='Заверши с запасом времени, пока техника уверенная. Отметь усилие после подходов.';
 if(!recent.length)return out;
 if(rows[0].effort==='pain')return {...out,tip:'Ранее отмечена боль. Пропусти движение, если дискомфорт остался.',weight:weighted?'':0,reps:reps.map(()=>min)};
 if(mode!=='standard'||w===12||w<1||w>12||['limit','hard'].includes(rows[0].effort)||recent.some(t=>t.reps<min))
  return {...out,tip:'Без прибавки. Уменьши нагрузку по самочувствию.',reps:reps.map(()=>min)};
 if(logs.length!==2||logs[0].date===logs[1].date||!logs.every((h,i)=>
  h.program_version==='athletic-3'&&h.mode==='standard'&&!h.tiredGrip&&h.week>=1&&h.week<12&&complete(h)&&h.date>=p.start&&
  ['easy','ok'].includes(rows[i].effort)&&rows[i].sets.length===n&&
  rows[i].sets.every((s,j)=>s.weight===weight&&s.reps>=(rows[i].assigned?.[j]?.reps||min)&&s.reps>=reps[j]&&s.reps>=min)))return out;
 const j=reps.indexOf(Math.min(...reps));
 if(reps[j]<max){
  const next=[...reps];next[j]=Math.min(max,next[j]+(ex.seconds?5:1));
  out.proposal={weight,reps:next};
 }else{
  const next=weighted&&p.weights.includes(weight)&&p.weights.find(x=>x>weight);
  if(!next)return {...out,tip:weighted&&weight<15?'Верх диапазона. Укажи доступные веса в настройках или закрепи результат.':'Верх диапазона. Сохрани нагрузку и контролируй движение без рывков.'};
  out.proposal={weight:next,reps:reps.map(()=>min)};
 }
 out.tip='Дважды выполнено с запасом. Можно попробовать следующий шаг.';
 return out;
}
globalThis.FORMA3={validDate,add,week,phase,defaults,slot,moveError,valid,events,advise,count,complete,suggest};
})();
