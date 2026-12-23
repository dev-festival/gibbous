const pad = n => String(n).padStart(2,'0');
const clock = n => pad(Math.floor(n/60))+':'+pad(n%60);
const months = Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('en',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2000,i,1))));
const scales = [
  {key:'month',label:'Month',min:1,max:12,pitch:56,minor:14,major:1,page:3,format:n=>months[n-1],mark:n=>months[n-1].slice(0,3).toUpperCase()},
  {key:'day',label:'Day',min:1,max:31,pitch:26,minor:26,major:1,page:7,format:pad,mark:pad},
  {key:'year',label:'Year',min:1900,max:2100,pitch:20,minor:20,major:2,page:10,format:String,mark:String},
  {key:'time',label:'Local time',min:0,max:1439,pitch:4,minor:4,major:15,medium:5,page:30,format:clock,mark:clock}
];

export function createAtlasTuners(container,onTune){
  let timer, committed='', dragging=false, preferredDay=1;
  const dials=scales.map(config=>{
    const {key,label,min,pitch,minor,major,medium,page,format,mark}=config;
    let max=config.max;
    const dial=document.createElement('div');
    dial.className='atlas-dial';
    dial.innerHTML='<div class="tuner-caption"><span>'+label+'</span><output></output></div><div class="tuner-scale"><div class="tuner-scroll" role="slider" tabindex="0" aria-label="'+label+'" aria-orientation="horizontal"><div class="tuner-track" aria-hidden="true"></div></div><i class="tuner-needle" aria-hidden="true"></i></div>';
    container.append(dial);
    const scroll=dial.querySelector('.tuner-scroll'), track=dial.querySelector('.tuner-track'), output=dial.querySelector('output');
    scroll.setAttribute('aria-valuemin',min);
    track.style.setProperty('--minor-pitch',minor+'px');
    function drawScale(){
      scroll.setAttribute('aria-valuemax',max);
      track.style.width=(max-min)*pitch+'px';
      track.replaceChildren();
      for(let n=min;n<=max;n+=medium||major){
        const tick=document.createElement('span');
        tick.style.left=(n-min)*pitch+'px';
        tick.className='tuner-tick';
        if((n-min)%major===0){
          tick.classList.add('major');
          tick.textContent=mark(n);
        }
        track.append(tick);
      }
    }
    drawScale();
    let value=min, drag;
    const clamp=n=>Math.max(min,Math.min(max,n));
    function paint(n){
      value=clamp(n);
      output.value=format(value);
      scroll.setAttribute('aria-valuenow',value);
      scroll.setAttribute('aria-valuetext',format(value));
    }
    function set(n){
      paint(n);
      scroll.scrollLeft=(value-min)*pitch;
    }
    function read(){
      const next=clamp(Math.round(scroll.scrollLeft/pitch)+min);
      if(next!==value){paint(next);changed(key);schedule();}
    }
    scroll.addEventListener('scroll',read);
    scroll.addEventListener('wheel',event=>{
      if(event.ctrlKey)return;
      event.preventDefault();
      const delta=event.deltaX || event.deltaY*(event.deltaMode===1?pitch:Math.max(pitch/100,.2));
      scroll.scrollLeft+=delta;
      read();
    },{passive:false});
    scroll.addEventListener('keydown',event=>{
      const steps={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-page,PageUp:page,Home:min-value,End:max-value};
      if(!(event.key in steps))return;
      event.preventDefault();
      set(value+steps[event.key]);
      changed(key);
      schedule();
    });
    scroll.addEventListener('pointerdown',event=>{
      if(event.pointerType!=='mouse'||event.button!==0)return;
      drag={x:event.clientX,left:scroll.scrollLeft,moved:false};
      dragging=true;
      clearTimeout(timer);
      scroll.setPointerCapture(event.pointerId);
      scroll.classList.add('dragging');
      scroll.focus({preventScroll:true});
    });
    scroll.addEventListener('pointermove',event=>{
      if(!drag)return;
      const dx=event.clientX-drag.x;
      if(Math.abs(dx)>3)drag.moved=true;
      if(drag.moved){scroll.scrollLeft=drag.left-dx;read();}
    });
    function release(event){
      if(!drag)return;
      if(!drag.moved && event.type==='pointerup'){
        const bounds=scroll.getBoundingClientRect();
        scroll.scrollLeft+=event.clientX-bounds.left-bounds.width/2;
        read();
      }
      drag=undefined;
      dragging=false;
      scroll.classList.remove('dragging');
      schedule();
    }
    scroll.addEventListener('pointerup',release);
    scroll.addEventListener('pointercancel',release);
    scroll.addEventListener('lostpointercapture',release);
    paint(min);
    return {key,set,get value(){return value;},setMaximum(next){
      if(max!==next){max=next;drawScale();}
    }};
  });
  function values(){return Object.fromEntries(dials.map(d=>[d.key,d.value]));}
  const dayDial=dials.find(dial=>dial.key==='day');
  function updateDayRange(){
    const {year,month}=values();
    dayDial.setMaximum(new Date(Date.UTC(year,month,0)).getUTCDate());
    dayDial.set(preferredDay);
  }
  function changed(key){
    if(key==='day')preferredDay=dayDial.value;
    if(key==='month'||key==='year')updateDayRange();
  }
  function schedule(){
    clearTimeout(timer);
    if(!dragging)timer=setTimeout(()=>{
      for(const dial of dials)dial.set(dial.value);
      const next=values(), signature=JSON.stringify(next);
      if(signature!==committed){committed=signature;onTune(next);}
    },240);
  }
  return {sync(input){
    clearTimeout(timer);
    const [year,month,day]=input.date.split('-').map(Number),[hour,minute]=input.time.split(':').map(Number);
    const next={year,month,time:hour*60+minute};
    preferredDay=day;
    for(const dial of dials)if(dial.key!=='day')dial.set(next[dial.key]);
    updateDayRange();
    committed=JSON.stringify(values());
  }};
}
