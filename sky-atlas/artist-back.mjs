import {chartKey,phasePath} from './geometry.mjs';
import {drawBrand,printCanvas} from './print-map.mjs';
import {printBodyTypeface,printStroke} from './typography.mjs';

function cross(ctx,x,y,r){
  ctx.beginPath();
  ctx.moveTo(x-r,y);
  ctx.lineTo(x+r,y);
  ctx.moveTo(x,y-r);
  ctx.lineTo(x,y+r);
  ctx.stroke();
}

function symbol(ctx,id,x,y){
  ctx.save();
  ctx.lineWidth=.55;
  if(id==='birth'){
    cross(ctx,x,y,2.5);
  }else if(id==='new-moon'){
    ctx.beginPath();
    ctx.arc(x,y,1.65,0,2*Math.PI);
    ctx.fill();
  }else if(id==='phase'){
    for(const [offset,lit] of [[-6,100],[0,50],[6,0]]){
      ctx.beginPath();
      ctx.arc(x+offset,y,1.85,0,2*Math.PI);
      ctx.stroke();
      ctx.fill(new Path2D(phasePath(x+offset,y,1.85,lit,270)));
    }
  }else{
    // Match the stroke weights and dashes on the front at card scale.
    if(id==='moonrise')ctx.lineWidth=.9;
    if(id==='moonset')ctx.setLineDash([1.5,.9]);
    if(id==='dawn'){
      ctx.lineWidth=.78;
      ctx.setLineDash([2.35,1.18]);
    }
    ctx.beginPath();
    ctx.moveTo(x-8,y);
    ctx.lineTo(x+8,y);
    ctx.stroke();
  }
  ctx.restore();
}

// The upright preview and the mirrored inlay share the same millimeter layout.
export function artistBack(typography,resolution,mirrored=false){
  const canvas=printCanvas(150,238,resolution,mirrored);
  const ctx=canvas.getContext('2d');
  const face=printBodyTypeface(typography);
  ctx.fillStyle=ctx.strokeStyle='black';
  ctx.textBaseline='middle';
  ctx.lineJoin='round';
  function setType(size,weight){
    ctx.font=weight+' '+size+'px '+face.family;
    ctx.letterSpacing=weight===700?'.28px':'.1px';
  }
  function label(text,x,y,size,weight=400){
    setType(size,weight);
    ctx.lineWidth=printStroke(.18,typography);
    ctx.strokeText(text,x,y);
    ctx.fillText(text,x,y);
  }
  const center=75;
  const bodySize=face.mono?4.7:5.3;
  const entries=chartKey(false);
  // Center the key as a unit so all seven symbols share a common axis.
  setType(bodySize,400);
  const labelWidth=Math.max(...entries.map(([,name])=>ctx.measureText(name).width));
  const keyLeft=center-(23+labelWidth)/2;
  ctx.textAlign='center';
  label('CHART KEY',center,32,6.5,700);
  ctx.textAlign='left';
  entries.forEach(([id,name],i)=>{
    const y=46+i*11;
    symbol(ctx,id,keyLeft+8,y);
    label(name,keyLeft+23,y,bodySize);
  });
  ctx.textAlign='center';
  label('SOLAR ANALEMMA',center,135,6.5,700);
  const notes=[
    'Horizontal - equation of time',
    'Vertical - solar declination',
    'Cross - event noon sample'
  ];
  notes.forEach((text,i)=>label(text,center,149+i*10,bodySize));
  ctx.textAlign='left';
  drawBrand(ctx,150,238);
  return canvas;
}
