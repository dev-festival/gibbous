import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {partColors,partKeys} from './card-palette.mjs';
import {filamentFinish,filamentFinishes} from './filament-finish.mjs';

export function createPrintViewer(host,lightAngle=315,lightElevation=25) {
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.setClearColor(0xe7e4dc);
  renderer.toneMapping=THREE.NeutralToneMapping;
  renderer.toneMappingExposure=.95;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  // Light and print geometry stay fixed while the camera orbits.
  renderer.shadowMap.autoUpdate=false;
  const canvas=renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','3D print. Drag or use arrow keys to rotate, right-drag or Shift-drag to pan, scroll or use plus and minus to zoom.');
  host.append(canvas);

  const scene=new THREE.Scene(), card=new THREE.Group();
  // Studio reflections give glossy and silk filaments a visible highlight
  // as the card rotates, while directional keys still cast relief shadows.
  const room=new RoomEnvironment();
  const generator=new THREE.PMREMGenerator(renderer);
  const studioEnvironment=generator.fromScene(room,.04).texture;
  room.dispose();
  generator.dispose();
  scene.add(card,new THREE.HemisphereLight(0xffffff,0xc2bcb1,1.05));
  // Finite softboxes produce highlights that move across the planar card
  // when it rotates. Matte materials diffuse them; silk and gloss reflect them.
  RectAreaLightUniformsLib.init();
  for(const side of [1,-1]){
    const softbox=new THREE.RectAreaLight(0xffffff,2.3,75,175);
    softbox.position.set(-110*side,-45,220*side);
    softbox.lookAt(0,0,0);
    scene.add(softbox);
  }
  // Both faces use a raking key light so moving the slider exposes the
  // relief from all directions, including when viewed from the back.
  const keys=[];
  for(const side of [1,-1]) {
    const light=new THREE.DirectionalLight(0xffffff,3);
    keys.push({light,side});
    light.castShadow=true;
    const shadow=light.shadow;
    const resolution=Math.min(4096,renderer.capabilities.maxTextureSize);
    shadow.mapSize.set(resolution,resolution);
    Object.assign(shadow.camera,{
      left:-180,right:180,top:180,bottom:-180,near:100,far:850
    });
    shadow.bias=-.0001;
    shadow.normalBias=.045;
    shadow.radius=2;
    scene.add(light);
  }
  // A soft contact shadow grounds the thin card without extending a pair
  // of opposing hard shadows across the entire preview.
  const shadowCanvas=document.createElement('canvas');
  shadowCanvas.width=shadowCanvas.height=128;
  const ctx=shadowCanvas.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(45,38,30,.32)');
  gradient.addColorStop(.5,'rgba(45,38,30,.15)');
  gradient.addColorStop(1,'rgba(45,38,30,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  const contactShadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({
      map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false
    }));
  contactShadow.rotation.x=-Math.PI/2;
  contactShadow.position.y=-119.5;
  scene.add(contactShadow);

  const camera=new THREE.OrthographicCamera(-150,150,150,-150,1,2000);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=true;
  controls.minZoom=.65;
  controls.maxZoom=5;
  controls.rotateSpeed=.75;
  controls.zoomSpeed=.85;
  let model, lightingFrame=0;
  function render(){
    if(host.clientWidth && host.clientHeight)renderer.render(scene,camera);
  }
  controls.addEventListener('change',render);
  function setLighting(degrees,elevationDegrees){
    const angle=THREE.MathUtils.degToRad(degrees);
    const elevation=THREE.MathUtils.degToRad(elevationDegrees);
    const radius=435*Math.cos(elevation), depth=435*Math.sin(elevation);
    const x=radius*Math.sin(angle), y=radius*Math.cos(angle);
    for(const {light,side} of keys){
      light.position.set(x*side,y,depth*side);
      // Keep the face readable even when the light is close to grazing.
      light.intensity=Math.min(12,1.35/Math.sin(elevation));
    }
    renderer.shadowMap.needsUpdate=true;
    if(!lightingFrame)lightingFrame=requestAnimationFrame(()=>{
      lightingFrame=0;
      render();
    });
  }
  setLighting(lightAngle,lightElevation);
  function resize(){
    const width=host.clientWidth,height=host.clientHeight;
    if(!width || !height)return;
    const aspect=width/height;
    const halfHeight=Math.max(model?.height??238,(model?.width??194)/aspect)*.59;
    camera.left=-halfHeight*aspect;
    camera.right=halfHeight*aspect;
    camera.top=halfHeight;
    camera.bottom=-halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    render();
  }
  new ResizeObserver(resize).observe(host);

  function setView(view){
    camera.zoom=1;
    camera.position.set(...(view==='front'?[0,0,500]:view==='back'?[0,0,-500]:[225,105,440]));
    controls.target.set(0,0,0);
    camera.updateProjectionMatrix();
    controls.update();
    render();
  }
  setView('reset');
  canvas.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(event.key))return;
    event.preventDefault();
    if(event.shiftKey && event.key.startsWith('Arrow')){
      const step=(camera.top-camera.bottom)/camera.zoom*.06;
      const delta=new THREE.Vector3(
        event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,
        event.key==='ArrowUp'?step:event.key==='ArrowDown'?-step:0,0
      ).applyQuaternion(camera.quaternion);
      camera.position.add(delta);
      controls.target.add(delta);
      controls.update();
      render();
      return;
    }
    const offset=camera.position.clone().sub(controls.target);
    const position=new THREE.Spherical().setFromVector3(offset);
    if(event.key==='ArrowLeft')position.theta-=.16;
    if(event.key==='ArrowRight')position.theta+=.16;
    if(event.key==='ArrowUp')position.phi-=.16;
    if(event.key==='ArrowDown')position.phi+=.16;
    if(['+','=','-'].includes(event.key)){
      camera.zoom=THREE.MathUtils.clamp(camera.zoom*(event.key==='-'?1/1.15:1.15),controls.minZoom,controls.maxZoom);
      camera.updateProjectionMatrix();
    }
    position.makeSafe();
    camera.position.setFromSpherical(position).add(controls.target);
    controls.update();
    render();
  });

  function applyFinish(material,filament){
    const finish=filamentFinish(filament);
    if(material.userData.finish===finish)return;
    const {label,...properties}=filamentFinishes[finish];
    Object.assign(material,properties);
    material.userData.finish=finish;
    material.needsUpdate=true;
  }
  function setMaterials(palette,filaments={}){
    if(!model)return;
    const colors=partColors(model.parts,palette), keys=partKeys(model.parts);
    card.children.forEach((mesh,i)=>{
      mesh.material.color.set(colors[i]);
      applyFinish(mesh.material,filaments[keys[i]]);
    });
    render();
  }
  function setModel(next,palette,filaments={}){
    if(model===next){setMaterials(palette,filaments);return;}
    for(const mesh of [...card.children]){
      card.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    const colors=partColors(next.parts,palette), keys=partKeys(next.parts);
    for(const [i,faces] of next.parts.entries()){
      const vertices=new Float32Array(faces.length*9);
      let offset=0;
      for(const face of faces){
        for(const [x,y,z] of face){
          vertices[offset++]=x-next.width/2;
          vertices[offset++]=y-next.height/2;
          vertices[offset++]=z-1.3;
        }
      }
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));
      geometry.computeVertexNormals();
      const material=new THREE.MeshPhysicalMaterial({color:colors[i],envMap:studioEnvironment});
      applyFinish(material,filaments[keys[i]]);
      const mesh=new THREE.Mesh(geometry,material);
      mesh.castShadow=true;
      mesh.receiveShadow=true;
      card.add(mesh);
    }
    model=next;
    contactShadow.scale.set(next.width+50,60,1);
    renderer.shadowMap.needsUpdate=true;
    resize();
  }
  return {setModel,setMaterials,setView,setLighting};
}
