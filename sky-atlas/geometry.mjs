import {defaultTypography,displayTypeface,bodyTypeface} from './typography.mjs';
export const ink='#151a1e', slate='#485663', grid='#c7ced3';
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export const num=n=>Number(n.toFixed(3));
export const line=(x1,y1,x2,y2,style='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ink}" ${style}/>`;
export const txt=(x,y,s,size=10,style='')=>`<text x="${x}" y="${y}" font-size="${size}" ${style}>${esc(s)}</text>`;
export const mono='font-family="monospace"';
export const center='text-anchor="middle"';
export const bold='font-weight="bold"';
const circ=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${ink}" stroke-width="1"/>`;
const cross=(x,y,r)=>line(x-r,y,x+r,y)+line(x,y-r,x,y+r);
export function diamondPath(x,y,r) {
  return `M ${x} ${y-r} L ${x+r} ${y} L ${x} ${y+r} L ${x-r} ${y} Z`;
}
// Knock out the grid and traces inside the outline so the marker stays hollow.
function diamond(x,y,r=9) {
  return `<path d="${diamondPath(x,y,r)}" fill="white" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>`;
}
const group=(id,body)=>`<g data-layer="${id}">${body}</g>`;
const point=(x,y)=>num(x)+' '+num(y);
const pad=n=>String(n).padStart(2,'0');
export function coordinates(i) {
  return Math.abs(i.lat).toFixed(4)+'° '+(i.lat<0?'S':'N')+'   /   '+Math.abs(i.lon).toFixed(4)+'° '+(i.lon<0?'W':'E');
}
export function eventDetail(input) {
  return input.eventDetail || input.eventName || input.eventType || 'Birth';
}
export function eventDateTime({monthName,year,birth}) {
  return monthName.slice(0,3)+' '+birth.day+', '+year+'   /   '+birth.time;
}
function fitTextSize(value,size,width,face) {
  const estimatedWidth=face?.mono?[...value].length*.65:[...value].reduce((total,c)=>total+(/[ilI.,'!| ]/.test(c)?.35:/[MW@%]/.test(c)?1:.72),0);
  return Math.min(size,width/Math.max(estimatedWidth,1));
}
export function fitText(x,y,value,size,width,style='',face) {
  return txt(x,y,value,fitTextSize(value,size,width,face),style);
}
export function subtitleLines(value,limit=30,rows=4) {
  const lines=[];
  while(value.length){
    const split=value.length>limit ? value.lastIndexOf(' ',limit) : value.length;
    const minimum=Math.max(1,value.length-(rows-1-lines.length)*limit);
    const end=split>=minimum?split:Math.min(limit,value.length);
    lines.push(value.slice(0,end));
    value=value.slice(end).trimStart();
  }
  return lines;
}
export const styles={moonrise:'stroke-width="2.1"',moonset:'stroke-width="1.8" stroke-dasharray="5 3"',rise:'stroke-width="1.1"',set:'stroke-width="1.1"',dawn:'stroke-width=".9" stroke-dasharray="1 2.5"',dusk:'stroke-width=".9" stroke-dasharray="1 2.5"'};

// Interpolate clock hour as a function of day. Each cubic ends at the measured
// time; the harmonic mean of adjoining slopes prevents overshoot at a bend.
function smoothRun(samples,x,y) {
  const slopes=samples.slice(1).map((p,i)=>(p.hour-samples[i].hour)/(p.day-samples[i].day));
  function tangent(i) {
    if(i===0)return slopes[0];
    if(i===samples.length-1)return slopes[i-1];
    const left=slopes[i-1], right=slopes[i];
    return left*right>0?2*left*right/(left+right):0;
  }
  let path='';
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1], b=samples[i], third=(b.day-a.day)/3;
    path+=' C '+point(x(a.hour+third*tangent(i-1)),y(a.day+third))
      +' '+point(x(b.hour-third*tangent(i)),y(b.day-third))
      +' '+point(x(b.hour),y(b.day));
  }
  return path;
}

export function traceGeometry(days,key,x,y) {
  let path='', dots=[],run=[];
  function flush(){
    if(run.length===1)dots.push([x(run[0].hour),y(run[0].day)]);
    if(run.length)path+=smoothRun(run,x,y);
    run=[];
  }
  for(const row of days){
    const events=row.events[key];
    if(events.length!==1){
      flush();
      for(const ev of events)dots.push([x(ev.hour),y(row.day)]);
      continue;
    }
    const ev=events[0], prev=run.at(-1);
    if(prev){
      const shift=(ev.offsetMinutes-prev.offsetMinutes)/60;
      const drift=ev.hour-shift-prev.hour;
      const before=prev.hour+drift/2, after=before+shift;
      if(Math.abs(drift)>=12||Math.min(before,after)<0||Math.max(before,after)>24){
        flush();
      }else if(shift){
        // Rows denote calendar dates. Place the discrete clock change between
        // the two event rows; its signed width is the actual offset difference.
        const day=(prev.day+ev.day)/2;
        run.push({day,hour:before});
        flush();
        path+=' H '+num(x(after));
        run.push({day,hour:after});
      }
    }
    if(!run.length)path+=' M '+point(x(ev.hour),y(row.day));
    run.push(ev);
  }
  flush();
  return {path,dots};
}
function eventTrace(days,key,x,y) {
  const trace=traceGeometry(days,key,x,y);
  const path=trace.path, dots=trace.dots.map(([cx,cy])=>circ(cx,cy,0.8,ink)).join('');
  return `<path data-trace="${key}" d="${path}" stroke="${ink}" fill="none" ${styles[key]}/>`+dots;
}
export function phasePath(x,y,r,lit,angle) {
  const sign=angle<180?1:-1, boundary=1-2*lit/100, pts=[];
  for(const side of [1,0]) for(let j=0;j<=32;j++){
    const a=-Math.PI/2+Math.PI*(side?j:32-j)/32;
    pts.push(point(x+sign*r*Math.cos(a)*(side?1:boundary),y+r*Math.sin(a)));
  }
  return 'M '+pts.join(' L ')+' Z';
}
export function phaseSymbol(x,y,r,lit,angle) {
  return circ(x,y,r,ink)+`<path d="${phasePath(x,y,r,lit,angle)}" fill="white"/>`+circ(x,y,r,'none');
}
export function chartKey(isBirth) {
  return [
    ['moonrise','Moonrise'],['moonset','Moonset'],['rise','Sunrise / sunset'],['dawn','Civil dawn / dusk'],
    ['birth',isBirth?'Birth moment':'Event moment'],['new-moon','New moon'],['phase','Lunar phase']
  ];
}
export function chartLegend(birthDay,shortMonth,isBirth=true,print=false,artist=false) {
  const symbols={
    birth:artist?diamond(14,0,5):cross(14,0,5),'new-moon':circ(14,0,4.5,ink),
    phase:phaseSymbol(5,0,4,0,0)+phaseSymbol(16,0,4,50,90)+phaseSymbol(27,0,4,100,180)
  };
  const key=txt(0,0,'CHART KEY',14,bold)+chartKey(isBirth && !artist).map(([id,name],i)=>{
    const icon=symbols[id]??line(0,0,30,0,styles[id]);
    const y=print?35+i*33:32+i*38.5;
    return `<g transform="translate(0 ${y})">${icon}${txt(print?45:41,print?5:3,name,10.5)}</g>`;
  }).join('');
  if(print)return group('legend',key);
  const sample=artist?'Diamond · event noon sample':`Cross · ${shortMonth} ${birthDay} noon sample`;
  return group('legend',key+txt(0,314,'SOLAR ANALEMMA',10,bold)+['Horizontal · equation of time','Vertical · solar declination',sample].map((s,i)=>txt(0,336+i*17,s,9.5,`fill="${slate}"`)).join(''));
}
export const chartHours=[0,6,12,18,24];

// The Artist Reference and its magnet detail share the same day ticks,
// labeled rows and lunar samples, including the paired conjunction symbols.
export function chartRows(r,sparse) {
  const {days,birth,phases}=r;
  const newMoons=phases.filter(p=>p.quarter===0);
  const special=new Set([1,7,14,21,days.length,birth.day,...newMoons.map(p=>p.day)]);
  const rows=days.map(({day,noon})=>{
    const isNew=newMoons.some(p=>p.day===day);
    const sample=isNew?{lit:0,angle:0}:birth.day===day?birth:noon;
    const labeled=!sparse||special.has(day);
    const phase=labeled||[4,10,17,25,28].includes(day)?sample:null;
    return {day,major:special.has(day),labeled,phase,pair:isNew&&birth.day===day};
  });
  return {rows,newMoons};
}
export function chartPlot(r,{sparse=false,typography=defaultTypography,print=false,artist=false}={}) {
  const {days,birth}=r, last=days.length;
  const body=bodyTypeface(typography);
  const mono='font-family="'+body.family+'"';
  const left=print?82:62, top=print?160:140, height=print?506:549;
  const x=h=>left+h*275/24, y=d=>top+(d-1)*height/(last-1);
  const {rows,newMoons}=chartRows(r,sparse);
  let axes='',labels='',icons='',markers='',traces='';
  for(const h of chartHours){
    axes+=line(x(h),top-5,x(h),top+height+6,`style="stroke:${h%24?grid:slate};stroke-width:.7"`);
    labels+=txt(x(h),top-(print?12:15),pad(h),9,mono+' '+center);
  }
  for(const {day,major,labeled,phase,pair} of rows){
    const yy=y(day);
    axes+=line(left-3,yy,left+3,yy,`style="stroke:${slate};stroke-width:.6"`);
    if(major) axes+=line(left,yy,x(24),yy,`style="stroke:${grid};stroke-width:.7"`);
    if(labeled) labels+=txt(left-12,yy+3,pad(day),8.5,mono+' text-anchor="end"');
    if(phase){
      icons+=phaseSymbol(left-(print&&pair?54:44),yy,5.4,phase.lit,phase.angle);
      if(pair) icons+=phaseSymbol(left-(print?40:29),yy,4,birth.lit,birth.angle);
    }
  }
  for(const key of Object.keys(styles))traces+=eventTrace(days,key,x,y);
  const bx=x(birth.hour), by=y(birth.day);
  markers+=`<g data-marker="birth">${artist?diamond(bx,by):cross(bx,by,6)}</g>`;
  const sharedDay=newMoons.some(p=>p.day===birth.day);
  const timeX=x(24)+9, baseline=print?5:2;
  labels+=txt(timeX,by+(sharedDay?-4:baseline),birth.time,8.5,mono+' data-time="birth"');
  for(const p of newMoons){
    markers+=`<g data-marker="new-moon">${circ(x(p.hour),y(p.day),4.4,ink)}</g>`;
    labels+=txt(timeX,y(p.day)+(p.day===birth.day?(print?14:8):baseline),p.time,8.5,mono+' data-time="new-moon"');
  }
  const headingY=print?132:108;
  labels+=txt(print?42:18,headingY,'PHASE',10,center+' '+bold)+txt(print?x(12):200,headingY,'LOCAL TIME  /  '+r.abbrs,10,center+' '+bold+' data-local-time="true"');
  if(!print)labels+=txt(415,108,'ANALEMMA',10,center+' '+bold)+txt(415,713,noonLabel(r),7.8,center+' '+mono+' data-fixed-noon="true"');
  return {axes:group('axes',axes),traces:group('traces',traces),phaseSymbols:group('phase-symbols',icons),labels:group('labels',labels),markers:group('markers',markers)};
}
export function solarPlot(r,seasonDates=[],artist=false) {
  const print=seasonDates.length>0;
  const ax=p=>print?524+p.eot*2.86:413+p.eot*2.55;
  const ay=p=>print?185-p.dec*4.5:414-p.dec*11.03;
  const sample=r.annual.find(p=>p.date===r.input.date);
  const curve=`<path data-trace="analemma" d="M ${r.annual.map(p=>point(ax(p),ay(p))).join(' L ')} Z" fill="none" stroke="${ink}" stroke-width="1.45"/>`;
  const seasons=seasonDates.map((date,i)=>{
    const p=r.annual.find(p=>p.date===date);
    const left=i<2;
    const label=txt(left?478:570,ay(p)+5,['Mar','Jun','Sep','Dec'][i],13,left?'text-anchor="end"':'');
    return `<g data-season="${date}">${circ(ax(p),ay(p),4,ink)}${label}</g>`;
  }).join('');
  const x=ax(sample),y=ay(sample);
  const marker=artist?diamond(x,y):cross(x,y,print?8:4.5);
  return group('analemma',curve+seasons+`<g data-marker="fixed-noon">${marker}</g>`);
}
export function noonLabel(r) {
  const seconds=Math.round(Math.abs(r.standard)*60);
  const clock=(r.standard<0?'-':'+')+pad(Math.floor(seconds/3600))+':'+pad(Math.floor(seconds/60)%60)+(seconds%60?':'+pad(seconds%60):'');
  return r.year+' / 12:00 UTC'+clock;
}
// Local chart coordinates, independent of sheet dimensions, translation and footer.
export function chartHeading(r,typography=defaultTypography) {
  const {input}=r;
  const display=displayTypeface(typography), body=bodyTypeface(typography);
  const mono='font-family="'+body.family+'"';
  const displayStyle='font-family="'+display.family+'"';
  const subtitle=input.subtitle ? subtitleLines(input.subtitle) : [];
  const title=input.title || (display.script?r.monthName+' / '+r.year:
    [r.monthName.toUpperCase().split('').join(' '),'/',String(r.year).split('').join(' ')].join('    '));
  const baseTitleSize=input.title||r.monthName.length<=7?37:31;
  const desiredTitleSize=baseTitleSize*(typography.titleSize??100)/100;
  const titleFontSize=fitTextSize(title,Math.min(desiredTitleSize,subtitle.length>=3?40:49),450,display);
  const titleBaseline=subtitle.length>=4?25:subtitle.length===3?27:30+Math.max(0,titleFontSize-37)*.35;
  const alignment={left:[0,'start'],center:[233,'middle'],right:[466,'end']}[typography.titleAlign]??[0,'start'];
  const titleText=txt(alignment[0],titleBaseline,title,titleFontSize,
    'data-title="true" data-print-size="'+Math.min(desiredTitleSize,49)+'" '+(input.title?'data-custom-title="true" ':'')+
    displayStyle+' text-anchor="'+alignment[1]+'" xml:space="preserve"');
  // Give short dedications more presence, with room for four lines at the
  // character limit beside the coordinates and above the chart divider.
  const baseSize=subtitle.length<=2?15:subtitle.length===3?13:11;
  const maxSize=subtitle.length<=1?24:subtitle.length===2?19:subtitle.length===3?14:11;
  const subtitleSize=Math.min(maxSize,baseSize*typography.subtitleSize/100);
  const subtitleSpacing=Math.min(subtitle.length<=2?20:subtitle.length===3?14:10,
    Math.max(subtitle.length<=2?16:subtitle.length===3?14:10,subtitleSize+1));
  const heading=titleText+txt(0,63,coordinates(input),13,mono+' xml:space="preserve"')
    +subtitle.map((part,j)=>fitText(466,60+(j-(subtitle.length-1)/2)*subtitleSpacing,part,subtitleSize,224,'data-subtitle="true" text-anchor="end" '+displayStyle,display)).join('')
    +line(0,83,466,83);
  return group('heading',heading);
}
export function chartGeometry(r,{sparse=false,typography=defaultTypography,artist=false}={}) {
  const {birth,input}=r;
  const plot=chartPlot(r,{sparse,typography,artist});
  const layers={heading:chartHeading(r,typography),...plot,analemma:solarPlot(r,[],artist)};
  const legend=chartLegend(birth.day,r.monthName.slice(0,3),(input.eventType??'Birth')==='Birth',false,artist);
  return {width:466,height:721,layers,legend};
}

