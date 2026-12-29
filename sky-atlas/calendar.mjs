import {chartHeading,chartLegend,chartPlot,eventDetail,line,noonLabel,phaseSymbol,solarPlot,subtitleLines,txt} from './geometry.mjs';
import {local,seasonalDates} from './astronomy.mjs';
import {defaultTypography,printStroke,displayTypeface,bodyTypeface} from './typography.mjs';

// The Letter page and the printable card share a 654 × 804 drawing area.
export function calendarArtwork(report,typography=defaultTypography) {
  const {birth,input,year,standard,monthName}=report;
  const month=monthName.slice(0,3);
  const plot=chartPlot(report,{print:true,typography});
  const solar=solarPlot(report,seasonalDates(year,standard));
  const legend=chartLegend(birth.day,month,(input.eventType??'Birth')==='Birth',true);
  const date=local(birth.ms,input.zone).format('DD MMM  ·  HH:mm z').toUpperCase();
  const horizon=b=>b.alt>=0?'above':'below';
  const detail=eventDetail(input);
  const artwork=chartHeading(report,typography)+
    line(24,107,399,107)+Object.values(plot).join('')+
    '<g data-layer="solar-key" text-anchor="middle">'+
    txt(524,37,'SOLAR ANALEMMA',16)+txt(524,61,noonLabel(report),13)+
    txt(524,311,'Horizontal · Equation of time',13)+
    txt(524,331,'Vertical · Solar declination',13)+
    txt(524,351,'Cross · '+month+' '+birth.day+' noon sample',13)+
    txt(524,371,'Dots · Equinoxes / solstices',13)+'</g>'+solar+
    line(424,395,624,395)+'<g transform="translate(438 427)">'+legend+'</g>'+
    line(24,690,630,690)+
    '<g data-layer="event">'+
    txt(24,718,detail,16,'data-event-detail="true" font-family="'+displayTypeface(typography).family+'"')+
    txt(24,727,date,15,'xml:space="preserve"')+
    txt(24,744,'Sun '+horizon(birth.sun)+' horizon  /  Moon '+horizon(birth.moon)+' horizon',15,'xml:space="preserve"')+'</g>'+
    '<g data-layer="illumination">'+phaseSymbol(410,726,17,birth.lit,birth.angle)+
    txt(441,718,birth.name,16)+txt(441,744,birth.lit.toFixed(1)+'% illuminated',15)+'</g>';

  return '<g data-calendar="true" transform="translate(44 50)">'+artwork+'</g>';
}

export function fitCalendar(svg,report,typography=defaultTypography) {
  const {input}=report;
  const display=displayTypeface(typography), body=bodyTypeface(typography);
  const heading=svg.querySelector('[data-layer="heading"]');
  const title=heading.querySelector('[data-title]');
  const subtitles=[...heading.querySelectorAll('[data-subtitle]')];
  const coordinates=heading.querySelector('text:nth-child(2)');
  const ctx=document.createElement('canvas').getContext('2d');
  const stroke=printStroke(.65,typography);
  function fit(node,face,size,width,height,tracking=.45) {
    ctx.font='400 '+size+'px '+face.family;
    ctx.letterSpacing=tracking+'px';
    const metrics=ctx.measureText(node.textContent);
    const span=Math.max(metrics.width,metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight);
    const inkHeight=metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent;
    const scale=Math.min(1,(width-stroke)/span,(height-stroke)/inkHeight);
    node.setAttribute('font-size',size*scale);
    return scale;
  }
  const place=(node,x,y)=>{
    node.setAttribute('x',x);
    node.setAttribute('y',y);
  };
  const titleX={left:24,center:211.5,right:399}[typography.titleAlign]??24;
  if(!input.title && !display.script)title.textContent=report.monthName.toUpperCase()+' / '+report.year;
  const titleTracking=display.script||title.hasAttribute('data-custom-title')?0:2;
  const longSubtitle=subtitles.length>2;
  const titleSize=input.title?37*typography.titleSize/100:Number(title.getAttribute('font-size'));
  place(title,titleX,longSubtitle?30:subtitles.length===2?46:55);
  fit(title,display,titleSize,375,longSubtitle?23:subtitles.length===2?35:45,titleTracking);
  // Keep a long name readable when the space above the coordinates is free.
  if(!subtitles.length && input.title && Number(title.getAttribute('font-size'))<18){
    const lines=subtitleLines(input.title,Math.ceil(input.title.length*.6),2);
    if(lines.length===2){
      const second=title.cloneNode();
      title.after(second);
      const pair=[title,second];
      pair.forEach((node,i)=>{
        node.textContent=lines[i];
        place(node,titleX,32+i*26);
        fit(node,display,titleSize,375,22,titleTracking);
      });
      const size=Math.min(...pair.map(node=>Number(node.getAttribute('font-size'))));
      for(const node of pair)node.setAttribute('font-size',size);
    }
  }
  place(coordinates,24,longSubtitle?98:88);
  fit(coordinates,body,15,subtitles.length&&!longSubtitle?191:375,17);
  if(longSubtitle){
    const lines=subtitleLines(input.subtitle,45,3);
    subtitles.forEach((node,i)=>{
      if(i>=lines.length){
        node.remove();
        return;
      }
      node.textContent=lines[i];
      node.setAttribute('text-anchor',title.getAttribute('text-anchor'));
      place(node,titleX,47+i*15);
      fit(node,display,14*typography.subtitleSize/100,375,13,display.script?0:.2);
    });
  }else{
    subtitles.forEach((node,i)=>{
      place(node,399,88-(subtitles.length-1-i)*21);
      fit(node,display,Number(node.getAttribute('font-size')),174,18,display.script?0:.2);
    });
  }
  heading.querySelector('line').remove();
  for(const node of svg.querySelectorAll('[data-layer="labels"] text')){
    const time=node.hasAttribute('data-time');
    const width=time?54:node.hasAttribute('data-local-time')?270:node.getAttribute('text-anchor')==='end'?21:60;
    fit(node,body,15,width,15);
  }
  for(const node of svg.querySelectorAll('[data-layer="solar-key"] text,[data-layer="illumination"] text')){
    fit(node,body,Number(node.getAttribute('font-size')),node.closest('[data-layer="solar-key"]')?216:189,18);
  }

  const event=svg.querySelector('[data-event-detail]');
  const date=event.nextElementSibling;
  fit(event,display,16,356,18,0);
  const eventWidth=ctx.measureText(event.textContent).width*Number(event.getAttribute('font-size'))/16;
  const dateScale=fit(date,body,16,356,18);
  const dateWidth=ctx.measureText(date.textContent).width*dateScale;
  if(eventWidth+dateWidth+28<=356){
    place(date,24+eventWidth+28,718);
    event.insertAdjacentHTML('afterend',txt(24+eventWidth+10,718,'/',16));
  }else{
    place(event,24,709);
    fit(event,display,16,356,16,0);
    fit(date,body,15,356,16);
  }
  fit(svg.querySelector('[data-layer="event"] text:last-child'),body,15,356,16);
  for(const node of svg.querySelectorAll('[data-layer="legend"] g text'))fit(node,body,14,147,17);
  svg.querySelector('[data-layer="legend"] > text').setAttribute('font-size',17);
}
