import {createCitySearch, mergeSearchResults, placeName, searchMapTiler} from './city-search.mjs';
import lookupTimeZone from '@photostructure/tz-lookup';
import {cityMap} from './city-map.mjs';
import {calculate,referenceInput,possibleInstants,local,zones} from './astronomy.mjs';
import {pages,pageNames} from './pages.mjs';
import {coordinates} from './geometry.mjs';
import {startBanner} from './banner.mjs';
import cities from 'city-timezones/data/cityMap.json';
const el=id=>document.getElementById(id);
let report, selected=0, cityChosen=true, matchButtons=[];
const catalog=[{city:'Lawrenceville',province:'Georgia',country:'USA',lat:referenceInput.lat,lng:referenceInput.lon,timezone:referenceInput.zone},...cities.filter(c=>zones.includes(c.timezone))];
const findCities = createCitySearch(catalog, zones);
const syncBanner = startBanner();
let searchTimer, searchRequest;
const {markEvent, printView} = cityMap(el('event-map'), el('map-background'), (lat, lng) => {
  setCity({city:'', label:'Dropped pin', lat, lng}, false);
});
const tabButtons=[...el('tabs').querySelectorAll('button')];
function selectPage(n){
  selected=n;
  el('print-card').hidden=n===2;
  el('print-status').textContent='';
  [...el('sheets').children].forEach((s,i)=>s.toggleAttribute('hidden',i!==n));
  tabButtons.forEach((b,i)=>i===n?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  el('pageLabel').textContent=pageNames[n];
}
tabButtons.forEach((b,i)=>b.onclick=()=>selectPage(i));
function showReport(input,example=false){
  const next=calculate(input);
  const svgs=pages(next);
  el('sheets').innerHTML=svgs.join('');
  report=next;
  el('kind').textContent=example?'REFERENCE PREVIEW':'YOUR REPORT';
  const month=next.monthName+' '+next.year;
  el('reportTitle').textContent=input.eventName && input.eventType!=='Birth' ? input.eventName+' · '+month : month;
  selectPage(0);
  el('status').textContent='Three-page report ready for '+input.place+'.';
}
function clearResults(){
  clearTimeout(searchTimer);
  searchRequest?.abort();
  el('matches').replaceChildren();
  matchButtons=[];
}
function details(recenter = true){
  const lat = el('lat').valueAsNumber, lon = el('lon').valueAsNumber;
  const valid = el('lat').validity.valid && el('lon').validity.valid && el('zone').validity.valid;
  markEvent(lat, lon, recenter);
  syncBanner(valid ? {lat, lon, zone:el('zone').value, place:el('place').textContent} : null);
  el('coords').textContent=coordinates({lat:+el('lat').value,lon:+el('lon').value});
  el('timezone').textContent=el('zone').value;
}
function setCity(c, recenter = true){
  if(report)el('kind').textContent='PREVIOUS PREVIEW';
  el('city').value=c.city;
  const zone = c.timezone ?? lookupTimeZone(c.lat, c.lng);
  el('lat').value=c.lat;el('lon').value=c.lng;el('zone').value=zones.includes(zone) ? zone : '';
  if (!el('zone').value) el('manual').open = true;
  el('place').textContent=placeName(c);cityChosen=true;el('confirm').checked=false;
  clearResults();details(recenter);checkClock();
}
function checkClock(){
  const instants=possibleInstants(el('date').value,el('time').value,el('zone').value);
  const repeated=instants.length===2;
  el('fold').hidden=!repeated;
  el('occurrence').required=repeated;
  el('occurrence').replaceChildren(new Option('Choose occurrence',''));
  if(repeated) instants.forEach((ms,j)=>el('occurrence').add(new Option((j?'Second':'First')+' · '+local(ms,el('zone').value).format('z (Z)')+' · '+new Date(ms).toISOString().slice(11,16)+' UTC',String(j))));
  el('error').textContent=(!instants.length && el('zone').value && el('date').value && el('time').value)?'This local time was skipped or is invalid. Enter a valid time.':'';
}
el('zone').add(new Option('Choose a time zone',''));
zones.forEach(z=>el('zone').add(new Option(z,z)));
el('city').oninput=()=>{
  syncBanner(null);
  markEvent(null, null);
  cityChosen=false;el('confirm').checked=false;el('place').textContent='Select a result or drop a pin';el('coords').textContent='';el('timezone').textContent='';
  clearResults();
  const q=el('city').value.trim();
  if(!q)return;
  el('matches').textContent='Searching…';
  searchTimer=setTimeout(async()=>{
    const request=new AbortController();
    searchRequest=request;
    const [localMatches, remoteMatches]=await Promise.all([findCities(q), searchMapTiler(q, request.signal)]);
    if(request.signal.aborted)return;
    el('matches').replaceChildren();
    const matches=mergeSearchResults(localMatches, remoteMatches);
    for(const c of matches){
      const b=document.createElement('button');b.type='button';b.textContent=placeName(c);b.onclick=()=>setCity(c);matchButtons.push(b);el('matches').append(b);
    }
    if(!matches.length)el('matches').textContent='No places found. Try another search or drop a pin.';
  }, 250);
};
el('city').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();matchButtons[0]?.click();return;}if(e.key==='ArrowDown'&&matchButtons.length){e.preventDefault();matchButtons[0].focus();}};
for(const id of ['lat','lon','zone']) el(id).oninput=()=>{
  el('place').textContent='Manual coordinates';cityChosen=true;el('city').value='';el('confirm').checked=false;clearResults();details();checkClock();
};
for(const id of ['date','time']) el(id).oninput=checkClock;
const customEvent=el('customEvent');
el('eventType').onchange=()=>{
  const custom=el('eventType').value==='Custom';
  el('customEventField').hidden=!custom;
  customEvent.disabled=!custom;
  customEvent.required=custom;
};
customEvent.oninput=()=>customEvent.setCustomValidity(
  customEvent.value && !customEvent.value.trim() ? 'Enter a custom event name.' : ''
);
el('form').oninput=()=>{if(report)el('kind').textContent='PREVIOUS PREVIEW';};
el('form').onsubmit=e=>{
  e.preventDefault();
  if(!cityChosen){el('error').textContent='Choose a location result, drop a pin, or enter coordinates manually.';return;}
  const eventType=el('eventType').value;
  const eventName=eventType==='Custom'?customEvent.value.trim():eventType;
  try{
    showReport({eventType,eventName,date:el('date').value,time:el('time').value,zone:el('zone').value,lat:el('lat').valueAsNumber,lon:el('lon').valueAsNumber,place:el('place').textContent,occurrence:el('occurrence').value===''?undefined:Number(el('occurrence').value)});
    el('error').textContent='';
  }catch(e){el('error').textContent=e.message||String(e);}
};
async function downloadCard(format){
  const button=el(format), artist=selected===1, date=report.input.date;
  const svg=el('sheets').children[selected].cloneNode(true);
  button.disabled=true;
  el('print-status').textContent='Preparing card…';
  try {
    const view=format==='3mf' ? await printView(report.input) : null;
    const {cardSTL,card3MF}=await import('./card.mjs');
    const blob=view ? await card3MF(svg,artist,view) : await cardSTL(svg,artist);
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download='Gibbous-'+date+'-'+(artist?'Artist-Reference':'Calendar')+'.'+format;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    el('print-status').textContent=view && !view.features ? 'Card downloaded with the offline coastline map.' : 'Card downloaded.';
  } catch(e) {
    el('print-status').textContent='Card export failed. '+e.message;
  } finally { button.disabled=false; }
}
for(const format of ['stl','3mf']) el(format).onclick=()=>downloadCard(format);
el('download').onclick=async()=>{
  const button=el('download'), captured=report;
  button.disabled=true;
  try{
    const {jsPDF}=await import('jspdf');
    await import('svg2pdf.js');
    const doc=new jsPDF({unit:'pt',format:'letter',compress:true,putOnlyUsedFonts:true});
    const title=[captured.input.eventName,captured.monthName+' '+captured.year,'Gibbous Sky Atlas'].filter(Boolean).join(' | ');
    doc.setProperties({title,creator:'Gibbous'});
    // Render from the captured report even if the user switches tabs during export.
    const holder=document.createElement('div');holder.style.cssText='position:fixed;left:-5000px;top:0;width:742px;pointer-events:none';
    holder.innerHTML=pages(captured).join('');document.body.append(holder);
    try{
      for(const [i,svg] of [...holder.children].entries()){
        if(i)doc.addPage('letter');
        await doc.svg(svg,{x:0,y:0,width:612,height:792});
      }
    }finally{holder.remove();}
    doc.save('Gibbous-'+captured.input.date+'.pdf');
    el('status').textContent='Three-page PDF downloaded.';
  }catch(e){el('error').textContent='PDF export failed: '+(e.message||e);}
  finally{button.disabled=false;}
};
el('eventType').onchange();
setCity(catalog[0]);
showReport(referenceInput,true);

