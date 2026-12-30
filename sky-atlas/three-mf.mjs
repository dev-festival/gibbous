import {zipSync,strToU8} from 'fflate';
import {standFilament,toeStandAsset} from './toe-stand.mjs';
import {defaultPalette,partColors,partKeys} from './card-palette.mjs';
import {finishLabel,filamentFinish} from './filament-finish.mjs';
import {esc} from './geometry.mjs';
import profiles from './bambu-x1c.json';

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

// Reuse the approved mesh and its bed position without remeshing the lettering.
function toeStandPlate(material){
  const {mesh,position}=toeStandAsset();
  const title='Gibbous.Space · 135 mm toe stand';
  // Resource 9 is the shared material table.
  return {id:13,title,position,parts:[{name:title,mesh,material}]};
}

// Preset values from Bambu Studio 02.08.02.61, BBL X1 Carbon 0.4 mm.
const studioVersion='02.08.02.61';

function filamentProfile(filament){
  const material=filament?.material?.trim()||'PLA';
  const family=material.split(/[\s+-]/)[0].toUpperCase();
  const bambu='Bambu '+material.replace('ASA Aero','ASA-Aero');
  if(filament?.brand==='Bambu Lab' && profiles[bambu]){
    return {...profiles[bambu],preset:bambu+' @BBL X1C',vendor:'Bambu Lab'};
  }
  const generic=family==='PLA' && filamentFinish(filament)==='silk'?'PLA Silk':material.toUpperCase();
  const preset=['Generic '+generic,'Generic '+family].find(name=>profiles[name])??'Generic PLA';
  const suffix=preset==='Generic PETG-CF'?' @BBL X1C':'';
  return {...profiles[preset],preset:preset+suffix,vendor:'Generic'};
}

function projectSettings(slots){
  const perSlot=value=>slots.map(()=>value);
  // X1C has two drive variants for the first filament. Both refer to slot 1.
  const variants=[slots[0],...slots];
  const drives=['Direct Drive Standard','Direct Drive High Flow'];
  const temperatures=variants.map(slot=>slot.temperature);
  return JSON.stringify({
    from:'project',version:studioVersion,
    printer_model:'Bambu Lab X1 Carbon',printer_settings_id:'Bambu Lab X1 Carbon 0.4 nozzle',
    nozzle_diameter:['0.4'],nozzle_height:'4.2',printable_area:['0x0','256x0','256x256','0x256'],printable_height:'250',
    bed_exclude_area:['0x0','18x0','18x28','0x28'],extruder_offset:['0x2'],extruder_type:['Direct Drive'],
    extruder_variant_list:[drives.join(',')],printer_extruder_id:['1','1'],printer_extruder_variant:drives,
    print_extruder_id:['1','1'],print_extruder_variant:drives,single_extruder_multi_material:'1',
    print_settings_id:'0.20mm Standard @BBL X1C',layer_height:'0.2',initial_layer_print_height:'0.2',
    print_sequence:'by layer',enable_prime_tower:slots.length>1?'1':'0',
    prime_tower_width:'28',wipe_tower_x:['22','22'],wipe_tower_y:['120','120'],
    flush_multiplier:['1'],flush_volumes_vector:slots.flatMap(()=>['140','140']),
    flush_volumes_matrix:slots.flatMap((_,i)=>slots.map((_,j)=>i===j?'0':'280')),
    filament_settings_id:slots.map(slot=>slot.preset),filament_ids:slots.map(slot=>slot.id),
    filament_type:slots.map(slot=>slot.type),filament_vendor:slots.map(slot=>slot.vendor),
    filament_colour:slots.map(slot=>slot.color),filament_map:perSlot('1'),
    filament_self_index:['1',...slots.map((_,i)=>String(i+1))],
    filament_extruder_variant:[drives[0],drives[1],...slots.slice(1).map(()=>drives[0])],
    filament_diameter:perSlot('1.75'),filament_shrink:perSlot('100%'),
    filament_velocity_adaptation_factor:perSlot('1'),filament_printable:perSlot('3'),
    filament_density:slots.map(slot=>slot.density),filament_prime_volume:slots.map(slot=>slot.prime),
    filament_prime_volume_nc:perSlot('60'),filament_flow_ratio:variants.map(slot=>slot.flow),
    filament_max_volumetric_speed:variants.map(slot=>slot.speed),
    filament_ramming_volumetric_speed:variants.map(()=>'-1'),filament_ramming_volumetric_speed_nc:variants.map(()=>'-1'),
    filament_ramming_travel_time:variants.map(()=>'0'),filament_ramming_travel_time_nc:variants.map(()=>'0'),
    nozzle_temperature:temperatures,nozzle_temperature_initial_layer:temperatures
  });
}

export function packageCard(parts,width,height,palette=defaultPalette,filaments={},title='Gibbous sky card',coupon,magnet=false) {
  const cards=[{parts,width,height,id:4,title}];
  if(coupon)cards.push({...coupon,id:8,title:'Gibbous print coupon'});
  return packageProject(cards,palette,filaments,title,magnet,Boolean(coupon));
}

export function packageMagnetSet(analemma,location,atlas,palette=defaultPalette,filaments={}) {
  // Keep the left side free for the prime tower. Resource 9 holds the
  // material table, so the third assembly starts with mesh 10.
  const cards=[
    {...analemma,id:4,title:'Gibbous analemma magnet',position:[64,90]},
    {...location,id:8,title:'Gibbous location magnet',position:[116,77]},
    {...atlas,id:13,title:'Gibbous atlas magnet',position:[116,129]}
  ];
  return packageProject(cards,palette,filaments,'Gibbous magnet set',true,false);
}

function packageProject(cards,palette,filaments,title,magnet,withStand) {
  const {parts}=cards[0];
  const names=magnet ? ['Card body','Artwork','Lettering and markers'] :
    parts.length===2 ? ['Card body','Sky Atlas'] : ['Card body','Event location','Sky Atlas'];
  const colors=partColors(parts,palette);
  const keys=partKeys(parts);
  const materialNames=names.map((name,i)=>{
    const filament=filaments[keys[i]];
    if(!filament?.name)return name;
    const finish=filament.source==='custom' && filamentFinish(filament)!=='satin'?finishLabel(filament):'';
    return [name,filament.brand,filament.material,filament.name,filament.sku,finish].filter(Boolean).join(' · ');
  });
  const slots=[];
  const assignments=keys.map((key,i)=>{
    const filament=filaments[key], color=colors[i];
    const existing=slots.findIndex(slot=>slot.color===color && slot.spool===filament?.id);
    if(existing>=0)return existing+1;
    return slots.push({...filamentProfile(filament),color,spool:filament?.id});
  });
  const objectsOnBed=cards.map(card=>{
    const position=card.position??[Math.max((256-card.width)/2,56),(256-card.height)/2];
    const meshes=card.parts.map((faces,i)=>({name:names[i],mesh:meshXML(faces),material:i}));
    return {id:card.id,title:card.title,position,parts:meshes};
  });
  if(withStand){
    const material=materialNames.length;
    materialNames.push(standFilament.name);
    colors.push(standFilament.color);
    slots.push({...filamentProfile({material:'PLA'}),color:standFilament.color});
    assignments.push(slots.length);
    objectsOnBed.push(toeStandPlate(material));
  }
  const plates=withStand?objectsOnBed.map(object=>[object]):[objectsOnBed];
  const objects=objectsOnBed.map(plate=>{
    const meshes=plate.parts.map(({name,mesh,material},i)=>`<object id="${plate.id-3+i}" type="model" name="${esc(name)}" pid="9" pindex="${material}">${mesh}</object>`);
    const components=plate.parts.map((_,i)=>`<component objectid="${plate.id-3+i}"/>`).join('');
    return meshes.join('')+`<object id="${plate.id}" type="model" name="${esc(plate.title)}"><components>${components}</components></object>`;
  });
  // Bambu Studio lays out 256 mm beds with a 20% gap between plates.
  const items=plates.flatMap((plate,i)=>plate.map(({id,position:[x,y]})=>`<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${307.2*i+x} ${y} 0"/>`));
  const model=`<model xmlns="${core}" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" unit="millimeter" xml:lang="en-US">
    <metadata name="Title">${esc(title)}</metadata>
    <metadata name="Application">BambuStudio-${studioVersion}</metadata>
    <metadata name="BambuStudio:3mfVersion">1</metadata>
    <resources><basematerials id="9">${materialNames.map((name,i)=>`<base name="${esc(name)}" displaycolor="${colors[i]}FF"/>`).join('')}</basematerials>
    ${objects.join('')}</resources><build>${items.join('')}</build></model>`;
  const assignmentsXML=objectsOnBed.map(plate=>`<object id="${plate.id}"><metadata key="name" value="${esc(plate.title)}"/>
    <metadata key="extruder" value="${assignments[plate.parts[0].material]}"/>
    ${plate.parts.map(({name,material},i)=>`<part id="${plate.id-3+i}" subtype="normal_part"><metadata key="name" value="${esc(name)}"/><metadata key="extruder" value="${assignments[material]}"/></part>`).join('')}
    </object>`);
  const plateXML=plates.map((plate,i)=>`<plate><metadata key="plater_id" value="${i+1}"/>
    <metadata key="plater_name" value="${esc(plate.length===1?plate[0].title:title)}"/><metadata key="locked" value="false"/>
    ${plate.map(({id})=>`<model_instance><metadata key="object_id" value="${id}"/><metadata key="instance_id" value="0"/>
    <metadata key="identify_id" value="${id}"/></model_instance>`).join('')}</plate>`);
  const settings=`<config>${assignmentsXML.join('')}${plateXML.join('')}</config>`;
  const files={
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="'+modelType+'"/><Default Extension="config" ContentType="application/octet-stream"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="model" Target="/3D/3dmodel.model" Type="'+relationshipType+'"/></Relationships>',
    '3D/3dmodel.model':model,
    'Metadata/model_settings.config':settings,
    'Metadata/project_settings.config':projectSettings(slots)
  };
  const archive=zipSync(Object.fromEntries(Object.entries(files).map(([name,data])=>[name,strToU8(data)])),{level:3});
  return new Blob([archive],{type:'model/3mf'});
}
