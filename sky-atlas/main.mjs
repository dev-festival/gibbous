import {createCitySearch, mergeSearchResults, placeName, searchMapTiler} from './city-search.mjs';
import lookupTimeZone from '@photostructure/tz-lookup';
import {cityMap} from './city-map.mjs';
import {calculate,referenceInput,possibleInstants,local,zones} from './astronomy.mjs';
import {renderPages,pageNames} from './pages.mjs';
import {coordinates,eventDetail} from './geometry.mjs';
import {mapArtwork} from './print-map.mjs';
import {artistBack} from './artist-back.mjs';
import {isMagnet} from './magnets.mjs';
import {defaultTypography} from './typography.mjs';
import {loadTypography,registerPdfFonts} from './font-rendering.mjs';
import {createFilamentPicker} from './filament-picker.mjs';
import {createAtlasTuners} from './atlas-tuner.mjs';
import {createCoordinateDial} from './coordinate-dial.mjs';
import {startBanner} from './banner.mjs';
import cities from 'city-timezones/data/cityMap.json';
const el=id=>document.getElementById(id);
const tray=el('controlsTray'), trayTrigger=el('openControls');
const overlayTray=matchMedia('(max-width:1099px)');
let controlsOpen=false;
function updateTrayLayout(){
  const overlay=controlsOpen && overlayTray.matches;
  el('controlsBackdrop').hidden=!overlay;
  document.querySelector('.workspace').inert=overlay;
}
function setControls(open){
  controlsOpen=open;
  document.body.classList.toggle('controls-open',open);
  tray.inert=!open;
  tray.setAttribute('aria-hidden',String(!open));
  trayTrigger.setAttribute('aria-expanded',String(open));
  updateTrayLayout();
  (open?el('closeControls'):trayTrigger).focus({preventScroll:true});
}
trayTrigger.onclick=()=>setControls(true);
el('closeControls').onclick=()=>setControls(false);
el('controlsBackdrop').onclick=()=>setControls(false);
overlayTray.addEventListener('change',updateTrayLayout);
const trayContent=tray.querySelector('.tray-content');
for(const button of tray.querySelectorAll('[data-control-section]')){
  button.onclick=()=>{
    const section=el(button.dataset.controlSection);
    trayContent.scrollTo({top:trayContent.scrollTop+section.getBoundingClientRect().top-trayContent.getBoundingClientRect().top,
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
}
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && controlsOpen && !el('filamentDialog').open){
    event.preventDefault();
    setControls(false);
  }
});

let report, selected=0, selectedChart=0, cityChosen=true, matchButtons=[];
let generatedMap=true, mapSnapshot, mapRequest=0;
let modelCache=new Map(), modelRequest=0, printViewer, displayedReport, displayedLayout, displayedTypography;
let typography=defaultTypography;
const tuners=createAtlasTuners(el('atlasTuners'),applyTuning);
const latitudeDial=createCoordinateDial(el('latitudeDial'),true,(lat,commit)=>setCity({city:'',label:'Manual coordinates',lat,lng:longitudeDial.value},true,commit));
const longitudeDial=createCoordinateDial(el('longitudeDial'),false,(lng,commit)=>setCity({city:'',label:'Manual coordinates',lat:latitudeDial.value,lng},true,commit));
const catalog=[{city:'Lawrenceville',province:'Georgia',country:'USA',lat:referenceInput.lat,lng:referenceInput.lon,timezone:referenceInput.zone},...cities.filter(c=>zones.includes(c.timezone))];
const findCities = createCitySearch(catalog, zones);
const syncBanner = startBanner();
let searchTimer, searchRequest;
const {markEvent, printView, recenterPin} = cityMap(el('event-map'), el('map-background'), (lat, lng) => {
  setCity({city:'', label:'Dropped pin', lat, lng},false);
}, ({lat,lng})=>{
  latitudeDial.sync(lat);longitudeDial.sync(lng);
});
document.querySelector('.finder-center').onclick=recenterPin;
const tabButtons=[...el('tabs').querySelectorAll('button')];
function mapEnabled(){ return generatedMap; }
function markPending(){
  if(!report)return;
  el('kind').textContent='PREVIOUS PREVIEW';
  el('pendingReport').hidden=false;
}
function reportError(message){
  el('error').textContent=message;
  el('locationError').textContent=message;
}
function customization(){
  return Object.fromEntries(['title','subtitle','eventDetail'].map(id=>[id,el(id).value.trim()]));
}
function updatePreview(){
  const month=report.monthName+' '+report.year, input=report.input;
  renderPages(el('sheets'),report,{withMap:mapEnabled(),typography});
  el('title').placeholder=report.monthName+' / '+report.year;
  el('eventDetail').placeholder=eventDetail({...input,eventDetail:''});
  el('reportTitle').textContent=input.title || (input.eventName && input.eventType!=='Birth' ? input.eventName+' · '+month : month);
  selectPage(selected);
}
const filamentPicker=createFilamentPicker((colors,filaments)=>printViewer?.setMaterials(colors,filaments));
function palette(){return filamentPicker.palette();}
function updateTypography(){
  const next={fontFamily:el('fontFamily').value,fontWeight:el('fontWeight').valueAsNumber,titleSize:el('titleSize').valueAsNumber,titleAlign:el('titleAlign').value,subtitleSize:el('subtitleSize').valueAsNumber};
  if(Object.keys(next).every(key=>next[key]===typography[key]))return;
  typography=next;
  modelCache=new Map();
  updatePreview();
}
for(const id of ['fontWeight','titleSize','subtitleSize']){
  el(id).oninput=()=>{el(id+'Value').textContent=el(id).value+'%';};
  el(id).onchange=updateTypography;
}
el('fontFamily').onchange=updateTypography;
el('titleAlign').onchange=updateTypography;
function printLayout(){
  const value=el('modelLayout').value;
  return selected===4 && !['0','1'].includes(value)?value:selectedChart===1;
}
function modelKey(layout){
  return layout==='coupon' && selectedChart===1?'artist-coupon':layout;
}
function modelFor(layout,source){
  const cache=modelCache, settings=typography, key=modelKey(layout);
  if(cache.has(key))return cache.get(key).promise;
  const entry={ready:false};
  let viewPromise=mapSnapshot;
  if(isMagnet(layout) || layout===true || (layout==='coupon' && selectedChart===1))viewPromise=null;
  if(layout==='location')viewPromise=generatedMap?mapSnapshot:printView(source.input);
  entry.promise=Promise.all([viewPromise,import('./card.mjs')]).then(async([view,{cardModel}])=>{
    const model=await cardModel(source,layout,view,settings);
    entry.ready=true;
    return {model,view};
  });
  cache.set(key,entry);
  entry.promise.catch(()=>{if(cache.get(key)===entry)cache.delete(key);});
  return entry.promise;
}
async function refreshModel(request){
  const captured=report, layout=printLayout(), settings=typography;
  const source=isMagnet(layout)?captured:el('sheets').children[selectedChart].cloneNode(true);
  try{
    const [{model,view},{createPrintViewer}]=await Promise.all([
      modelFor(layout,source),import('./print-viewer.mjs')
    ]);
    if(request!==modelRequest || selected!==4)return;
    printViewer??=createPrintViewer(el('modelCanvas'),el('modelLightAngle').valueAsNumber,el('modelLightElevation').valueAsNumber);
    printViewer.setModel(model,palette(),filamentPicker.selections(),typeof layout==='boolean' && el('modelStand').checked);
    displayedReport=captured;
    displayedLayout=layout;
    displayedTypography=settings;
    el('modelSnapshot').disabled=false;
    el('modelDimensions').textContent=model.width+' × '+model.height+' × 2.6 mm'+(view && view.features===null?' · Offline map':'');
    el('modelStatus').textContent='';
  }catch(e){
    if(request===modelRequest && selected===4)el('modelStatus').textContent='3D preview unavailable. '+e.message;
  }
}
function queueModel(){
  const request=++modelRequest, layout=printLayout();
  const sameLayout=displayedReport===report && displayedLayout===layout;
  if(sameLayout && displayedTypography===typography){
    el('modelSnapshot').disabled=false;
    el('modelStatus').textContent='';
    return;
  }
  el('modelSnapshot').disabled=true;
  el('snapshotError').textContent='';
  el('modelStatus').classList.toggle('model-updating',sameLayout);
  el('modelStatus').textContent=modelCache.get(modelKey(layout))?.ready?'':sameLayout?'Updating typography…':'Preparing 3D print…';
  refreshModel(request);
}
for(const [id,view] of [['modelFront','front'],['modelBack','back'],['modelReset','reset']])
  el(id).onclick=()=>printViewer?.setView(view);
el('modelStand').onchange=()=>printViewer?.setStandVisible(el('modelStand').checked);
el('modelSnapshot').onclick=async()=>{
  const button=el('modelSnapshot'), date=displayedReport.input.date;
  button.disabled=true;
  el('snapshotError').textContent='';
  try{
    const blob=await printViewer.snapshot();
    downloadBlob(blob,'Gibbous-'+date+'-3D-preview.png');
  }catch(e){
    el('snapshotError').textContent='Photo snapshot failed. '+e.message;
  }finally{
    button.disabled=displayedReport!==report || displayedLayout!==printLayout() || displayedTypography!==typography;
  }
};
function updateLighting(){
  const degrees=el('modelLightAngle').valueAsNumber, elevation=el('modelLightElevation').valueAsNumber;
  el('modelLightValue').textContent=degrees+'°';
  el('modelElevationValue').textContent=elevation+'°';
  printViewer?.setLighting(degrees,elevation);
}
el('modelLightAngle').oninput=updateLighting;
el('modelLightElevation').oninput=updateLighting;
el('modelLayout').onchange=()=>{
  if(['0','1'].includes(el('modelLayout').value))selectedChart=Number(el('modelLayout').value);
  updatePrintButtons();
  el('print-status').textContent='';
  queueModel();
};
function backCanvas(view,artist,settings){
  return artist?artistBack(settings,8):mapArtwork(view,194,238,8,false,settings);
}
async function refreshMap(){
  const request=++mapRequest, artist=selectedChart===1, settings=typography;
  el('mapImage').hidden=true;
  el('mapStatus').textContent='Preparing card back…';
  try{
    const [view]=await Promise.all([artist?null:mapSnapshot,loadTypography(settings)]);
    if(request!==mapRequest)return;
    el('mapImage').src=backCanvas(view,artist,settings).toDataURL();
    el('mapImage').alt=artist?'Artist Reference chart key and solar analemma notes':'Location map as viewed from the back of the card';
    el('mapImage').hidden=false;
    el('mapStatus').textContent=artist?'Artist reference back':view.features===null?'Offline coastline map · Calendar back':'Calendar back';
  }catch(e){
    if(request===mapRequest)el('mapStatus').textContent=e.message;
  }
}
function selectPage(n){
  if(selected===4 && n!==4)++modelRequest;
  selected=n;
  if(n<2){
    selectedChart=n;
    el('modelLayout').value=String(n);
  }
  updatePrintButtons();
  el('print-card').hidden=n===2;
  el('print-status').textContent='';
  el('mapPreview').hidden=n!==3;
  el('printPreview').hidden=n!==4;
  el('modelControls').hidden=n!==4;
  el('sheets').hidden=n>=3;
  [...el('sheets').children].forEach((s,i)=>s.toggleAttribute('hidden',i!==n && !(n>=3 && i===selectedChart)));
  tabButtons.forEach((b,i)=>i===n?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  el('pageLabel').textContent=n===4?'3D print preview':n===3?(selectedChart===1?'Chart key · card back':'Location map · card back'):pageNames[n];
  if(n===3)refreshMap();
  if(n===4){
    queueModel();
  }
}
tabButtons.forEach((b,i)=>b.onclick=()=>{
  selectPage(i);
  document.querySelector('.preview').scrollIntoView({block:'start',behavior:'instant'});
});
function updateMapOption(){
  el('pageCount').textContent='US Letter · '+(mapEnabled()?4:3)+' pages';
  updatePrintButtons();
  if(el('mapTab').hidden && selected===3)selectPage(selectedChart);
}
function updatePrintButtons(){
  const layout=printLayout(), coupon=layout==='coupon';
  const artist=selectedChart===1;
  const withMap=mapEnabled() && !artist;
  el('mapTab').hidden=!artist && !mapEnabled();
  el('mapTab').textContent=artist?'Card back':'Map (back)';
  el('mapOptionLabel').textContent=artist?'Include card back in PDF':'Include location map in PDF and 3MF';
  el('standToggle').hidden=typeof layout==='string';
  el('magnetSet').hidden=!isMagnet(layout);
  filamentPicker.setMapEnabled(withMap || isMagnet(layout),isMagnet(layout));
  if(isMagnet(layout)){
    el('3mf').textContent='Download magnet 3MF';
    el('stl').textContent='Download magnet STL';
    el('cardInstructions').textContent='3MF · Artwork rises 0.20 mm and lettering rises 0.60 mm above the body. Print back down at 0.20 mm. STL · Single-color relief. Apply adhesive magnetic backing after printing.';
    return;
  }
  el('3mf').textContent=coupon?'Download coupon 3MF':withMap?'Download map card 3MF':'Download card 3MF';
  el('stl').textContent=coupon?'Download coupon STL':'Download card STL';
  const plates=coupon?'Coupon only':'Plate 1 card, plate 2 coupon, plate 3 toe stand (135 mm, clear PLA)';
  el('cardInstructions').textContent='3MF · '+plates+'. Open as a Bambu Studio project with the selected filaments. '
    +'Print back-side down at 0.20 mm. STL · '+(layout===true?'Recessed back guide':'Recessed back mark')+', change filament at layer 11.';
}
el('includeMap').onchange=markPending;
for(const id of ['title','subtitle','eventDetail'])el(id).oninput=markPending;
function applyTuning({month,day,year,time}){
  const pad=n=>String(n).padStart(2,'0');
  const date=year+'-'+pad(month)+'-'+pad(day), clock=pad(Math.floor(time/60))+':'+pad(time%60);
  el('date').value=date;
  el('time').value=clock;
  checkClock();
  applyLiveReport();
}
function selectedLocation(){
  return {zone:el('zone').value,lat:el('lat').valueAsNumber,lon:el('lon').valueAsNumber,place:el('place').textContent};
}
function applyLiveReport(refreshLocationMap=false, chosenOccurrence){
  const previous=report.input, location=cityChosen?selectedLocation():previous;
  const date=el('date').value, clock=el('time').value;
  const instants=possibleInstants(date,clock,location.zone);
  if(!instants.length){
    el('tuningStatus').textContent=location.zone?'This local time was skipped. Choose another time.':'No supported time zone for this location.';
    return;
  }
  const occurrence=instants.length===2?(chosenOccurrence??(previous.zone===location.zone?previous.occurrence:undefined)??0):undefined;
  try{
    report=calculate({...previous,...location,date,time:clock,occurrence});
  }catch(error){
    el('tuningStatus').textContent=error.message;
    return;
  }
  if(cityChosen && occurrence!==undefined)el('occurrence').value=String(occurrence);
  if(refreshLocationMap || previous.lat!==report.input.lat || previous.lon!==report.input.lon)snapshotMap();
  modelCache=new Map();
  el('tuningStatus').textContent=instants.length===2?'Repeated local time · '+(occurrence?'second':'first')+' occurrence':'';
  if(el('pendingReport').hidden)el('kind').textContent='YOUR REPORT';
  updatePreview();
  el('status').textContent='Report ready for '+report.input.place+'.';
}
function snapshotMap(){
  mapSnapshot=generatedMap?printView(report.input):Promise.resolve(null);
  mapSnapshot.catch(()=>{}); // The preview/export surfaces any map error when requested.
}
function showReport(input,example=false){
  report=calculate({...input,...customization()});
  tuners.sync(report.input);
  el('tuningStatus').textContent='';
  generatedMap=el('includeMap').checked;
  // Freeze the map and all mesh inputs together when the report is generated.
  snapshotMap();
  modelCache=new Map();
  if(selected!==4)selected=0;
  el('kind').textContent=example?'REFERENCE PREVIEW':'YOUR REPORT';
  el('pendingReport').hidden=true;
  updateMapOption();
  updatePreview();
  el('status').textContent='Report ready for '+input.place+'.';
}
function clearResults(){
  clearTimeout(searchTimer);
  searchRequest?.abort();
  el('matches').replaceChildren();
  matchButtons=[];
}
function details(recenter = true, commit=true){
  const lat = el('lat').valueAsNumber, lon = el('lon').valueAsNumber;
  const valid = el('lat').validity.valid && el('lon').validity.valid && el('zone').validity.valid;
  markEvent(lat, lon, recenter);
  if(commit)syncBanner(valid && el('zone').value ? selectedLocation() : null);
  el('coords').textContent=coordinates({lat:+el('lat').value,lon:+el('lon').value});
  el('timezone').textContent=el('zone').value;
}
function setCity(c, recenter = true, commit=true){
  el('city').value=placeName(c);
  const zone = c.timezone ?? lookupTimeZone(c.lat, c.lng);
  el('lat').value=c.lat;el('lon').value=c.lng;el('zone').value=zones.includes(zone) ? zone : '';
  latitudeDial.sync(c.lat);longitudeDial.sync(c.lng);
  el('place').textContent=placeName(c);cityChosen=true;
  clearResults();details(recenter,commit);checkClock();
  if(report && commit)applyLiveReport(true);
}
function checkClock(){
  const instants=possibleInstants(el('date').value,el('time').value,el('zone').value);
  const repeated=instants.length===2;
  el('fold').hidden=!repeated;
  el('occurrence').required=repeated;
  el('occurrence').replaceChildren(new Option('Choose occurrence',''));
  if(repeated) instants.forEach((ms,j)=>el('occurrence').add(new Option((j?'Second':'First')+' · '+local(ms,el('zone').value).format('z (Z)')+' · '+new Date(ms).toISOString().slice(11,16)+' UTC',String(j))));
  reportError(!el('zone').value?'No supported time zone for this location.':!instants.length && el('date').value && el('time').value?'This local time was skipped or is invalid. Enter a valid time.':'');
}
el('zone').add(new Option('Choose a time zone',''));
zones.forEach(z=>el('zone').add(new Option(z,z)));
el('city').oninput=()=>{
  reportError('');
  cityChosen=false;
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
el('occurrence').oninput=()=>{
  if(el('occurrence').value!=='')applyLiveReport(false,Number(el('occurrence').value));
};
el('occurrence').addEventListener('invalid',()=>{
  if(controlsOpen && overlayTray.matches)setControls(false);
});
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
el('form').oninput=markPending;
el('form').addEventListener('invalid',()=>{
  if(!controlsOpen)setControls(true);
},true);
el('form').onsubmit=e=>{
  e.preventDefault();
  if(!cityChosen){reportError('Choose a location result, drop a pin, or enter coordinates manually.');return;}
  const eventType=el('eventType').value;
  const eventName=eventType==='Custom'?customEvent.value.trim():eventType;
  try{
    showReport({eventType,eventName,date:el('date').value,time:el('time').value,zone:el('zone').value,lat:el('lat').valueAsNumber,lon:el('lon').valueAsNumber,place:el('place').textContent,occurrence:el('occurrence').value===''?undefined:Number(el('occurrence').value)});
    reportError('');
  }catch(e){reportError(e.message||String(e));}
};
function downloadBlob(blob,filename){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function downloadCard(action){
  const button=el(action), layout=printLayout(), date=report.input.date;
  const set=action==='magnetSet', format=set?'3mf':action;
  const coupon=layout==='coupon', magnet=isMagnet(layout);
  const name=set?'Magnet set':magnet?'Magnet':coupon?'Coupon':'Card';
  const source=magnet?report:el('sheets').children[selectedChart].cloneNode(true);
  const colors=palette(), selections=filamentPicker.selections(), settings=typography;
  button.disabled=true;
  el('print-status').textContent='Preparing '+name.toLowerCase()+'…';
  try {
    let blob, view;
    if(set){
      const [{packageMagnetSet},analemma,location,atlas]=await Promise.all([
        import('./three-mf.mjs'),modelFor('analemma',source),modelFor('location',source),modelFor('atlas',source)
      ]);
      view=location.view;
      blob=packageMagnetSet(analemma.model,location.model,atlas.model,colors,selections);
    }else if(format==='3mf'){
      const [result,{packageCard},{printTitle},sample]=await Promise.all([
        modelFor(layout,source),import('./three-mf.mjs'),import('./card.mjs'),
        typeof layout==='boolean'?modelFor('coupon',source.cloneNode(true)):null
      ]);
      const {parts,width,height}=result.model;
      view=result.view;
      blob=packageCard(parts,width,height,colors,selections,printTitle(layout),sample?.model,magnet);
    }else{
      const [{cardSTL},result]=await Promise.all([import('./card.mjs'),layout==='location'?modelFor(layout,source):null]);
      view=result?.view;
      blob=await cardSTL(source,layout,settings,view);
    }
    const product=set?'Magnet-Set':magnet?layout+'-Magnet':coupon?'Coupon':layout?'Artist-Reference':'Calendar';
    downloadBlob(blob,'Gibbous-'+date+'-'+product+'.'+format);
    el('print-status').textContent=name+(view && !view.features ? ' downloaded with the offline coastline map.' : ' downloaded.');
  } catch(e) {
    el('print-status').textContent=name+' export failed. '+e.message;
  } finally { button.disabled=false; }
}
for(const action of ['stl','3mf','magnetSet']) el(action).onclick=()=>downloadCard(action);
el('download').onclick=async()=>{
  const button=el('download'), captured=report, withMap=mapEnabled(), artist=selectedChart===1, settings=typography;
  button.disabled=true;
  try{
    const view=withMap && !artist?await mapSnapshot:null;
    const {jsPDF}=await import('jspdf');
    await import('svg2pdf.js');
    const doc=new jsPDF({unit:'pt',format:'letter',compress:true,putOnlyUsedFonts:true});
    const title=[captured.input.title || captured.monthName+' '+captured.year,eventDetail(captured.input),'Gibbous Sky Atlas'].filter(Boolean).join(' | ');
    doc.setProperties({title,creator:'Gibbous'});
    await registerPdfFonts(doc,settings);
    // Render from the captured report even if the user switches tabs during export.
    const holder=document.createElement('div');holder.style.cssText='position:fixed;left:-5000px;top:0;width:742px;pointer-events:none';
    renderPages(holder,captured,{withMap,typography:settings});document.body.append(holder);
    try{
      for(const [i,svg] of [...holder.children].entries()){
        if(i)doc.addPage('letter');
        await doc.svg(svg,{x:0,y:0,width:612,height:792});
      }
    }finally{holder.remove();}
    if(withMap){
      const canvas=backCanvas(view,artist,settings);
      const width=(artist?150:194)*72/25.4,height=238*72/25.4;
      doc.addPage('letter');
      doc.addImage(canvas.toDataURL('image/png'),'PNG',(612-width)/2,(792-height)/2,width,height);
      doc.setDrawColor(199,206,211);
      doc.line(55,712,557,712);
      doc.setFontSize(8);
      doc.setTextColor(72,86,99);
      doc.text(artist?'Artist reference / card back':'Location map / card back',55,731);
      doc.text('04 / 04',557,731,{align:'right'});
    }
    doc.save('Gibbous-'+captured.input.date+'.pdf');
    el('status').textContent=(withMap?'Four':'Three')+'-page PDF downloaded.';
  }catch(e){reportError('PDF export failed: '+(e.message||e));}
  finally{button.disabled=false;}
};
el('eventType').onchange();
setCity(catalog[0]);
showReport(referenceInput,true);
el('printTab').disabled=false;

