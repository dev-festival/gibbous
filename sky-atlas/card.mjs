import {contours} from 'd3-contour';
import earcut from 'earcut';
import {defaultTypography,printStroke,displayTypeface,printBodyTypeface} from './typography.mjs';
import {phaseName} from './astronomy.mjs';
import {embeddedFontCSS,loadTypography} from './font-rendering.mjs';
import {center,line,phasePath,phaseSymbol,styles,txt} from './geometry.mjs';
import {brandArtwork,mapArtwork} from './print-map.mjs';
import {artistBack} from './artist-back.mjs';
import {isMagnet,magnetArtwork} from './magnets.mjs';

const base = 2, top = 2.6, pixelsPerMM = 8;
const magnetArtTop = 2.2, magnetInset = 1.8, magnetRim = 4;
const artistHeadingWidth = 340;

function preparePrintLabels(svg,artist) {
  const title = svg.querySelector('[data-layer="heading"] text');
  // The paper title uses literal spaces for tracking. Use letter spacing on
  // the card so long months still fit with the heavier strokes.
  if (!title.hasAttribute('data-custom-title')) title.textContent = title.textContent.split('/').map(s=>s.replaceAll(' ', '')).join('  /  ');
  if(!artist)return;
  const chart=svg.querySelector('[data-event-time]');
  const {eventTime}=chart.dataset;
  const lit=Number(chart.dataset.lit), angle=Number(chart.dataset.angle);
  svg.querySelector('[data-event-detail]').remove();
  chart.querySelector('[data-fixed-noon]').remove();
  chart.querySelector('[data-local-time]').textContent='LOCAL TIME';
  const heading=chart.querySelector('[data-layer="heading"]');
  const titleSize=Number(title.dataset.printSize);
  title.setAttribute('font-size',titleSize);
  title.setAttribute('y',30+Math.max(0,titleSize-37)*.35);
  if(title.getAttribute('text-anchor')==='middle')title.setAttribute('x',artistHeadingWidth/2);
  if(title.getAttribute('text-anchor')==='end')title.setAttribute('x',artistHeadingWidth);
  for(const node of heading.querySelectorAll('[data-subtitle]'))node.remove();
  heading.querySelector('text:nth-child(2)').setAttribute('y',73);
  // Match the magnet's light disk and dark crescent on the raised face.
  const shadow=phasePath(0,0,24,100-lit,(angle+180)%360);
  const phase=phaseName(angle,lit).replace(/\b\w/g,letter=>letter.toUpperCase());
  heading.insertAdjacentHTML('beforeend',`<g data-illumination="true" transform="translate(390 23)">
    <circle cx="0" cy="0" r="26" fill="black"/>
    <path d="${shadow}" fill="white"/>
    <rect x="-20" y="-9" width="40" height="18" rx="5" fill="white"/>
    ${txt(0,5,Math.round(lit)+'%',14,center)}
    ${txt(0,50,phase,15,center+' data-phase-name="true"')}
  </g>`);
  // Keep the date clear of the last day tick and the stand lip.
  for(const layer of chart.querySelectorAll('g[data-layer]:not([data-layer="heading"])')){
    layer.setAttribute('transform','translate(0 -7)');
  }
  // Leave room for the enlarged times between the chart and the solar curve.
  svg.querySelector('[data-layer="analemma"]').setAttribute('transform','translate(18 -7)');
  chart.insertAdjacentHTML('beforeend',txt(233,716,eventTime,20,center+' data-event-date="true" xml:space="preserve"'));
}

function prepareCalendar(svg) {
  const calendar=svg.querySelector('[data-calendar]');
  calendar.removeAttribute('transform');
  svg.replaceChildren(calendar);
  // The card uses thicker strokes, but keeps the fitted page typography.
  for(const node of calendar.querySelectorAll('text')){
    node.style.fontSize=node.getAttribute('font-size')+'px';
  }
}

// Recheck the calendar columns after switching the coordinates to Inter.
function fitSerifHeading(svg,display,body,tracking,stroke) {
  const heading=svg.querySelector('[data-layer="heading"]');
  const subtitles=[...heading.querySelectorAll('[data-subtitle]')];
  if(!subtitles.length)return;
  const coordinates=heading.querySelector('text:nth-child(2)');
  const ctx=document.createElement('canvas').getContext('2d');
  function measure(node,face,spacing,size=Number(node.getAttribute('font-size'))){
    ctx.font='400 '+size+'px '+face.family;
    ctx.letterSpacing=spacing+'px';
    return ctx.measureText(node.textContent).width+stroke;
  }
  const sharedRow=subtitles.length<=2;
  const width=375;
  const longest=Math.max(...subtitles.map(node=>measure(node,display,tracking)));
  const limit=sharedRow ? 200 : width;
  const scale=Math.min(1,limit/longest);
  for(const node of subtitles){
    node.setAttribute('font-size',Number(node.getAttribute('font-size'))*scale);
  }
  if(sharedRow){
    const room=width-longest*scale-10;
    const size=Number(coordinates.getAttribute('font-size'));
    coordinates.style.fontSize=Math.min(size,size*room/measure(coordinates,body,.45,size))+'px';
  }
}

// Keep the card's drawing scale and fitted lettering, shortening long samples
// only after the full title has been measured.
function couponArtwork(svg,typography,subtitleTracking) {
  const display=displayTypeface(typography);
  const heading=svg.querySelector('[data-layer="heading"]');
  const title=heading.querySelector('[data-title]');
  let subtitle=heading.querySelector('[data-subtitle]');
  const ctx=document.createElement('canvas').getContext('2d');
  function place(label,y,tracking){
    const size=label.style.getPropertyValue('--print-size');
    ctx.font='400 '+size+' '+display.family;
    ctx.letterSpacing=tracking+'px';
    const fits=text=>ctx.measureText(text).width<=220;
    let text=label.textContent;
    if(!fits(text) && label===title && !label.hasAttribute('data-custom-title'))text=text.split('/')[0].trim();
    const letters=Array.from(text);
    while(letters.length>1 && !fits(letters.join('')))letters.pop();
    label.textContent=letters.join('').trimEnd();
    label.setAttribute('x',128);
    label.setAttribute('y',y);
    label.setAttribute('text-anchor','middle');
  }
  heading.replaceChildren(title);
  place(title,46,display.script||title.hasAttribute('data-custom-title')?0:2);
  if(!subtitle){
    heading.insertAdjacentHTML('beforeend',txt(0,0,'Moonrise / sunset',15,'data-subtitle="true"'));
    subtitle=heading.lastElementChild;
    subtitle.style.setProperty('--print-size',Math.min(24,15*typography.subtitleSize/100)+'px');
  }
  heading.append(subtitle);
  place(subtitle,73,subtitleTracking);
  const traces=Object.entries(styles).map(([key,stroke],i)=>{
    const x=16+Math.floor(i/3)*85, y=97+i%3*16;
    return `<path data-trace="${key}" d="M ${x} ${y} q 34 -10 68 0" fill="none" stroke="black" ${stroke}/>`;
  }).join('');
  svg.replaceChildren(heading);
  svg.insertAdjacentHTML('beforeend',line(12,84,244,84)+line(50,90,50,139)+traces+
    phaseSymbol(207,105,5.4,35,90)+phaseSymbol(230,105,5.4,75,270)+
    line(201,127,213,127)+line(207,121,207,133)+txt(230,132,'12',15,'text-anchor="middle"'));
}

// Canvas coordinates have their origin at the upper left. The STL is face up
// and reads from the same side as the screen preview.
async function artwork(source, layout, typography=defaultTypography, view) {
  if(isMagnet(layout)){
    await loadTypography(typography);
    const {art,relief}=magnetArtwork(source,layout,view,typography,pixelsPerMM);
    return {width:art.width/pixelsPerMM,height:art.height/pixelsPerMM,art,relief};
  }
  const svg=source;
  const coupon=layout==='coupon', artist=layout===true;
  const printCalendar=!coupon&&!artist;
  const width = coupon ? 76 : artist ? 150 : 194, height = coupon ? 44 : 238;
  svg.removeAttribute('hidden');
  svg.setAttribute('viewBox', coupon ? '0 0 256 148' : artist ? '125 36 510 797' : '0 0 654 804');
  svg.setAttribute('width', width * pixelsPerMM);
  svg.setAttribute('height', height * pixelsPerMM);
  svg.querySelector('rect').remove();
  const display=displayTypeface(typography), body=printBodyTypeface(typography);
  const serifTitle=typography.fontFamily==='serif';
  const titleStroke=printStroke(serifTitle ? .65 : .35,typography);
  // At card scale, a 1.1-unit outline adds about 0.33 mm to the hairlines.
  const subtitleStroke=printStroke(serifTitle ? 1.1 : .55,typography);
  const subtitleTracking=display.script ? 0 : serifTitle ? 1.15 : .2;
  const [fonts]=await Promise.all([embeddedFontCSS(typography),loadTypography(typography)]);
  if(printCalendar)prepareCalendar(svg);
  else preparePrintLabels(svg,artist);
  const back=artist?artistBack(typography,pixelsPerMM,true):null;
  if(printCalendar && serifTitle)fitSerifHeading(svg,display,body,subtitleTracking,subtitleStroke);
  const style = document.createElementNS(svg.namespaceURI, 'style');
  style.textContent = `
    ${fonts}
    line, :where(path[stroke]), circle { stroke: black !important; stroke-width: 1.7 !important; }
    ${artist ? `
      [data-marker="birth"], [data-marker="fixed-noon"] {
        transform-box: fill-box;
        transform-origin: center;
        transform: scale(1.125);
      }
    ` : ''}
    [data-trace="moonrise"], [data-layer="legend"] g:first-of-type line { stroke-width: 3 !important; }
    /* One drawing unit is about 0.295 mm on either card. Match the
       twilight key and traces with 2.35 mm runs and a 0.77 mm width. */
    [stroke-dasharray="1 2.5"] { stroke-dasharray: 8 4; stroke-width: 2.6 !important; }
    text { fill: black; stroke: black; stroke-width: ${printStroke(.65,typography)}; stroke-linejoin: round;
      font: 400 15px ${body.family}, sans-serif; letter-spacing: .45px; }
    [data-title] { font-size: var(--print-size); font-family: ${display.family}; letter-spacing: ${display.script?0:2}px; stroke-width: ${titleStroke}; }
    [data-custom-title] { letter-spacing: 0; }
    [data-layer="heading"] text:nth-child(2) { font-size: ${body.mono?13:15}px; }
    [data-subtitle] { font-family: ${display.family}; font-size: var(--print-size); letter-spacing: 0; }
    [data-illumination] text, [data-event-date] { font-weight: 700; }
    [data-illumination] text { font-size: 14px; }
    [data-illumination] [data-phase-name] { font-size: ${body.mono?13:15}px; }
    [data-event-date] { font-size: 20px; }
    [data-subtitle] { stroke-width: ${subtitleStroke}; letter-spacing: ${subtitleTracking}px; }
    [data-layer="legend"] text { font-size: 14px; }
    [data-layer="legend"] > g text { font-size: 12.5px; }
    [data-layer="legend"] > text:first-child { font-size: 17px; }
    [data-layer="analemma"] text { font-size: 13px; }
  `;
  const labels=printCalendar?[]:svg.querySelectorAll('[data-title], [data-subtitle]');
  for (const label of labels) {
    const size=Number(label.getAttribute('font-size'));
    let printSize=size;
    if(label.hasAttribute('data-title')){
      const ctx=document.createElement('canvas').getContext('2d');
      ctx.font='400 '+printSize+'px '+display.family;
      const tracking=!display.script && !label.hasAttribute('data-custom-title')?2:0;
      const metrics=ctx.measureText(label.textContent);
      const width=metrics.width;
      const room=(artist?artistHeadingWidth-4:450)-tracking*Math.max(0,label.textContent.length-1)-titleStroke;
      if(width>0)printSize=Math.min(printSize,printSize*room/width);
      if(artist){
        const baseline=Number(label.getAttribute('y'));
        const bottom=47;
        const height=metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent;
        if(height>0)printSize=Math.min(printSize,size*(bottom-titleStroke)/height);
        label.setAttribute('y',Math.min(baseline,bottom-3));
      }
    }
    label.style.setProperty('--print-size', printSize+'px');
  }
  if(coupon)couponArtwork(svg,typography,subtitleTracking);
  svg.prepend(style);
  const canvas = document.createElement('canvas');
  canvas.width = width * pixelsPerMM;
  canvas.height = height * pixelsPerMM;
  const ctx = canvas.getContext('2d');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml'}));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
  } finally { URL.revokeObjectURL(url); }
  return {width,height,polys:canvasContours(canvas),back};
}

function canvasMask(canvas,rim) {
  const ctx=canvas.getContext('2d');
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const mask = new Uint8Array(canvas.width * canvas.height);
  // Keep a continuous rim even for unusually long custom event names.
  for (let y = rim; y < canvas.height - rim; y++) {
    for (let x = rim; x < canvas.width - rim; x++) {
      const i = y * canvas.width + x;
      mask[i] = 255 - rgba[i * 4];
    }
  }
  return mask;
}

function canvasContours(canvas) {
  return contours().size([canvas.width,canvas.height]).contour(canvasMask(canvas,16),127.5).coordinates;
}

function inside([x,y], ring) {
  let hit = false;
  for (let i=0,j=ring.length-1; i<ring.length; j=i++) {
    const [a,b]=ring[i], [c,d]=ring[j];
    if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) hit=!hit;
  }
  return hit;
}

// Earcut can merge collinear edges when it joins a hole to the outer ring.
// Split the resulting long triangle edge so the cap meets every wall vertex.
function matchCapEdges(points,mesh,expected) {
  if(mesh.length===expected*3)return;
  const boundary=new Map();
  for(let i=0;i<mesh.length;i+=3){
    for(let j=0;j<3;j++){
      const a=mesh[i+j],b=mesh[i+(j+1)%3];
      if(!boundary.delete(b+','+a))boundary.set(a+','+b,[i,j]);
    }
  }
  const vertices=new Set([...boundary.keys()].flatMap(key=>key.split(',').map(Number)));
  for(const [i,j] of boundary.values()){
    const a=mesh[i+j],b=mesh[i+(j+1)%3],c=mesh[i+(j+2)%3];
    const [x,y]=points[a],dx=points[b][0]-x,dy=points[b][1]-y;
    const between=[...vertices].filter(k=>{
      const u=points[k][0]-x,v=points[k][1]-y;
      return u*dy===v*dx && u*dx+v*dy>0 && u*dx+v*dy<dx*dx+dy*dy;
    });
    if(!between.length)continue;
    between.sort((p,q)=>(points[p][0]-points[q][0])*dx+(points[p][1]-points[q][1])*dy);
    mesh[i+(j+1)%3]=between[0];
    between.push(b);
    for(let k=1;k<between.length;k++)mesh.push(between[k-1],between[k],c);
  }
}

function surfaceMeshes({width,height},layers,low,high,split,partition=false) {
  const plate = [[0,0],[width,0],[width,height],[0,height]];
  const fieldSurface=[];
  const rim=[];
  let faces;
  const recesses = [], outlines = [];
  function cap(rings,z,up) {
    const points = rings.flat(), holes = [];
    let offset = rings[0].length;
    for (const ring of rings.slice(1)) { holes.push(offset); offset += ring.length; }
    const mesh = earcut(points.flat(),holes);
    if(partition)matchCapEdges(points,mesh,points.length+holes.length*2-2);
    for (let i=0; i<mesh.length; i+=3) {
      const order = up ? [i,i+1,i+2] : [i,i+2,i+1];
      faces.push(order.map(k=>[...points[mesh[k]],z]));
    }
  }
  function walls(ring,lo,hi) {
    ring.forEach(([x,y],i)=>{
      const [u,v]=ring[(i+1)%ring.length];
      faces.push([[x,y,lo],[u,v,lo],[u,v,hi]], [[x,y,lo],[u,v,hi],[x,y,hi]]);
    });
  }
  function buildLayer(polys,index){
    faces=[];
    const layerTop=partition?high[index]:high;
    for (const poly of polys) {
      const rings = poly.map(closed=>{
        // Snap to a binary grid before triangulation so STL float32 vertices
        // and collinearity tests use exactly the same coordinates.
        const raw = closed.slice(0,-1).map(p=>p.map(n=>Math.round(n*1024)/1024))
          .filter(([x,y],i,points)=>{
            const [a,b]=points[(i+points.length-1)%points.length];
            return x!==a || y!==b;
          });
        return raw.filter(([x,y],i)=>{
          const a=raw[(i+raw.length-1)%raw.length], b=raw[(i+1)%raw.length];
          return (x-a[0])*(b[1]-y)!==(y-a[1])*(b[0]-x);
        }).map(([x,y])=>[x/pixelsPerMM,height-y/pixelsPerMM]);
      });
      cap(rings,layerTop,true);
      if(layerTop>low)rings.forEach(r=>walls(r,low,layerTop));
      if(split && (!partition || index===0)) cap(rings,low,false);
      if(partition){
        // The two colors meet along the same rectangular perimeter.
        const outer=rings[0];
        outer.forEach((a,i)=>{
          const b=outer[(i+1)%outer.length];
          const side=a[0]===b[0] && (a[0]===0 || a[0]===width);
          const end=a[1]===b[1] && (a[1]===0 || a[1]===height);
          if(side||end)rim.push([a,b]);
        });
        continue;
      }
      outlines.push(rings[0]);
      for (const hole of rings.slice(1)) {
        const xs=hole.map(p=>p[0]), ys=hole.map(p=>p[1]);
        recesses.push({rings:[hole],left:Math.min(...xs),right:Math.max(...xs),bottom:Math.min(...ys),upper:Math.max(...ys)});
      }
    }
    return faces;
  }
  const raised=layers.map(buildLayer);
  if(partition)return {raised,rim};
  // Assign islands to the innermost surrounding recess (e.g. text counters
  // or chart marks enclosed by intersecting traces).
  recesses.sort((a,b)=>(a.right-a.left)*(a.upper-a.bottom)-(b.right-b.left)*(b.upper-b.bottom));
  const field=[plate];
  for (const ring of outlines) {
    const [x,y]=ring[0];
    const owner=recesses.find(r=>x>r.left && x<r.right && y>r.bottom && y<r.upper && inside(ring[0],r.rings[0]));
    (owner?.rings ?? field).push(ring);
  }
  faces=fieldSurface;
  for (const r of recesses) cap(r.rings,low,true);
  cap(field,low,true);
  return {raised,fieldSurface};
}

function resolveDiagonals(mask,width,height) {
  // Resolve diagonal contacts once for both colors. Otherwise marching
  // squares would cut a different corner for each material.
  for(let y=1;y<height;y++){
    for(let x=1;x<width;x++){
      const i=y*width+x;
      if((mask[i]>=128)===(mask[i-width-1]>=128) && (mask[i-1]>=128)===(mask[i-width]>=128)
        && (mask[i]>=128)!==(mask[i-1]>=128)){
        mask[i]=mask[i-1];
      }
    }
  }
}

function surfacePartition({art,relief},split) {
  const {width,height}=art;
  const mask=canvasMask(art,0);
  const gold=canvasMask(relief,magnetRim);
  resolveDiagonals(gold,width,height);
  // Leave a pixel of clearance where the lettering crosses the artwork.
  for(let i=0;i<gold.length;i++){
    if(!gold[i])continue;
    for(let dy=-1;dy<=1;dy++){
      const start=i+dy*width-1;
      mask.fill(0,start,start+3);
    }
  }
  resolveDiagonals(mask,width,height);
  const trace=contours().size([width,height]);
  const edge=(n,size)=>n<=.5?0:n>=size-.5?size:n;
  const field=mask.map((v,i)=>255-(split?v:Math.max(v,gold[i])));
  return [mask,field,gold].map(values=>trace.contour(values,127.5).coordinates.map(poly=>
    poly.map(ring=>ring.map(([x,y])=>[edge(x,width),edge(y,height)]))));
}

function magnetParts(front,split) {
  const {width,height}=front;
  const inset=split?magnetInset:base;
  const [artPolys,bodyPolys,reliefPolys]=surfacePartition(front,split);
  const {raised:[art,body],rim}=surfaceMeshes(front,[artPolys,bodyPolys],inset,[magnetArtTop,base],split,true);
  const {raised:[relief]}=surfaceMeshes(front,[reliefPolys],base,top,split);
  // Extend the perimeter of both colors down to the flat back. The
  // underside of the artwork forms the ceiling of its pocket in the body.
  const center=[width/2,height/2,0];
  for(const [a,b,c] of art){
    if(a[2]===inset && b[2]===inset && c[2]===inset)body.push([c,b,a]);
  }
  for(const [p,q] of rim){
    const a=[...p,inset],b=[...q,inset];
    const u=[a[0],a[1],0],v=[b[0],b[1],0];
    body.push([u,v,b],[u,b,a],[v,u,center]);
  }
  return [body,art,relief];
}

export async function cardSTL(source, layout, typography=defaultTypography, view) {
  const front=await artwork(source,layout,typography,view);
  let faces;
  if(front.art)faces=magnetParts(front,false).flat();
  else{
    const {raised:[chart],fieldSurface}=surfaceMeshes(front,[front.polys],base,top,false);
    const {body}=backSurface(front,null,layout,typography,false);
    // A single-material STL leaves the back artwork recessed.
    faces=chart.concat(fieldSurface,body);
  }
  const bytes = new ArrayBuffer(84+50*faces.length), out=new DataView(bytes);
  out.setUint32(80,faces.length,true);
  faces.forEach(([a,b,c],i)=>{
    let pos=84+50*i;
    const u=b.map((v,k)=>v-a[k]), v=c.map((n,k)=>n-a[k]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const length=Math.hypot(...n);
    for(const value of [...n.map(k=>k/length),...a,...b,...c]) {
      out.setFloat32(pos,value,true); pos+=4;
    }
  });
  return new Blob([bytes],{type:'model/stl'});
}

function backSurface({width,height,back},view,layout,typography,split){
  const layers=[canvasContours(back??brandArtwork(width,height,pixelsPerMM))];
  if(view && !back){
    const map=layout==='coupon'
      ? mapArtwork(view,194,238,pixelsPerMM,true,typography,{width,height})
      : mapArtwork(view,width,height,pixelsPerMM,true,typography);
    layers.push(canvasContours(map));
  }
  const {raised,fieldSurface}=surfaceMeshes({width,height},layers,0,.4,split);
  // The inlay's ceiling and side walls bound the matching pocket in the body.
  const body=fieldSurface.map(face=>face.reverse());
  for(const layer of raised){
    for(const face of layer) {
      if(face.some(point=>point[2]>0)) body.push([face[2],face[1],face[0]]);
    }
  }
  const plate=[[0,0],[width,0],[width,height],[0,height]];
  for(const [i,[x,y]] of plate.entries()) {
    const [u,v]=plate[(i+1)%4];
    body.push([[x,y,0],[u,v,0],[u,v,base]],[[x,y,0],[u,v,base],[x,y,base]]);
  }
  if(split){
    const upper=plate.map(p=>[...p,base]);
    body.push([upper[0],upper[1],upper[2]],[upper[0],upper[2],upper[3]]);
  }
  return {body,artwork:raised[0],map:raised[1]};
}

export async function cardModel(source,layout,view,typography=defaultTypography) {
  const front=await artwork(source,layout,typography,view);
  const {width,height}=front;
  if(front.art)return {parts:magnetParts(front,true),width,height};
  const {raised:[chart]}=surfaceMeshes(front,[front.polys],base,top,true);
  const {body,artwork:back,map}=backSurface(front,view,layout,typography,true);
  const artworkPart=chart.concat(back);
  return {parts:map?[body,map,artworkPart]:[body,artworkPart],width,height};
}

export function printTitle(layout) {
  if(isMagnet(layout))return 'Gibbous '+layout+' magnet';
  if(layout==='coupon')return 'Gibbous print coupon';
}

export async function card3MF(source,layout,view,palette,typography=defaultTypography) {
  const [{parts,width,height},{packageCard},sample]=await Promise.all([
    cardModel(source,layout,view,typography),import('./three-mf.mjs'),
    typeof layout==='boolean'?cardModel(source.cloneNode(true),'coupon',layout?null:view,typography):null
  ]);
  return packageCard(parts,width,height,palette,{},printTitle(layout),sample,isMagnet(layout));
}
