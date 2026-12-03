import {contours} from 'd3-contour';
import earcut from 'earcut';

const base = 2, top = 2.6, pixelsPerMM = 8;

function preparePrintLabels(svg) {
  const title = svg.querySelector('[data-layer="heading"] text');
  // The paper title uses literal spaces for tracking. Use letter spacing on
  // the card so long months still fit with the heavier strokes.
  title.textContent = title.textContent.split('/').map(s=>s.replaceAll(' ', '')).join('  /  ');
  const fixedNoon = svg.querySelector('[data-layer="labels"] text:last-child');
  fixedNoon.setAttribute('x', 466);
  fixedNoon.setAttribute('text-anchor', 'end');
  // Short lines keep the enlarged notes within the calendar's legend column.
  const notes = svg.querySelectorAll('[data-layer="legend"] > text[fill]');
  notes.forEach((note,i)=>{
    const [label,detail] = note.textContent.split(' · ');
    note.setAttribute('y', 342 + i*46);
    note.textContent = label;
    const next = document.createElementNS(svg.namespaceURI,'tspan');
    next.setAttribute('x',0);
    next.setAttribute('dy',18);
    next.textContent = detail;
    note.append(next);
  });
}

// Canvas coordinates have their origin at the upper left. The STL is face up
// and reads from the same side as the screen preview.
async function artwork(svg, artist) {
  const width = artist ? 150 : 194, height = 238;
  svg.removeAttribute('hidden');
  svg.setAttribute('viewBox', artist ? '125 36 510 797' : '53 38 654 804');
  svg.setAttribute('width', width * pixelsPerMM);
  svg.setAttribute('height', height * pixelsPerMM);
  svg.querySelector('rect').remove();
  preparePrintLabels(svg);
  const style = document.createElementNS(svg.namespaceURI, 'style');
  style.textContent = `
    line, path[stroke], circle { stroke: black !important; stroke-width: 1.7 !important; }
    [data-trace="moonrise"] { stroke-width: 3 !important; }
    /* One drawing unit is about 0.295 mm on either card. Match the
       twilight key and traces with 2.35 mm runs and a 0.77 mm width. */
    [stroke-dasharray="1 2.5"] { stroke-dasharray: 8 4; stroke-width: 2.6 !important; }
    text { fill: black; stroke: black; stroke-width: .55; stroke-linejoin: round;
      font: bold 15px Arial, sans-serif; letter-spacing: .45px; }
    [data-layer="heading"] text:first-child { font-size: 36px; letter-spacing: 2px; }
    [data-layer="heading"] text:nth-child(2) { font-size: 18px; }
    [data-layer="legend"] text { font-size: 14px; }
    [data-layer="legend"] > text:first-child { font-size: 17px; }
  `;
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
  return {width,height,polys:canvasContours(canvas)};
}

function canvasContours(canvas) {
  const ctx=canvas.getContext('2d');
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const mask = new Uint8Array(canvas.width * canvas.height);
  // Keep a continuous rim even for unusually long custom event names.
  for (let y = 16; y < canvas.height - 16; y++) {
    for (let x = 16; x < canvas.width - 16; x++) {
      const i = y * canvas.width + x;
      mask[i] = 255 - rgba[i * 4];
    }
  }
  const polys = contours().size([canvas.width, canvas.height]).contour(mask, 127.5).coordinates;
  return polys;
}

function inside([x,y], ring) {
  let hit = false;
  for (let i=0,j=ring.length-1; i<ring.length; j=i++) {
    const [a,b]=ring[i], [c,d]=ring[j];
    if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) hit=!hit;
  }
  return hit;
}

function surfaceMeshes({width,height,polys},low,high,split) {
  const plate = [[0,0],[width,0],[width,height],[0,height]];
  const raised=[], fieldSurface=[];
  let faces=raised;
  const recesses = [], outlines = [];
  function cap(rings,z,up) {
    const points = rings.flat(), holes = [];
    let offset = rings[0].length;
    for (const ring of rings.slice(1)) { holes.push(offset); offset += ring.length; }
    const mesh = earcut(points.flat(),holes);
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
  for (const poly of polys) {
    const rings = poly.map(closed=>{
      // Snap to a binary grid before triangulation so STL float32 vertices
      // and collinearity tests use exactly the same coordinates.
      const raw = closed.slice(0,-1).map(p=>p.map(n=>Math.round(n*1024)/1024));
      return raw.filter(([x,y],i)=>{
        const a=raw[(i+raw.length-1)%raw.length], b=raw[(i+1)%raw.length];
        return (x-a[0])*(b[1]-y)!==(y-a[1])*(b[0]-x);
      }).map(([x,y])=>[x/pixelsPerMM,height-y/pixelsPerMM]);
    });
    cap(rings,high,true);
    rings.forEach(r=>walls(r,low,high));
    if(split) cap(rings,low,false);
    outlines.push(rings[0]);
    for (const hole of rings.slice(1)) {
      const xs=hole.map(p=>p[0]), ys=hole.map(p=>p[1]);
      recesses.push({rings:[hole],left:Math.min(...xs),right:Math.max(...xs),bottom:Math.min(...ys),upper:Math.max(...ys)});
    }
  }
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
  if(split) return {raised,fieldSurface};
  walls(plate,0,low);
  cap([plate],0,false);
  return raised.concat(fieldSurface);
}

export async function cardSTL(svg, artist) {
  const faces=surfaceMeshes(await artwork(svg,artist),base,top,false);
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

export async function card3MF(svg,artist,view) {
  const [{mapArtwork},{packageCard}]=await Promise.all([import('./print-map.mjs'),import('./three-mf.mjs')]);
  const front=await artwork(svg,artist);
  const {width,height}=front;
  const chart=surfaceMeshes(front,base,top,true).raised;
  const mapPolys=canvasContours(mapArtwork(view,width,height,pixelsPerMM));
  const {raised:inlay,fieldSurface}=surfaceMeshes({width,height,polys:mapPolys},0,.4,true);
  // The inlay's ceiling and side walls bound the matching pocket in the body.
  const body=fieldSurface.map(face=>face.reverse());
  for(const face of inlay) {
    if(face.some(point=>point[2]>0)) body.push([face[2],face[1],face[0]]);
  }
  const plate=[[0,0],[width,0],[width,height],[0,height]];
  for(const [i,[x,y]] of plate.entries()) {
    const [u,v]=plate[(i+1)%4];
    body.push([[x,y,0],[u,v,0],[u,v,base]],[[x,y,0],[u,v,base],[x,y,base]]);
  }
  const upper=plate.map(p=>[...p,base]);
  body.push([upper[0],upper[1],upper[2]],[upper[0],upper[2],upper[3]]);
  return packageCard([body,inlay,chart],width,height);
}
