import {zipSync,strToU8} from 'fflate';
import {defaultPalette,partColors,partKeys} from './card-palette.mjs';
import {finishLabel,filamentFinish} from './filament-finish.mjs';
import {esc} from './geometry.mjs';

const core='http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const modelType='application/vnd.ms-package.3dmanufacturing-3dmodel+xml';
const relationshipType='http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel';

function meshXML(faces) {
  const indices=new Map(), vertices=[], triangles=[];
  function index([x,y,z]) {
    const key=[x,y,z].join(',');
    if(!indices.has(key)) {
      indices.set(key,vertices.length);
      vertices.push(`<vertex x="${x}" y="${y}" z="${z}"/>`);
    }
    return indices.get(key);
  }
  for(const face of faces) {
    const [a,b,c]=face.map(index);
    triangles.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
  }
  return '<mesh><vertices>'+vertices.join('')+'</vertices><triangles>'+triangles.join('')+'</triangles></mesh>';
}

export function packageCard(parts,width,height,palette=defaultPalette,filaments={},title='Gibbous sky card') {
  const names=parts.length===2 ? ['Card body','Sky Atlas'] : ['Card body','Event location','Sky Atlas'];
  const colors=partColors(parts,palette);
  const keys=partKeys(parts);
  const materialNames=names.map((name,i)=>{
    const filament=filaments[keys[i]];
    if(!filament?.name)return name;
    const finish=filament.source==='custom' && filamentFinish(filament)!=='satin'?finishLabel(filament):'';
    return [name,filament.brand,filament.material,filament.name,filament.sku,finish].filter(Boolean).join(' · ');
  });
  const objects=parts.map((faces,i)=>`<object id="${i+1}" type="model" name="${names[i]}" pid="5" pindex="${i}">${meshXML(faces)}</object>`);
  const model=`<model xmlns="${core}" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" unit="millimeter" xml:lang="en-US">
    <metadata name="Title">${esc(title)}</metadata>
    <resources><basematerials id="5">${materialNames.map((name,i)=>`<base name="${esc(name)}" displaycolor="${colors[i]}FF"/>`).join('')}</basematerials>
    ${objects.join('')}<object id="4" type="model" name="${esc(title)}"><components>
    ${parts.map((_,i)=>`<component objectid="${i+1}"/>`).join('')}</components></object></resources>
    <build><item objectid="4" transform="1 0 0 0 1 0 0 0 1 ${Math.max((256-width)/2,56)} ${(256-height)/2} 0"/></build></model>`;
  const settings=`<config><object id="4"><metadata key="name" value="${esc(title)}"/>
    ${names.map((name,i)=>`<part id="${i+1}" subtype="normal_part"><metadata key="name" value="${name}"/><metadata key="extruder" value="${i+1}"/></part>`).join('')}
    </object></config>`;
  const files={
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="'+modelType+'"/><Default Extension="config" ContentType="application/octet-stream"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="model" Target="/3D/3dmodel.model" Type="'+relationshipType+'"/></Relationships>',
    '3D/3dmodel.model':model,
    'Metadata/model_settings.config':settings
  };
  const archive=zipSync(Object.fromEntries(Object.entries(files).map(([name,data])=>[name,strToU8(data)])),{level:3});
  return new Blob([archive],{type:'model/3mf'});
}
