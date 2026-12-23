const clamp=(value,limit)=>Math.max(-limit,Math.min(limit,value));
const format=(value,latitude,precision=4)=>Math.abs(value).toFixed(precision)+'°'+(latitude?(value<0?'S':'N'):(value<0?'W':'E'));

export function createCoordinateDial(host,latitude,onChange){
  const label=latitude?'Latitude':'Longitude',limit=latitude?90:180;
  const direction=latitude?-1:1, degreesPerPixel=.005;
  host.innerHTML='<div class="coordinate-caption"><span>'+ (latitude?'LAT':'LON') +'</span><output></output></div><div class="coordinate-scale" role="slider" tabindex="0" aria-label="'+label+'" aria-orientation="'+(latitude?'vertical':'horizontal')+'" aria-valuemin="'+(-limit)+'" aria-valuemax="'+limit+'"><div class="coordinate-ticks" aria-hidden="true"></div><i class="coordinate-needle" aria-hidden="true"></i></div>';
  const scale=host.querySelector('.coordinate-scale'),ticks=host.querySelector('.coordinate-ticks'),output=host.querySelector('output');
  let value=0,drag;
  function paint(next){
    value=clamp(next,limit);
    output.value=format(value,latitude);
    scale.setAttribute('aria-valuenow',String(value));
    scale.setAttribute('aria-valuetext',format(value,latitude));
    ticks.replaceChildren();
    const center=Math.round(value/.1)*.1;
    for(let offset=-12;offset<=12;offset++){
      const n=Math.round((center+offset*.1)*10)/10;
      if(n < -limit || n > limit)continue;
      const tick=document.createElement('span');
      const major=Math.round(n*10)%(latitude?2:5)===0;
      tick.className='coordinate-tick'+(major?' major':'');
      tick.style[latitude?'top':'left']='calc(50% + '+(direction*(n-value)/degreesPerPixel)+'px)';
      if(major)tick.textContent=format(n,latitude,1);
      ticks.append(tick);
    }
  }
  function adjust(next){
    const rounded=Math.round(next*10000)/10000;
    if(rounded===value)return;
    paint(rounded);
    onChange(value);
  }
  const axis=event=>latitude?event.clientY:event.clientX;
  scale.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    drag={start:axis(event),value,moved:false};
    scale.setPointerCapture(event.pointerId);
    scale.focus({preventScroll:true});
    scale.classList.add('dragging');
  });
  scale.addEventListener('pointermove',event=>{
    if(!drag)return;
    const next=clamp(Math.round((drag.value-direction*(axis(event)-drag.start)*degreesPerPixel)*10000)/10000,limit);
    if(next===value)return;
    drag.moved=true;
    paint(next);
    onChange(value,false);
  });
  function release(){
    if(!drag)return;
    const moved=drag.moved;
    drag=undefined;
    scale.classList.remove('dragging');
    if(moved)onChange(value);
  }
  scale.addEventListener('pointerup',release);
  scale.addEventListener('pointercancel',release);
  scale.addEventListener('lostpointercapture',release);
  scale.addEventListener('wheel',event=>{
    if(event.ctrlKey)return;
    event.preventDefault();
    const delta=latitude?event.deltaY:event.deltaX||event.deltaY;
    adjust(value+direction*Math.sign(delta)*(event.shiftKey ? .001 : .05));
  },{passive:false});
  scale.addEventListener('keydown',event=>{
    const step=event.shiftKey ? .001 : .01;
    const steps={ArrowLeft:-step,ArrowRight:step,ArrowDown:-step,ArrowUp:step,PageDown:-1,PageUp:1,Home:-limit-value,End:limit-value};
    if(!(event.key in steps))return;
    event.preventDefault();
    adjust(value+steps[event.key]);
  });
  paint(0);
  return {sync:paint,get value(){return value;}};
}
