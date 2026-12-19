// The clock only tracks elapsed time. The athlete confirms what actually happened.
(() => {
  const recipes = {
    start: {rounds:4, work:15},
    steady:{rounds:6, work:20}
  };
  function phases(level) {
    const {rounds,work}=recipes[level] || recipes.start;
    const steps=[{label:'Лёгкий шаг',sec:120}];
    for(let i=1;i<=rounds;i++){
      const count=`${i} / ${rounds}`;
      steps.push({label:'Прыжки',sec:work,count,jump:true}, {label:'Шаг на месте',sec:60-work,count});
    }
    return [...steps,{label:'Спокойный шаг',sec:120}];
  }
  function position(level,ms) {
    const sequence=phases(level), total=sequence.reduce((n,p)=>n+p.sec,0);
    const elapsed=Math.max(0,Math.floor(ms/1000));
    let offset=elapsed;
    for(const [index,phase] of sequence.entries()){
      if(offset<phase.sec)return {...phase,index,left:phase.sec-offset,total,elapsed,next:sequence[index+1]?.label};
      offset-=phase.sec;
    }
    return {label:'Финиш',index:sequence.length,left:0,total,elapsed:total,ended:true};
  }
  const time=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  // Pause when leaving the exercise or hiding the WebView, never infer skipped rounds.
  let running=null,handle=null,lastIndex;
  let audio=null, enabled=false;
  function tone(high){
    if(!enabled || !audio || audio.state!=='running')return;
    try{
      const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
      osc.frequency.value=high?880:440;
      gain.gain.setValueAtTime(0.001,t);
      gain.gain.exponentialRampToValueAtTime(0.12,t+0.02);
      gain.gain.exponentialRampToValueAtTime(0.001,t+0.32);
      osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+0.34);
    }catch{enabled=false;}
  }
  async function setAudio(row,on){
    enabled=on;
    if(!on)return;
    try{
      const Context=window.AudioContext||window.webkitAudioContext;
      audio??=new Context();await audio.resume();tone(true);
    }catch{
      enabled=false;window.FORMA_BRIDGE?.toast('Звук недоступен. Следи за сменой этапов на экране.');paint(row);
    }
  }
  function view(row){
    const ms=(row.elapsedMs||0)+(running?Math.max(0,Date.now()-running.at):0);
    const p=position(row.level,ms);
    const main=p.ended?'Интервалы закончились':p.label;
    return `<div class="rope-clock ${p.jump?'jump-phase':''}">
      <div class="phase" role="status">${main} ${p.count||''}</div>
      <strong>${time(p.left)}</strong>
      <progress value="${p.elapsed}" max="${p.total}" aria-label="Время блока"></progress>
      <p>${time(p.elapsed)} из ${time(p.total)} · ${p.ended?'Подтверди результат ниже':p.next?'Дальше: '+p.next.toLowerCase():'Последний отрезок'}</p>
      <div class="clock-actions">${p.ended?'':`<button class="primary" data-rope-toggle>${running?'Пауза':p.elapsed?'Продолжить':'Запустить таймер'}</button>`}
      ${(p.elapsed||running)?'<button class="secondary" data-rope-reset>Сбросить</button>':''}</div>
      <label class="readiness"><input type="checkbox" data-rope-audio ${enabled?'checked':''}><span>Звук: высокий — прыжки, низкий — шаг или финиш</span></label>
    </div>`;
  }
  function paint(row){
    const el=document.querySelector('#rope-control');
    if(!el)return;
    const card=el.querySelector?.('.rope-clock');
    const ms=(row.elapsedMs||0)+(running?Math.max(0,Date.now()-running.at):0);
    const p=position(row.level,ms);
    // Keep controls mounted between ticks so focus and taps are not lost.
    if(running && card?.querySelector('[data-rope-reset]') && card.querySelector('[data-rope-toggle]')?.textContent==='Пауза'){
      card.classList.toggle('jump-phase',!!p.jump);
      const phase=card.querySelector('.phase'),label=p.label+' '+(p.count||'');
      if(phase.textContent!==label)phase.textContent=label;
      card.querySelector('strong').textContent=time(p.left);
      card.querySelector('progress').value=p.elapsed;
      card.querySelector('p').textContent=time(p.elapsed)+' из '+time(p.total)+' · '+(p.next?'Дальше: '+p.next.toLowerCase():'Последний отрезок');
    }else el.innerHTML=view(row);
  }
  function pause(){
    if(!running)return;
    const {row,at,save}=running;
    row.elapsedMs=Math.min(position(row.level,0).total*1000,(row.elapsedMs||0)+Math.max(0,Date.now()-at));
    clearInterval(handle);running=null;save();paint(row);
  }
  function toggle(row,save,signal){
    if(running)return pause();
    if(position(row.level,row.elapsedMs||0).ended||row.sets[0].done)return;
    running={row,at:Date.now(),save};
    lastIndex=position(row.level,row.elapsedMs||0).index;
    paint(row);
    handle=setInterval(()=>{
      if(!running||running.row!==row)return;
      const p=position(row.level,(row.elapsedMs||0)+Date.now()-running.at);
      if(lastIndex!==p.index){signal();lastIndex=p.index;tone(p.jump);}
      if(p.ended)return pause();
      paint(row);
    },1000);
  }
  function reset(row,save){pause();row.elapsedMs=0;save();paint(row);}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',pause);
  window.FORMA_ROPE={view,pause,toggle,reset,position,setAudio};
})();
