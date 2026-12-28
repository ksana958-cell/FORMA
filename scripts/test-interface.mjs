import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
const root=new URL('../',import.meta.url).pathname;
const files=['exercises.js','videos.js','exercise-visuals.js','intervals.js','athletic.js','app.js','v2.js'];
const memory=new Map();
const snapshots={};
class FixedDate extends Date {
  constructor(...args){super(...(args.length?args:['2026-10-18T10:59:08+03:00']));}
  static now(){return new Date('2026-10-18T10:59:08+03:00').getTime();}
}
class Element {
  constructor(id='',dataset={}){this.id=id;this.dataset=dataset;this.innerHTML='';this.textContent='';this.value='';this.attrs={};const classes=new Set();this.classList={toggle:(x,on)=>on?classes.add(x):classes.delete(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)};}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];}
  hasAttribute(k){return k.startsWith('data-')?this.dataKey(k.slice(5)) in this.dataset:k in this.attrs;}
  dataKey(k){return k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());}
  closest(selectors){for(const s of selectors.split(',')){const t=s.trim();if(t==='#'+this.id)return this;const m=t.match(/^\[data-([a-z0-9-]+)\]$/);if(m&&this.dataKey(m[1]) in this.dataset)return this;}return null;}
  addEventListener(){}
}
function load(){
  const handlers={};const winHandlers={};const nodes=new Map();
  const html=fs.readFileSync(root+'/public/index.html','utf8');
  for(const [,id] of html.matchAll(/id="([^"]+)"/g))nodes.set('#'+id,new Element(id));
  const tabs=[new Element('',{tab:'workouts'}),new Element('',{program:''}),new Element('',{openCalendar:''}),new Element('',{v2Progress:''})];
  const screens=[nodes.get('#workouts-screen')];
  nodes.set('.overlay',new Element());nodes.set('#rest-placeholder',new Element('rest-placeholder'));
  const document={querySelector:s=>nodes.get(s)||null,querySelectorAll:s=>s==='.tab'?tabs:s==='.screen'?screens:[],addEventListener:(type,fn)=>{(handlers[type]??=[]).push(fn)},hidden:false};
  const context={document,Date:FixedDate,Intl,URL,Event,console,crypto:webcrypto,navigator:{},FormData:class {constructor(form){this.values=form.values||{}}get(key){return this.values[key]??null}},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},scrollTo(){},confirm:()=>true,fetch:()=>{throw Error('Unexpected remote request in demo')},addEventListener:(type,fn)=>{(winHandlers[type]??=[]).push(fn)},dispatchEvent:e=>{for(const fn of winHandlers[e.type]||[])fn(e)}};
  context.window=context;context.globalThis=context;
  vm.createContext(context);
  for(const file of files)vm.runInContext(fs.readFileSync(root+'/public/'+file,'utf8'),context,{filename:file});
  const click=async (dataset,id='',checked=false)=>{const target=new Element(id,dataset);target.checked=checked;for(const fn of handlers.click||[])await fn({target});};
  const submit=async (id,values)=>{for(const fn of handlers.submit||[])await fn({target:{id,values},preventDefault(){}});};const input=async(dataset,value)=>{const target=new Element('',dataset);target.value=String(value);for(const fn of handlers.input||[])await fn({target});};return {context,nodes,tabs,click,submit,input};
}
const legacy={id:'legacy-wed',date:'2026-10-14',day_id:'wed',exercises:[{key:'curl',sets:[{reps:10,weight:6,done:true}]}]};
memory.set('forma-demo-v1',JSON.stringify({user:{calorie_goal:2700},meals:[{id:'legacy-meal'}],workouts:[legacy]}));
memory.set('forma-demo-v2',JSON.stringify({favorites:[{id:'legacy-favorite'}]}));
const {context:c,nodes,tabs,click,submit,input}=load();
const B=c.FORMA_BRIDGE,plans=c.FORMA_PLANS,EX=c.FORMA_EXERCISES;
assert(c.FORMA_APP_READY);assert.equal(tabs.length,4);
assert.deepEqual(Object.keys(plans),['mon','tue','thu','fri']);
assert.deepEqual(Array.from(Object.values(plans),p=>p.weekday),[1,2,4,5]);
assert(nodes.get('#hero-card').innerHTML.includes('ЗАВТРА'));
const week=nodes.get('#week-card').innerHTML.split('</button>');
assert.deepEqual(week.filter(x=>x.includes(' scheduled')).map(x=>x.match(/data-open-calendar="([^"]+)"/)[1]),['2026-10-12','2026-10-13','2026-10-15','2026-10-16']);
assert.equal((nodes.get('#plan-list').innerHTML.match(/data-start=/g)||[]).length,4);
assert(!('calorie_goal' in B.state.user));assert(!('meals' in B.state));
snapshots.home=nodes.get('#hero-card').innerHTML+nodes.get('#week-card').innerHTML+nodes.get('#plan-list').innerHTML;
await click({},'settings-btn');assert(nodes.get('#overlay-root').innerHTML.includes('вторникам, четвергам'));assert(!nodes.get('#overlay-root').innerHTML.includes('Калории'));
await submit('settings-form',{reminder_enabled:'on',reminder_time:'18:30'});assert.equal(B.state.user.reminder_time,'18:30');
assert.equal(JSON.parse(memory.get('forma-demo-v1')).meals[0].id,'legacy-meal');
await click({openCalendar:'2026-10-14'});
const calendar=nodes.get('#overlay-root').innerHTML;
for(const [,date,classes] of calendar.matchAll(/data-calendar-day="([^"]+)" class="([^"]+)"/g))assert.equal(classes.includes('scheduled'),[1,2,4,5].includes(new Date(date+'T12:00:00Z').getUTCDay()),date);
assert(calendar.includes('Записей: 1'));
await click({openCalendar:'2026-10-13'});await click({manualComplete:''});assert.equal(B.state.workouts.length,2);assert.equal(B.state.workouts[0].day_id,'tue');
snapshots.calendar=nodes.get('#overlay-root').innerHTML;
B.state.calendarDate='2027-01-31';await click({calShift:'1'});assert.equal(B.state.calendarDate,'2027-02-01');
await click({programGuide:''});assert(nodes.get('#overlay-root').innerHTML.includes('Пн / Вт / Чт / Пт'));snapshots.guide=nodes.get('#overlay-root').innerHTML;
await click({program:''});await click({week:'12'});assert(nodes.get('#overlay-root').innerHTML.includes('Разгрузка'));
assert(!B.state.session);
B.state.user.prefs.start='2026-09-07';
B.state.user.prefs.band=true;
for(const [id,plan] of Object.entries(plans)){
 await click({start:id});await click({sessionMode:'easy'});
 assert.equal(B.state.session.day_id,id);assert.equal(B.state.session.mode,'easy');assert.equal(B.state.session.warmup_done,false);
 assert(nodes.get('#overlay-root').innerHTML.includes('Разминка · 5–7 минут'));
 const easySets=B.state.session.exercises.slice(0,-1).map(row=>row.sets.length);
 assert(easySets.every(count=>[1,2].includes(count)));
 assert(easySets.some(count=>count===1)&&easySets.some(count=>count===2));
 assert.equal(B.state.session.exercises.at(-1).sets[0].reps,8);
 await click({sessionMode:'standard'});
 if(plan.split==='upper'){
  assert.equal(B.state.session.exercises[0].key,'pull');
  assert.equal(B.state.session.exercises[0].sets.length,3);
  assert.equal(B.state.session.exercises.find(r=>r.key==='oneRow').sets.length,id==='mon'?3:2);
  await click({bar:'bandPull'});assert.equal(B.state.session.exercises[0].key,'bandPull');
  await click({bar:'off'});
  const press=()=>B.state.session.exercises.find(r=>r.key.startsWith('push'));
  assert.equal(press().key,'pushPause');assert.equal(press().sets.length,2);
  await click({pushStyle:'plain'});assert.equal(press().key,'pushUp');
  await click({pushStyle:'pause'});assert.equal(press().target_reps,'10–20');
 }
 assert.equal(B.state.session.exercises.at(-1).sets[0].reps,plan.cardio);
 for(const row of B.state.session.exercises)assert.equal(row.sets.length,plan.prescriptions?.[row.key]?.sets??EX[row.key].sets);
 snapshots['briefing-'+id]=nodes.get('#overlay-root').innerHTML;
 await click({warmupDone:''});assert(B.state.session.warmup_done);
 assert(nodes.get('#overlay-root').innerHTML.includes('Помощник по технике'));
 if(id==='mon'){
  assert.equal(B.state.session.exercises[0].sets[0].weight,'');
  await click({markSet:'0'});assert.equal(B.state.session.exercises[0].sets[0].done,false);
  await input({setValue:'0',key:'weight'},6);await click({markSet:'0'});assert(B.state.session.exercises[0].sets[0].done);
  await click({close:''});B.renderWorkouts();assert(nodes.get('#resume-session').innerHTML.includes('Продолжить'));
  await click({start:'tue'});assert(nodes.get('#overlay-root').innerHTML.includes('Есть незавершённая'));
  await click({resumeSession:''});assert.equal(B.state.session.day_id,'mon');assert(B.state.session.exercises[0].sets[0].done);
 }
 if(id==='thu')assert.equal(B.state.session.exercises.find(r=>r.key==='floorPress').sets[0].weight,6,'last recorded press load is reused');
 const rows=B.state.session.exercises;
 for(let i=0;i<rows.length;i++){
  const row=rows[i];
  if(row.key==='oneRow')assert(nodes.get('#overlay-root').innerHTML.includes('после обеих сторон'));
  snapshots['exercise-'+row.key]=nodes.get('#overlay-root').innerHTML;
  for(let j=0;j<row.sets.length;j++){
   if(EX[row.key].type==='dumbbell'&&row.sets[j].weight==='')await input({setValue:String(j),key:'weight'},6);
   if(!row.sets[j].done)await click({markSet:String(j)});
   assert(row.sets[j].done);
  }
  await click({nextEx:''});
 }
 assert.equal(B.state.session,null);assert(nodes.get('#overlay-root').innerHTML.includes('Тренировка выполнена!'));assert(!memory.has('forma-active-session'));
}
assert.equal(B.state.workouts.length,6);assert.equal(JSON.parse(memory.get('forma-demo-v1')).workouts.length,6);
await click({v2Progress:''});assert(nodes.get('#overlay-root').innerHTML.includes('Мой прогресс'));
const reloaded=load();assert.equal(reloaded.context.FORMA_BRIDGE.state.workouts.length,6);
assert(reloaded.nodes.get('#hero-card').innerHTML.includes('СЕГОДНЯ · ВЫПОЛНЕНО'));
// A pre-update Wednesday session remains resumable with its original rows.
memory.set('forma-active-session',JSON.stringify({id:'cached-wed',date:'2026-10-14',day_id:'wed',started_at:FixedDate.now()-1000,exercises:[{key:'curl',sets:[{reps:10,weight:6,done:true}]},{key:'rdl',sets:[{reps:10,weight:8,done:false}]}]}));
await click({resumeSession:''});assert.equal(B.state.session.day_id,'wed');assert.equal(B.state.sessionIndex,1);assert(nodes.get('#overlay-root').innerHTML.includes('ПРЕЖНЯЯ ПРОГРАММА'));
await click({markSet:'0'});await click({nextEx:''});assert.equal(B.state.workouts[0].id,'cached-wed');assert.equal(B.state.session,null);
// Complete volume at the same load is necessary for a progression suggestion.
const saved=B.state.workouts;
const rec=(date,done=true,weight=6)=>({date,exercises:[{key:'curl',sets:Array.from({length:3},(_,i)=>({reps:12,weight,done:done||i<2}))}]});
B.state.workouts=[rec('2026-10-15'),rec('2026-10-12')];
assert(c.FORMA_V2.coachHint('curl',[{},{},{}],'8–12').includes('добавь минимальный шаг'));
B.state.workouts=[rec('2026-10-15',false),rec('2026-10-12',false)];
assert(!c.FORMA_V2.coachHint('curl',[{},{},{}],'8–12').includes('добавь минимальный шаг'));
B.state.workouts=[rec('2026-10-15',true,7),rec('2026-10-12',true,6)];
assert(!c.FORMA_V2.coachHint('curl',[{},{},{}],'8–12').includes('добавь минимальный шаг'));
// A full Monday (three rows) and Thursday (two rows) meet different targets.
const rowDay=(date,day_id,count)=>({date,day_id,exercises:[{key:'oneRow',sets:Array.from({length:count},()=>({done:true,weight:8,reps:12}))}]});
B.state.workouts=[rowDay('2026-10-15','thu',2),rowDay('2026-10-12','mon',3)];
assert(c.FORMA_V2.coachHint('oneRow',Array(3),'8–12').includes('добавь минимальный шаг'));
B.state.workouts[1].exercises[0].sets.pop();
assert(!c.FORMA_V2.coachHint('oneRow',Array(3),'8–12').includes('добавь минимальный шаг'));
// Four distinct strength days unlock the standard default, while easy remains available.
B.state.workouts=['2026-10-05','2026-10-06','2026-10-08','2026-10-09'].map(date=>rec(date));
await click({start:'mon'});assert.equal(B.state.session.mode,'standard');
await click({sessionMode:'easy'});assert.equal(B.state.session.exercises.at(-1).sets[0].reps,8);
B.state.workouts=saved;
// A fresh demo should not show a made-up measurement or start a future plan by viewing it.
memory.clear();
const fresh=load(), bridge=fresh.context.FORMA_BRIDGE, state=bridge.state;
const sheet=()=>fresh.nodes.get('#overlay-root').innerHTML;
assert(!fresh.nodes.get('#progress-compact').innerHTML.includes('83,1'));
await fresh.click({},'settings-btn');
for(const time of ['00:00','06:30','23:45'])assert(sheet().includes(time));
await fresh.click({start:'mon'});assert(!memory.has('forma-active-session'));
await fresh.click({bar:'off'});await fresh.click({cardio:'rope'});await fresh.click({warmupDone:''});
assert.equal(state.session.warmup_done,false);
await fresh.click({ready:''},'',true);
assert.equal(state.session.exercises.at(-1).key,'rope');
assert.equal(state.session.exercises.at(-1).sets[0].reps,8);
await fresh.click({ropeLevel:'steady'});assert(!state.session.ready);
await fresh.click({ready:''},'',true);assert.equal(state.session.exercises.at(-1).sets[0].reps,10);
snapshots.ropePlan=sheet();
await fresh.click({warmupDone:''});
await fresh.input({setValue:'0',key:'weight'},6);
await fresh.click({markSet:'0'});
assert.equal(state.session.exercises[0].sets[1].weight,6);
for(let i=1;i<state.session.exercises.length;i++)await fresh.click({nextEx:''});
assert(sheet().includes('Запустить таймер'));snapshots.rope=sheet();
const timer=fresh.context.FORMA_ROPE;
assert.equal(timer.position('start',119999).jump,undefined);
assert.equal(timer.position('start',120000).jump,true);
assert.equal(timer.position('start',135000).jump,undefined);
assert.equal(timer.position('start',480000).ended,true);
assert.equal(timer.position('steady',599999).left,1);
assert.equal(timer.position('steady',600000).ended,true);
const baseTime=FixedDate.now;
let clock=baseTime();FixedDate.now=()=>clock;
await fresh.click({ropeToggle:''});clock+=121000;fresh.context.dispatchEvent(new Event('pagehide'));
assert.equal(state.session.exercises.at(-1).elapsedMs,121000);
await fresh.click({close:''});await fresh.click({resumeSession:''});
assert(sheet().includes('Продолжить')&&sheet().includes('0:19'));
clock+=60000;await fresh.click({ropeToggle:''});clock+=5000;await fresh.click({ropeToggle:''});
assert.equal(state.session.exercises.at(-1).elapsedMs,126000);
await timer.setAudio(state.session.exercises.at(-1),true);
assert(fresh.nodes.get('#toast-root').innerHTML.includes('Звук недоступен'));
await fresh.click({ropeReset:''});assert.equal(state.session.exercises.at(-1).elapsedMs,0);
FixedDate.now=baseTime;
await fresh.click({markSet:'0'});await fresh.click({nextEx:''});
assert(sheet().includes('<b>1</b><span>Силовых подходов')&&sheet().includes('10 мин'));
assert(fresh.nodes.get('#hero-card').innerHTML.includes('Посмотреть результат'));
assert(!fresh.nodes.get('#hero-card').innerHTML.includes('data-start='));
await fresh.click({openCalendar:''});
assert(sheet().includes('20/40')&&sheet().includes('Часть плана')&&sheet().includes('6 кг × 8'));
snapshots.partial=sheet();
await fresh.click({v2Progress:''});assert(sheet().includes('Силовой журнал'));assert(!sheet().includes('83,1'));
for(const id of ['mon','tue','thu','fri']){
 await fresh.click({start:id});const upper=['mon','thu'].includes(id);
 assert.equal(sheet().includes('data-cardio="rope"'),upper);
 await fresh.click({sessionMode:'short'});
 assert.equal(state.session.exercises.length,4);assert(state.session.exercises.every(r=>r.sets.length===2));
 assert(!sheet().includes('data-cardio="rope"'));
 await fresh.click({close:''});
}
await fresh.click({start:'thu'});await fresh.click({cardio:'rope'});await fresh.click({ready:''},'',true);
await fresh.click({warmupDone:''});
for(let i=1;i<state.session.exercises.length;i++)await fresh.click({nextEx:''});
await fresh.click({changeWalk:''});assert.equal(state.session.exercises.at(-1).key,'treadmill');
await fresh.click({prevEx:''});await fresh.input({setValue:'0',key:'weight'},5);
await fresh.click({markSet:'0'});await fresh.click({finishEarly:''});
assert.equal(state.session,null);assert.equal(state.workouts.length,2);
state.workouts=[rec('2026-10-15',true,15),rec('2026-10-12',true,15)];
assert(fresh.context.FORMA_V2.coachHint('curl',[{},{},{}],'8–12').includes('предел гантелей'));
console.log('PASS short sessions, readiness, both interval schedules, pause/resume, substitution, partial results and load ceiling.');
if(process.env.FORMA_TEST_SNAPSHOT)fs.writeFileSync(process.env.FORMA_TEST_SNAPSHOT,JSON.stringify(snapshots));
console.log('PASS interface: four days, calendar, warmup, easy/standard volume, weight entry and reuse, all four completed sessions, resume, legacy Wednesday, persistence and progression. No browser/layout verification.');

await fresh.submit('v2-progress-form',{date:'2026-10-18',lowerCm:'91.6',cm:'88'});
await fresh.submit('v2-progress-form',{date:'2026-09-20',lowerCm:'93'});
await fresh.submit('v2-progress-form',{date:'2026-10-18',lowerCm:'91,5'});
const check=load();
await check.click({v2Progress:''});
assert(check.nodes.get('#overlay-root').innerHTML.includes('-1,5 см за 28 дн.'));
assert(check.nodes.get('#progress-compact').innerHTML.includes('91,5 см'));
const measures=JSON.parse(memory.get('forma-demo-v2'));
assert.equal(measures.waists[0].cm,88);assert.equal(measures.lower.length,2);
assert(plans.fri.shortKeys.includes('reverseCrunch')&&plans.tue.shortKeys.includes('deadBug'));
console.log('PASS independent abdomen records, backfill, correction and comparison after reload.');

await fresh.submit('v2-progress-form',{date:'2026-10-18',chest:'98',arm:'33.5',maxPush:'28',height:'179'});
await fresh.submit('v2-progress-form',{date:'2026-10-18',arm:'34'});
const baseline=load();
await baseline.click({v2Progress:''});
const page=baseline.nodes.get('#overlay-root').innerHTML;
assert(page.includes('Бицепс в напряжении, см · 34')&&page.includes('Грудь, см · 98')&&page.includes('Максимум обычных отжиманий · 28'));
assert.equal(JSON.parse(memory.get('forma-demo-v2')).metrics.length,4);

await fresh.submit('v2-progress-form',{date:'2026-10-18',maxPull:'4'});
const goal=load();await goal.click({v2Progress:''});assert(goal.nodes.get('#overlay-root').innerHTML.includes('Рекорд: 4'));
await goal.click({start:'mon'});await goal.click({bar:'pull'});await goal.click({sessionMode:'short'});
const block=goal.context.FORMA_BRIDGE.state.session;
assert.equal(block.exercises.length,4);assert.equal(block.exercises[0].key,'pull');
await goal.click({warmupDone:''});await goal.click({markSet:'0'});assert(block.exercises[0].sets[0].done);
assert(goal.nodes.get('#rest-placeholder').innerHTML.includes('2:00'));

memory.clear();
const cycle=load(),session=()=>cycle.context.FORMA_BRIDGE.state.session;
await cycle.click({openCalendar:'2026-10-19'});
await cycle.submit('move-form',{target:'2026-10-21'});
assert(!cycle.context.FORMA_BRIDGE.state.user.prefs.moves['2026-10-19']);
await cycle.submit('move-form',{target:'2026-10-18'});
await cycle.click({dayEvent:'rehearsal'});
await cycle.click({start:'mon'});
assert.equal(session().mode,'yuta');
assert(session().exercises.every(r=>r.sets.length===1&&EX[r.key].type!=='cardio'));
await cycle.click({pain:''},'',true);await cycle.click({warmupDone:''});
assert(!session().warmup_done);
await cycle.click({pain:''},'',false);await cycle.click({event:''});
await cycle.click({warmupDone:''});await cycle.click({markSet:'0'});await cycle.click({effort:'ok'});
assert.equal(session().exercises[0].effort,'ok');
await cycle.click({finishEarly:''});
const restart=load();
assert.equal(restart.context.FORMA_BRIDGE.state.workouts[0].mode,'standard');
assert.equal(restart.context.FORMA_BRIDGE.state.user.prefs.events['2026-10-18'],'rehearsal');
console.log('PASS 3.0: move, rehearsal, pain, effort, draft and progress persistence.');

memory.clear();
const armsApp=load(),armsState=armsApp.context.FORMA_BRIDGE.state;
const wristRows=()=>armsState.session.exercises.filter(r=>r.key.startsWith('wrist'));
await armsApp.click({start:'mon'});
assert.deepEqual(Array.from(wristRows(),r=>r.sets.length),[1,1]);
await armsApp.click({grip:''},'',true);
assert.equal(wristRows().length,0);
assert(armsState.session.exercises.some(r=>r.key==='floorPress'));
await armsApp.click({grip:''},'',false);
assert.equal(wristRows().length,2);
await armsApp.submit('v2-progress-form',{date:'2026-10-18',forearmLeft:'26',forearmRight:'27.5'});
armsState.workouts=[{date:'2026-10-17',exercises:[{key:'farmerHold',sets:[
 {weight:8,reps:45,done:true},{weight:12,reps:31,done:true},{weight:12,reps:55,done:false}
]}]}];
await armsApp.click({v2Progress:''});
const armPage=armsApp.nodes.get('#overlay-root').innerHTML;
for(const text of ['8 кг на руку · рекорд 45 с','12 кг на руку · рекорд 31 с','Левое предплечье, см · 26','Правое предплечье, см · 27,5','photo-filter'])assert(armPage.includes(text),text);
console.log('PASS 3.1: wrist volume, recovery, bilateral measurements and grip records by weight.');

memory.clear();
const jumpApp=load(),jumpState=jumpApp.context.FORMA_BRIDGE.state;
const R=jumpApp.context.FORMA_ROPE,view=()=>jumpApp.nodes.get('#overlay-root').innerHTML;
for(const [day,minutes] of Object.entries({mon:[8,8,10,10,13,13,15,15,16,16,16,8],thu:[8,8,12,12,15,15,18,18,20,20,20,10]})){
 minutes.forEach((v,i)=>assert.equal(R.position(R.plan(day,i+1),0).total,v*60));
}
assert.equal(R.position('test',120000).left,60);
assert.equal(R.position('test',180000).jump,undefined);
jumpState.user.prefs.start='2026-09-21';
await jumpApp.click({start:'mon'});
await jumpApp.click({cardio:'rope'});
const lastJump=()=>jumpState.session.exercises.at(-1);
assert.equal(lastJump().level,'mon10');
await jumpApp.click({leg:'ankle'},'',true);
assert.equal(lastJump().key,'treadmill');assert(!view().includes('data-cardio="rope"'));
await jumpApp.click({leg:'ankle'},'',false);
await jumpApp.click({cardio:'rope'});await jumpApp.click({ropeLevel:'test'});
await jumpApp.click({ready:''},'',true);await jumpApp.click({warmupDone:''});
for(let i=1;i<jumpState.session.exercises.length;i++)await jumpApp.click({nextEx:''});
assert.equal(lastJump().level,'test');
clock=baseTime();FixedDate.now=()=>clock;
await jumpApp.click({ropeToggle:''});clock+=145000;await jumpApp.click({ropeToggle:''});
assert.equal(lastJump().elapsedMs,120000);
await jumpApp.click({ropeToggle:''});clock+=61000;await jumpApp.click({ropeToggle:''});
await jumpApp.click({markSet:'0'});assert(!lastJump().sets[0].done);
await jumpApp.input({jumps:''},157);await jumpApp.click({markSet:'0'});
assert(lastJump().sets[0].done);await jumpApp.click({nextEx:''});FixedDate.now=baseTime;
const jumpReload=load();await jumpReload.click({program:''});
assert(jumpReload.nodes.get('#overlay-root').innerHTML.includes('Рекорд за минуту: 157'));
await jumpReload.click({v2Progress:''});assert(!jumpReload.nodes.get('#overlay-root').innerHTML.includes('Рекорд за минуту'));
console.log('PASS 3.2: 24 weekly blocks, fatigue, continuous minute, manual result, reload, no new progress card.');
