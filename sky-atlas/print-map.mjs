import coast from './world.svg?raw';
import {projectLatitude} from './terrain-map.mjs';

// Draw in millimeters as seen from the back, mirrored once onto the build plate.
export function mapArtwork(view, cardWidth, cardHeight, resolution) {
  const canvas=document.createElement('canvas');
  canvas.width=cardWidth*resolution;
  canvas.height=cardHeight*resolution;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(-resolution,0,0,resolution,canvas.width,0);
  const scale=Math.min((cardWidth-18)/view.width,(cardHeight-32)/view.height);
  const w=view.width*scale,h=view.height*scale;
  ctx.translate((cardWidth-w)/2,(cardHeight-h)/2-4);
  ctx.lineJoin='round';
  ctx.lineCap='round';
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,0,w,h);
  ctx.clip();
  if (view.features===null) {
    ctx.save();
    ctx.scale(scale,scale);
    ctx.translate(-view.x,-view.y);
    ctx.lineWidth=.8/scale;
    const doc=new DOMParser().parseFromString(coast,'image/svg+xml');
    for(const path of doc.querySelectorAll('path')) ctx.stroke(new Path2D(path.getAttribute('d')));
    ctx.restore();
  } else {
    for(const {geometry,source,kind} of view.features) {
      if (/residential|service|driveway|footway|track|path/.test(kind ?? '')) continue;
      const polygon=geometry.type.includes('Polygon');
      if (!polygon && !geometry.type.includes('LineString')) continue;
      let groups=geometry.coordinates;
      if (!geometry.type.startsWith('Multi')) groups=[groups];
      for(const group of groups) {
        ctx.beginPath();
        for(const points of polygon ? group : [group]) {
          points.forEach(([lon,lat],i)=>{
            const x=(lon+180-view.x)*scale,y=(projectLatitude(lat)-view.y)*scale;
            if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
          });
          if(polygon) ctx.closePath();
        }
        ctx.fillStyle='black';
        ctx.lineWidth=/road|transport/.test(source) ? .85 : .65;
        if(polygon) ctx.fill('evenodd'); else ctx.stroke();
      }
    }
  }
  ctx.beginPath();
  for(let x=Math.ceil(view.x/view.spacing)*view.spacing;x<view.x+view.width;x+=view.spacing) {
    ctx.moveTo((x-view.x)*scale,0);ctx.lineTo((x-view.x)*scale,h);
  }
  for(let y=Math.ceil(view.y/view.spacing)*view.spacing;y<view.y+view.height;y+=view.spacing) {
    ctx.moveTo(0,(y-view.y)*scale);ctx.lineTo(w,(y-view.y)*scale);
  }
  ctx.lineWidth=.55;
  ctx.setLineDash([2,1.6]);ctx.stroke();ctx.setLineDash([]);
  const px=(view.pin.x-view.x)*scale, py=(view.pin.y-view.y)*scale;
  for(const [r,color] of [[3.6,'white'],[2.7,'black'],[1.25,'white']]) {
    ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth=.85;
  ctx.strokeRect(0,0,w,h);
  ctx.fillStyle='black';ctx.textAlign='center';
  ctx.font='bold 4.5px Arial, sans-serif';
  ctx.fillText(view.lat.toFixed(4)+'°  /  '+view.lon.toFixed(4)+'°',w/2,h+6);
  ctx.font='bold 3.8px Arial, sans-serif';
  ctx.fillText(view.features===null ? 'Natural Earth' : '© MapTiler   © OpenStreetMap contributors',w/2,h+11,cardWidth-10);
  return canvas;
}
