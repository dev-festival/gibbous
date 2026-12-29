import {unzipSync,strFromU8} from 'fflate';
import toeStandFile from './assets/Gibbous-Space-Toe-Stand-135mm.3mf?url&inline';

// The stand uses millimeters, with Z up and +Y toward the back.
export const standSlot={seat:6,width:2.45,lean:10};
export const standFilament={name:'Clear PLA · Translucent',color:'#E5EDED'};

let asset;
export function toeStandAsset(){
  if(asset)return asset;
  const bytes=Uint8Array.from(atob(toeStandFile.split(',')[1]),c=>c.charCodeAt(0));
  const model=strFromU8(unzipSync(bytes)['3D/3dmodel.model']);
  const mesh=model.match(/<mesh>[\s\S]*?<\/mesh>/)?.[0];
  const transform=model.match(/<item [^>]*transform="([^"]+)"/)?.[1].split(' ').map(Number);
  if(!mesh || transform?.length!==12 || !transform.every(Number.isFinite)){
    throw new Error('Invalid toe stand model.');
  }
  asset={mesh,position:transform.slice(9,11)};
  return asset;
}
