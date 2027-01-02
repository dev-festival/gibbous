import coast from './world.svg?raw';
import {projectLatitude} from './terrain-map.mjs';
import {defaultTypography,printStroke,bodyTypeface,printBodyTypeface} from './typography.mjs';
import {lunarDiskPath} from './wordmark.mjs';

export function printCanvas(width,height,resolution,mirrored=false){
  const canvas=document.createElement('canvas');
  canvas.width=width*resolution;
  canvas.height=height*resolution;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(mirrored?-resolution:resolution,0,0,resolution,mirrored?canvas.width:0,0);
  return canvas;
}

// The full-size mark starts 25 mm above the edge, just above the rear support.
export function drawBrand(ctx,width,height){
  ctx.save();
  ctx.translate(width/2,height-(height===44?7:30));
  ctx.fillStyle=ctx.strokeStyle='black';
  ctx.font='700 5.2px InterPrint, sans-serif';
  ctx.letterSpacing='.34px';
  const text='GIBBOUS.SPACE';
  const start=-(ctx.measureText(text).width+13)/2;
  const disk={cx:start+5,cy:0,rx:5,ry:5,insetX:.5,insetY:.5};
  ctx.fill(new Path2D(lunarDiskPath(28,315,disk)),'evenodd');
  ctx.fillText(text,start+13,-.3);
  ctx.font='400 3.5px InterPrint, sans-serif';
  ctx.letterSpacing='.85px';
  ctx.lineWidth=.22;
  ctx.strokeText('EST. 2026',start+13,4);
  ctx.fillText('EST. 2026',start+13,4);
  ctx.restore();
}

export function brandArtwork(width,height,resolution){
  const canvas=printCanvas(width,height,resolution,true);
  drawBrand(canvas.getContext('2d'),width,height);
  return canvas;
}

export function drawGeography(ctx,view,scale){
  const w=view.width*scale,h=view.height*scale;
  ctx.lineJoin='round';
  ctx.lineCap='round';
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
}

// Draw in millimeters as seen from the back, mirrored once onto the build plate.
export function mapArtwork(view, cardWidth, cardHeight, resolution, mirrored=true, typography=defaultTypography, coupon) {
  const canvas=printCanvas(coupon?.width??cardWidth,coupon?.height??cardHeight,resolution,mirrored);
  const ctx=canvas.getContext('2d');
  if(!mirrored)drawBrand(ctx,cardWidth,cardHeight);
  const scale=Math.min((cardWidth-18)/view.width,(cardHeight-58)/view.height);
  const w=view.width*scale,h=view.height*scale;
  const px=(view.pin.x-view.x)*scale, py=(view.pin.y-view.y)*scale;
  if(coupon)ctx.translate(coupon.width/2-px,(coupon.height-14)/2-py);
  else ctx.translate((cardWidth-w)/2,(cardHeight-h)/2-19);
  ctx.save();
  ctx.beginPath();
  if(coupon)ctx.rect(px-coupon.width/2,py-(coupon.height-14)/2,coupon.width,coupon.height-14);
  else ctx.rect(0,0,w,h);
  ctx.clip();
  drawGeography(ctx,view,scale);
  for(const [r,color] of [[3.6,'white'],[2.7,'black'],[1.25,'white']]) {
    ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  ctx.restore();
  if(coupon)return canvas;
  ctx.lineWidth=.85;
  ctx.strokeRect(0,0,w,h);
  ctx.fillStyle='black';ctx.textAlign='center';
  const family=(mirrored?printBodyTypeface(typography):bodyTypeface(typography)).family;
  ctx.font='400 4.5px '+family+', sans-serif';
  ctx.lineWidth=printStroke(.18,typography);
  const coordinates=view.lat.toFixed(4)+'°  /  '+view.lon.toFixed(4)+'°';
  ctx.strokeText(coordinates,w/2,h+6);
  ctx.fillText(coordinates,w/2,h+6);
  // Only the physical inlay uses mirrored artwork. Keep the provider credits
  // on the upright map preview and PDF.
  if(mirrored && view.features!==null)return canvas;
  ctx.font='400 3.8px '+family+', sans-serif';
  const attribution=view.features===null ? 'Natural Earth' : '© MapTiler   © OpenStreetMap contributors';
  ctx.strokeText(attribution,w/2,h+11,cardWidth-10);
  ctx.fillText(attribution,w/2,h+11,cardWidth-10);
  return canvas;
}
