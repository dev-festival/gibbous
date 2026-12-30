import {seasonalDates} from './astronomy.mjs';
import {chartHours, chartRows, coordinates, phasePath, styles, subtitleLines, traceGeometry} from './geometry.mjs';
import {drawGeography, printCanvas} from './print-map.mjs';
import {displayTypeface, printBodyTypeface, printStroke, typefaces} from './typography.mjs';

export function isMagnet(layout) {
  return ['analemma','location','atlas'].includes(layout);
}

function stroke(ctx, x1, y1, x2, y2, width=.55) {
  ctx.beginPath();
  ctx.moveTo(x1,y1);
  ctx.lineTo(x2,y2);
  ctx.lineWidth=width;
  ctx.stroke();
}

function dot(ctx,x,y,r) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fill();
}

function cross(ctx,x,y) {
  stroke(ctx,x-2.3,y,x+2.3,y,.9);
  stroke(ctx,x,y-2.3,x,y+2.3,.9);
}

function mask(ctx,x,y,width,height,radius=1.6) {
  ctx.save();
  ctx.fillStyle='white';
  ctx.beginPath();
  ctx.roundRect(x,y,width,height,radius);
  ctx.fill();
  ctx.restore();
}

function label(ctx, text, x, y, width, size, face, weight=400) {
  ctx.save();
  ctx.lineWidth*=weight===700 ? .08 : face===typefaces.serif ? .32 : .17;
  const tracking=face.script?0:.42;
  ctx.letterSpacing=tracking+'px';
  ctx.font=weight+' '+size+'px '+face.family;
  const measured=ctx.measureText(text).width;
  if(measured>width){
    const ratio=width/measured;
    ctx.letterSpacing=(tracking*ratio)+'px';
    ctx.font=weight+' '+(size*ratio)+'px '+face.family;
  }
  ctx.strokeText(text,x,y);
  ctx.fillText(text,x,y);
  const actualWidth=ctx.measureText(text).width;
  ctx.restore();
  return actualWidth;
}

function heading(art,relief,report,title,subtitle,typography,box) {
  const display=displayTypeface(typography);
  const {left,top,width}=box;
  const align=typography.titleAlign;
  const x=left+{left:0,center:width/2,right:width}[align];
  const lines=subtitleLines(report.input.subtitle || subtitle,Math.floor(width*.52),5);
  const spacing=lines.length>2?3.1:4.1;
  relief.save();
  relief.textAlign=align;
  const titleWidth=label(relief,report.input.title || title,x,top+2.6,width,
    Math.min(5.5,5*typography.titleSize/100),display,700);
  const widths=lines.map((part,i)=>label(relief,part,x,top+7.4+i*spacing,width,
    Math.min(spacing,3.95*typography.subtitleSize/100),display));
  relief.restore();
  const w=Math.max(titleWidth,...widths);
  const start=x-{left:0,center:w/2,right:w}[align];
  mask(art,start-1.7,top-1,w+3.4,11+(lines.length-1)*spacing);
}

function analemma(art,relief,report,typography) {
  const display=displayTypeface(typography), body=printBodyTypeface(typography);
  const subtitle=subtitleLines(report.input.subtitle || report.input.place.split(',')[0],20,6);
  const dateY=71.2-subtitle.length*4.1;
  const x=p=>20.6+p.eot*1.31;
  const y=p=>2.8+(23.5-p.dec)*(dateY-7.8)/47;
  const sample=report.annual.find(p=>p.date===report.input.date);
  art.beginPath();
  for(const p of report.annual)art.lineTo(x(p),y(p));
  art.closePath();
  art.lineWidth=.8;
  art.stroke();

  for(const date of seasonalDates(report.year,report.standard)){
    const season=report.annual.find(p=>p.date===date);
    dot(art,x(season),y(season),1.45);
  }

  const title=report.input.title || 'Analemma';
  const alignment=typography.titleAlign;
  const size=Math.min(4.6,3.8*typography.titleSize/100);
  // Follow the upper loop and keep the lettering clear of the date leader.
  relief.save();
  relief.translate(alignment==='right'?39.5:4.5,15);
  relief.rotate(alignment==='right'?Math.PI/2:-Math.PI/2);
  label(relief,title,0,0,25,size,display,700);
  relief.restore();

  const cx=x(sample),cy=y(sample);
  const date=report.monthName.slice(0,3)+' '+report.birth.day+', '+report.year;
  const dateWidth=label(relief,date,22,dateY,37,4.5,body,700);
  const end=Math.max(22-dateWidth/2,Math.min(22+dateWidth/2,cx));
  art.save();
  art.setLineDash([.2,1.45]);
  stroke(art,cx,cy+2.6,cx,dateY-3.1,.75);
  art.restore();
  if(cx!==end)stroke(art,cx,dateY-3.1,end,dateY-3.1,.55);
  cross(relief,cx,cy);
  subtitle.forEach((line,i)=>label(relief,line,22,dateY+4.9+i*4.1,37,
    Math.min(4.1,3.95*typography.subtitleSize/100),display));
}

function location(art,relief,report,view,typography) {
  // A regional crop keeps the coastline visible when street tiles are unavailable.
  if(view.features===null && view.width<96){
    view={...view,x:view.pin.x-48,y:view.pin.y-28,width:96,height:56,spacing:20};
  }
  const scale=view.features===null?76/view.width:Math.min(176/view.width,180/view.height);
  const cy=23.5;
  art.save();
  art.translate(38-(view.pin.x-view.x)*scale,cy-(view.pin.y-view.y)*scale);
  drawGeography(art,view,scale);
  art.restore();

  heading(art,relief,report,'Event location',report.monthName+' '+report.birth.day+', '+report.year,
    typography,{left:4,top:4,width:68});
  mask(art,36.8,cy,2.4,9);
  art.save();
  art.fillStyle='white';
  dot(art,38,cy,4.7);
  art.restore();
  relief.beginPath();
  relief.arc(38,cy,3.7,0,Math.PI*2);
  relief.lineWidth=.85;
  relief.stroke();
  dot(relief,38,cy,1.25);
  stroke(relief,38,cy+3.5,38,32.6,.7);
  const body=printBodyTypeface(typography);
  const placeWidth=label(relief,report.input.place,38,35.8,69,4.3,body,700);
  const coordWidth=label(relief,coordinates(report.input),38,40.6,68,3.95,body);
  const width=Math.max(placeWidth,coordWidth)+3;
  mask(art,38-width/2,32,width,11.5);
}

function phaseMark(ctx,x,y,r,phase) {
  dot(ctx,x,y,r);
  if(!phase.lit)return;
  ctx.save();
  ctx.fillStyle='white';
  // The artwork is light on the printed card. Cut out the dark
  // crescent using the same terminator as the Artist Reference symbol.
  ctx.fill(new Path2D(phasePath(x,y,r-.42,100-phase.lit,(phase.angle+180)%360)));
  ctx.restore();
}

function atlas(art,relief,report,typography,width,height) {
  const {birth,days}=report;
  const face=printBodyTypeface(typography);
  const {rows,newMoons}=chartRows(report,true);
  const first=Math.max(1,Math.min(days.length-8,birth.day-4));
  const last=first+8;
  const x=hour=>hour*width/24;
  const cx=Math.max(2.8,Math.min(width-2.8,x(birth.hour)));
  const top=cx<20?Math.max(7.5,23-(birth.day-first)*4):7.5;
  const y=day=>top+(day-first)*(height-10.5-top)/8;
  const cy=y(birth.day);
  for(const hour of chartHours){
    const px=x(hour);
    stroke(art,px,0,px,height,.6);
  }
  for(const {day,major} of rows){
    if(day<first||day>last)continue;
    const py=y(day);
    stroke(art,width-1.8,py,width,py,.52);
    if(major)stroke(art,0,py,width,py,.52);
  }

  art.save();
  for(const key of Object.keys(styles)){
    const {path,dots}=traceGeometry(days,key,x,y);
    const twilight=key==='dawn'||key==='dusk';
    art.setLineDash(key==='moonset'?[1.5,.9]:twilight?[2.35,1.18]:[]);
    art.lineWidth=key==='moonrise' ? .88 : twilight ? .76 : .5;
    art.stroke(new Path2D(path));
    for(const [px,py] of dots)dot(art,px,py,.55);
  }
  art.restore();

  const moon=newMoons.find(p=>p.day>=first && p.day<=last);
  const headingTop=cy<21?27:7;
  const nearHeading=moon && Math.abs(y(moon.day)-headingTop-5)<9;
  const left=(nearHeading?x(moon.hour):cx)>40?21:32;
  heading(art,relief,report,'Sky atlas',birth.name,typography,{left,top:headingTop,width:32});

  // Use the same phase geometry as the small symbols, with a clear center
  // for a percentage that reads at every phase of the lunar cycle.
  const mx=10,my=13;
  mask(art,mx-8.4,my-8.4,16.8,16.8,8.4);
  phaseMark(art,mx,my,7.5,birth);
  const percent=Math.round(birth.lit)+'%';
  mask(art,mx-5.6,my-2.65,11.2,5.3,1.4);
  label(art,percent,mx,my,9.7,3.6,face,700);

  for(const hour of chartHours){
    const px=Math.max(3.3,Math.min(width-3.3,x(hour)));
    mask(art,px-3.1,.4,6.2,5.1);
    label(art,String(hour).padStart(2,'0'),px,3,5.2,3.4,face,700);
  }
  for(const {day,labeled,phase,pair} of rows){
    if(day<first||day>last)continue;
    const py=y(day);
    // Keep the date and phase clear of late-night markers and their leader.
    const nearCross=cx>60 && py>=cy-2.5;
    const nearMoon=moon && day===moon.day && x(moon.hour)>60;
    const onLeft=nearCross||nearMoon;
    const px=onLeft?(py<23?22:3.6):width-3.6;
    if(labeled){
      mask(art,px-3.2,py-2,6.4,4);
      label(art,String(day).padStart(2,'0'),px,py,4.8,3.35,face,700);
    }
    if(!phase)continue;
    const icon=px+(onLeft?5.4:-5.4);
    mask(art,icon-2.1,py-2.1,4.2,4.2,2.1);
    phaseMark(art,icon,py,pair?1.15:1.55,phase);
    if(pair)phaseMark(art,icon+(onLeft?2.5:-2.5),py,1.05,birth);
  }

  const date=report.monthName.slice(0,3)+' '+birth.day+', '+report.year;
  const end=Math.min(56,Math.max(20,cx));
  const dateY=height-6;
  const maskTop=dateY-3.5;
  mask(art,width/2-22,maskTop,44,7,2);
  label(relief,date+'   /   '+birth.time,width/2,dateY,40,3.8,face,700);
  art.strokeStyle='white';
  const elbow=Math.max(cy,maskTop-1.5);
  stroke(art,cx,cy,cx,elbow,2);
  stroke(art,cx,elbow,end,maskTop,2);
  stroke(relief,cx,cy,cx,elbow,.65);
  stroke(relief,cx,elbow,end,maskTop,.65);
  cross(relief,cx,cy);
  if(moon){
    const px=x(moon.hour),py=y(moon.day);
    dot(relief,px,py,1.35);
    const timeX=px+(px>50?-7.5:7.5);
    mask(art,timeX-5.4,py-2.1,10.8,4.2);
    label(art,moon.time,timeX,py,9.6,3,face,700);
  }
}

export function magnetArtwork(report,layout,view,typography,resolution) {
  const vertical=layout==='analemma';
  const width=vertical?44:76, height=vertical?76:layout==='atlas'?50:44;
  const art=printCanvas(width,height,resolution);
  const relief=printCanvas(width,height,resolution);
  const flat=art.getContext('2d'), raised=relief.getContext('2d');
  for(const ctx of [flat,raised]){
    ctx.fillStyle=ctx.strokeStyle='black';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.lineJoin=ctx.lineCap='round';
    ctx.lineWidth=printStroke(1,typography);
  }
  if(vertical)analemma(flat,raised,report,typography);
  else if(layout==='location')location(flat,raised,report,view,typography);
  else atlas(flat,raised,report,typography,width,height);
  return {art,relief};
}
