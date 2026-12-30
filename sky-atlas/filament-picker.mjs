import catalogData from './bambu-filaments.json';
import {filamentFinishes,filamentFinish,finishLabel} from './filament-finish.mjs';

const parts=['body','chart','map'];
const partNames={body:'Card body',chart:'Chart',map:'Map'};
const storeKey='gibbous.filaments.v1';
const materialOrder=['PLA Basic','PLA Matte','PETG HF','PETG Basic','PLA Silk+','PLA Silk','PLA Tough+'];
const rank=material=>{const index=materialOrder.indexOf(material);return index<0?materialOrder.length:index;};
const catalog=catalogData.filaments.slice().sort((a,b)=>
  rank(a.material)-rank(b.material)||a.material.localeCompare(b.material)||a.name.localeCompare(b.name));
const validColor=color=>typeof color==='string' && /^#[0-9a-f]{6}$/i.test(color);
const validFilament=filament=>filament && typeof filament.id==='string' && typeof filament.name==='string'
  && typeof filament.brand==='string' && typeof filament.material==='string' && validColor(filament.hex);

function readStorage(){
  try{return JSON.parse(localStorage.getItem(storeKey)||'{}')??{};}
  catch{return {};}
}

export function createFilamentPicker(onChange) {
  const el=id=>document.getElementById(id);
  const dialog=el('filamentDialog'), results=el('filamentResults'), search=el('filamentSearch');
  const material=el('filamentMaterial'), saveChoice=el('saveBambuFilament');
  const tabs=[...dialog.querySelectorAll('[data-filament-mode]')];
  const stored=readStorage();
  let saved=Array.isArray(stored.saved)?stored.saved.filter(validFilament):[];
  const assigned=Object.fromEntries(parts.map(part=>{
    const existing=stored.assigned?.[part];
    return [part,validFilament(existing)?existing:
      {hex:validColor(existing?.hex)?existing.hex:el(part+'Color').value.toUpperCase()}];
  }));
  let activePart, mode='bambu', editingId;
  let stock=[], stockMessage='', stockRequest;
  async function loadStock(){
    stockRequest?.abort();
    const controller=new AbortController();
    stockRequest=controller;
    stock=[];
    stockMessage='Loading Filament Hub…';
    renderLibrary();
    const timeout=setTimeout(()=>controller.abort(),5000);
    try{
      const response=await fetch('http://127.0.0.1:4789/api/v1/spools?available=1',{
        signal:controller.signal,cache:'no-store',credentials:'omit'
      });
      if(!response.ok)throw new Error('Inventory unavailable');
      const data=await response.json();
      if(stockRequest!==controller)return;
      stock=data.spools.filter(validFilament).map(({id,name,brand,material,hex,finish,finishIntensity,sku,remaining,totalRemaining,rollCount,location})=>
        ({id,name,brand,material,hex,finish,finishIntensity,sku,remaining:totalRemaining??remaining,rollCount,location,source:'hub'}));
      stockMessage='Add a spool with filament remaining in Filament Hub.';
    }catch{
      if(stockRequest!==controller)return;
      stockMessage='Start Filament Hub and allow this site in Integrations, then select this tab again.';
    }finally{
      clearTimeout(timeout);
    }
    if(mode==='hub')renderLibrary();
  }

  function persist(){
    try{localStorage.setItem(storeKey,JSON.stringify({saved,assigned}));}
    catch{/* Current selections remain available in this session. */}
  }
  function palette(){
    return Object.fromEntries(parts.map(part=>[part,assigned[part].hex.toUpperCase()]));
  }
  function selections(){
    return Object.fromEntries(parts.map(part=>[part,{...assigned[part],finish:filamentFinish(assigned[part])}]));
  }
  function updatePart(part){
    const filament=assigned[part];
    el(part+'Color').value=filament.hex;
    el(part+'Hex').textContent=filament.hex.toUpperCase();
    el(part+'FilamentName').textContent=filament.name||'Choose filament';
    el(part+'FilamentDetails').textContent=filament.name
      ? [filament.brand,filament.material,finishLabel(filament)].filter(Boolean).join(' · ')
      : 'Bambu or custom';
    el(part+'Filament').title=filament.name?[filament.brand,filament.material,filament.name,filament.sku,finishLabel(filament)].filter(Boolean).join(' · '):'Choose a named filament';
  }
  function assign(part,filament){
    assigned[part]={...filament,hex:filament.hex.toUpperCase()};
    updatePart(part);
    persist();
    onChange(palette(),selections());
  }
  function save(filament){
    const index=saved.findIndex(item=>item.id===filament.id);
    if(index>=0)saved[index]=filament;
    else saved.push(filament);
    persist();
  }
  function use(filament){
    if(mode==='bambu' && saveChoice.checked)save(filament);
    assign(activePart,filament);
    dialog.close();
  }
  function renderLibrary(){
    const term=search.value.trim().toLowerCase();
    const source=mode==='hub'?stock:mode==='saved'?saved:catalog;
    const matches=source.filter(filament=>{
      const haystack=[filament.name,filament.material,filament.brand,filament.sku,filament.hex,filament.location,finishLabel(filament)].join(' ').toLowerCase();
      return (mode!=='bambu'||!material.value||filament.material===material.value)
        && term.split(/\s+/).every(word=>haystack.includes(word));
    });
    el('filamentCount').textContent=matches.length+' '+(matches.length===1?'filament':'filaments');
    results.replaceChildren();
    if(!matches.length){
      const empty=document.createElement('p');
      empty.className='filament-empty';
      empty.textContent=mode==='hub'&&!stock.length?stockMessage:mode==='saved'&&!saved.length?'Save a Bambu color or add a custom filament to build your library.':'No matching filaments.';
      results.append(empty);
      return;
    }
    for(const filament of matches){
      const item=document.createElement('div');
      item.className='filament-result';
      const button=document.createElement('button');
      button.type='button';
      button.className='filament-swatch';
      button.setAttribute('aria-pressed',String(assigned[activePart]?.id===filament.id));
      const chip=document.createElement('span');
      chip.className='filament-chip';
      chip.style.backgroundColor=filament.hex;
      chip.setAttribute('aria-hidden','true');
      const text=document.createElement('span');
      text.className='filament-swatch-text';
      const name=document.createElement('strong');
      name.textContent=filament.name;
      const detail=document.createElement('small');
      detail.textContent=(mode!=='bambu'?filament.brand+' · ':'')+filament.material+' · '+finishLabel(filament);
      const code=document.createElement('code');
      code.textContent=filament.sku?filament.sku+' · '+filament.hex:filament.hex;
      if(mode==='hub')code.textContent=filament.remaining+' g · '+(filament.rollCount>1?filament.rollCount+' rolls · ':'')+
        (filament.location?filament.location+' · ':'')+filament.hex;
      text.append(name,detail,code);
      button.append(chip,text);
      button.onclick=()=>use(filament);
      item.append(button);
      if(mode==='saved'){
        if(filament.source==='custom'){
          const edit=document.createElement('button');
          edit.type='button';
          edit.className='filament-remove';
          edit.textContent='Edit';
          edit.setAttribute('aria-label','Edit '+filament.name);
          edit.onclick=()=>{
            editingId=filament.id;
            el('customFilamentBrand').value=filament.brand;
            el('customFilamentMaterial').value=filament.material;
            el('customFilamentNameInput').value=filament.name;
            el('customFilamentColor').value=filament.hex;
            el('customFilamentHex').textContent=filament.hex;
            el('customFilamentFinish').value=filamentFinish(filament);
            setMode('custom');
          };
          item.append(edit);
        }
        const remove=document.createElement('button');
        remove.type='button';
        remove.className='filament-remove';
        remove.textContent='Remove';
        remove.setAttribute('aria-label','Remove '+filament.name+' from My filaments');
        remove.onclick=()=>{
          saved=saved.filter(candidate=>candidate.id!==filament.id);
          persist();
          renderLibrary();
        };
        item.append(remove);
      }
      results.append(item);
    }
  }
  function setMode(next){
    mode=next;
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.filamentMode===mode)));
    el('filamentLibrary').hidden=mode==='custom';
    el('customFilamentForm').hidden=mode!=='custom';
    el('filamentMaterialFilter').hidden=mode!=='bambu';
    el('filamentSaveChoice').hidden=mode!=='bambu';
    if(mode==='hub')loadStock();
    else if(mode!=='custom')renderLibrary();
  }
  function open(part){
    activePart=part;
    editingId=undefined;
    el('filamentDialogPart').textContent=partNames[part];
    search.value='';
    material.value='';
    saveChoice.checked=false;
    el('customFilamentNameInput').value='';
    el('customFilamentNameInput').setCustomValidity('');
    el('customFilamentColor').value=assigned[part].hex;
    el('customFilamentHex').textContent=assigned[part].hex;
    el('customFilamentFinish').value=filamentFinish(assigned[part]);
    const selected=assigned[part];
    if(selected.source==='bambu')material.value=selected.material;
    setMode(selected.source==='hub'?'hub':selected.source==='custom'?'saved':'bambu');
    dialog.showModal();
  }
  for(const [value,finish] of Object.entries(filamentFinishes))
    el('customFilamentFinish').add(new Option(finish.label,value));
  for(const type of [...new Set(catalog.map(filament=>filament.material))])
    material.add(new Option(type,type));
  for(const part of parts){
    updatePart(part);
    el(part+'Color').oninput=()=>assign(part,{hex:el(part+'Color').value});
    el(part+'Filament').onclick=()=>open(part);
  }
  tabs.forEach(tab=>tab.onclick=()=>{
    search.value='';
    if(tab.dataset.filamentMode==='custom'){editingId=undefined;el('customFilamentNameInput').value='';}
    setMode(tab.dataset.filamentMode);
  });
  search.oninput=renderLibrary;
  material.onchange=renderLibrary;
  el('closeFilamentDialog').onclick=()=>dialog.close();
  el('customFilamentColor').oninput=()=>{
    el('customFilamentHex').textContent=el('customFilamentColor').value.toUpperCase();
  };
  el('customFilamentNameInput').oninput=()=>el('customFilamentNameInput').setCustomValidity('');
  el('customFilamentForm').onsubmit=event=>{
    event.preventDefault();
    const nameInput=el('customFilamentNameInput'), name=nameInput.value.trim();
    if(!name){nameInput.setCustomValidity('Enter a color name.');nameInput.reportValidity();return;}
    const filament={
      id:editingId??'custom-'+crypto.randomUUID(),source:'custom',
      brand:el('customFilamentBrand').value.trim()||'Generic',
      material:el('customFilamentMaterial').value.trim()||'PLA',
      name,hex:el('customFilamentColor').value.toUpperCase(),finish:el('customFilamentFinish').value
    };
    save(filament);
    if(editingId){
      for(const part of parts){
        if(assigned[part].id===editingId && part!==activePart)assign(part,filament);
      }
    }
    use(filament);
  };
  function setMapEnabled(enabled,magnet=false){
    partNames.map=magnet?'Artwork':'Map';
    el('mapLabel').textContent=partNames.map;
    el('mapFilament').setAttribute('aria-label','Choose '+partNames.map.toLowerCase()+' filament');
    el('mapColor').disabled=!enabled;
    el('mapFilament').disabled=!enabled;
  }
  return {palette,selections,setMapEnabled};
}
