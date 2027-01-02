import {test,expect} from '@playwright/test';
import {tuneDateTime} from './date-time.mjs';
import {mkdirSync,readFileSync} from 'node:fs';
import {unzipSync,strFromU8} from 'fflate';

const standFile=readFileSync(new URL('../../assets/Gibbous-Space-Toe-Stand-135mm.3mf',import.meta.url));
const standMesh=strFromU8(unzipSync(standFile)['3D/3dmodel.model']).match(/<mesh>[\s\S]*?<\/mesh>/)[0];

for(const tab of ['Calendar','Artist reference']){
  const artist=tab==='Artist reference';
  test(tab+' downloads an aligned leap-day card',async({page})=>{
    await page.goto('/',{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'Open controls',exact:true}).click();
    await tuneDateTime(page,'2004-02-29');
    await page.getByRole('button',{name:'Generate report'}).click();
    await expect(page.locator('#reportTitle')).toContainText('February 2004');

    await page.locator('#tabs').getByRole('button',{name:tab,exact:true}).click();
    if(artist){
      await page.getByRole('button',{name:'Card back',exact:true}).click();
      await expect(page.locator('#mapImage')).toBeVisible();
      await expect(page.locator('#mapColor')).toBeDisabled();
    }
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:artist?'Download card 3MF':'Download map card 3MF',exact:true}).click();
    const download=await downloadPromise;
    expect(download.suggestedFilename()).toContain('2004-02-29');
    mkdirSync('output/3mf',{recursive:true});
    const path='output/3mf/'+download.suggestedFilename();
    await download.saveAs(path);
    const files=unzipSync(readFileSync(path));
    const model=strFromU8(files['3D/3dmodel.model']);
    const settings=strFromU8(files['Metadata/model_settings.config']);
    expect(settings.match(/<plate>/g)).toHaveLength(3);
    expect(settings).toContain('key="plater_name" value="Gibbous print coupon"');
    expect(settings).toContain('key="plater_name" value="Gibbous.Space · 135 mm toe stand"');
    expect(model).toContain('<item objectid="8"');
    expect(model).toContain('<vertex x="76" y="44" z="2"/>');
    expect(settings.match(/key="extruder" value="[1234]"/g)).toHaveLength(artist?8:10);
    expect(settings).toContain('<part id="10" subtype="normal_part"><metadata key="name" value="Gibbous.Space · 135 mm toe stand"/><metadata key="extruder" value="'+(artist?3:4)+'"/>');
    expect(model).toContain('<item objectid="13" transform="1 0 0 0 1 0 0 0 1 742.4 119 0"/>');
    expect(model).toContain('<component objectid="10"/>');
    expect(model).toContain('name="Gibbous.Space · 135 mm toe stand" pid="9" pindex="'+(artist?2:3)+'">'+standMesh);
    expect(model).toContain('name="Clear PLA · Translucent" displaycolor="#E5EDEDFF"');
    const parts=[[1,'Card body',0,2],[artist?2:3,'Sky Atlas',0,2.6]];
    if(artist)expect(model).not.toContain('Event location');
    else parts.push([2,'Event location',0,.4]);
    for(const [i,name,low,high] of parts){
      const mesh=model.split('name="'+name+'" pid=')[1].split('</object>')[0];
      const heights=new Set([...mesh.matchAll(/<vertex [^>]+ z="([^"]+)"/g)].map(m=>+m[1]));
      expect([Math.min(...heights),Math.max(...heights)]).toEqual([low,high]);
      if(name==='Sky Atlas'){
        const back=[...mesh.matchAll(/<vertex x="[^"]+" y="([^"]+)" z="0"\/>/g)].map(m=>+m[1]);
        expect(Math.min(...back)).toBeCloseTo(25,0);
        if(artist)expect(Math.max(...back)).toBeGreaterThan(200);
        else expect(Math.max(...back)).toBeCloseTo(35,0);
      }
      if(name==='Event location'){
        const back=[...mesh.matchAll(/<vertex x="[^"]+" y="([^"]+)" z="0"\/>/g)].map(m=>+m[1]);
        expect(Math.min(...back)).toBeGreaterThan(35);
      }
      expect(model).toContain('<component objectid="'+i+'"/>');
      const edges=new Map();
      for(const [,a,b,c] of mesh.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)){
        for(const [u,v] of [[a,b],[b,c],[c,a]]){
          const key=u<v?u+'/'+v:v+'/'+u;
          const record=edges.get(key)??[0,0];
          record[0]++;record[1]+=u<v?1:-1;edges.set(key,record);
        }
      }
      expect([...edges.values()].filter(([count,sum])=>count!==2||sum!==0).length,name).toBe(0);
    }
  });
}

test('map-off 3MF retains the brand in the chart filament',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Open controls',exact:true}).click();
  await page.getByLabel('Include location map in PDF and 3MF').uncheck();
  await page.getByRole('button',{name:'Generate report'}).click();
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download card 3MF'}).click();
  const download=await pending;
  const files=unzipSync(readFileSync(await download.path()));
  const model=strFromU8(files['3D/3dmodel.model']);
  expect(model).not.toContain('Event location');
  expect(model).toContain('Card body');
  expect(model).toContain('Sky Atlas');
  expect(model.split('name="Sky Atlas" pid=')[1].split('</object>')[0]).toContain('z="0.4"');
  expect(model.match(/<component objectid=/g)).toHaveLength(5);
  expect(model.match(/<item objectid=/g)).toHaveLength(3);
  expect(model).toContain(standMesh);
  const project=JSON.parse(strFromU8(files['Metadata/project_settings.config']));
  expect(project.filament_colour).toHaveLength(3);
  expect(project.filament_colour.at(-1)).toBe('#E5EDED');
  expect(project.filament_settings_id.at(-1)).toBe('Generic PLA');
});

test('standalone coupon retains a single plate',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Open controls',exact:true}).click();
  await page.getByLabel('Include location map in PDF and 3MF').uncheck();
  await page.getByRole('button',{name:'Generate report'}).click();
  await page.getByRole('button',{name:'3D print',exact:true}).click();
  await page.getByLabel('Card layout').selectOption('coupon');
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download coupon 3MF'}).click();
  const download=await pending;
  const files=unzipSync(readFileSync(await download.path()));
  expect(strFromU8(files['Metadata/model_settings.config']).match(/<plate>/g)).toHaveLength(1);
  expect(strFromU8(files['3D/3dmodel.model'])).not.toContain('toe stand');
});

test('a personalized magnet set shares one plate and three filament slots',async({page})=>{
  await page.route('https://api.maptiler.com/**',route=>route.abort());
  await page.goto('/');
  await page.getByRole('button',{name:'Open controls',exact:true}).click();
  await tuneDateTime(page,'2004-02-29','23:59');
  await page.getByLabel('Title',{exact:true}).fill('Our first night');
  await page.getByLabel('Include location map in PDF and 3MF').uncheck();
  await page.getByRole('button',{name:'Generate report'}).click();
  await page.getByRole('button',{name:'3D print',exact:true}).click();
  const set=page.getByRole('button',{name:'Download all 3 magnets on one plate · 3MF'});
  await expect(set).toBeHidden();
  await page.getByLabel('Card layout').selectOption('atlas');
  await page.locator('#mapColor').fill('#6c998e');
  const pending=page.waitForEvent('download');
  await set.click();
  const download=await pending;
  expect(download.suggestedFilename()).toBe('Gibbous-2004-02-29-Magnet-Set.3mf');
  const files=unzipSync(readFileSync(await download.path()));
  const model=strFromU8(files['3D/3dmodel.model']);
  const settings=strFromU8(files['Metadata/model_settings.config']);
  const project=JSON.parse(strFromU8(files['Metadata/project_settings.config']));
  expect(settings.match(/<plate>/g)).toHaveLength(1);
  expect(settings.match(/<model_instance>/g)).toHaveLength(3);
  expect(model.match(/<item objectid=/g)).toHaveLength(3);
  expect(model.match(/<component objectid=/g)).toHaveLength(9);
  expect(project.filament_colour).toEqual(['#313C38','#6C998E','#F3EBD5']);
  for(const name of ['analemma','location','atlas']){
    expect(model).toContain('name="Gibbous '+name+' magnet"');
  }
  for(const [name,heights] of [['Artwork',[1.8,2.2]],['Lettering and markers',[2,2.6]]]){
    const meshes=model.split('name="'+name+'" pid=').slice(1);
    expect(meshes).toHaveLength(3);
    for(const mesh of meshes){
      const vertices=mesh.split('</mesh>')[0].matchAll(/<vertex [^>]+ z="([^"]+)"/g);
      expect(new Set(Array.from(vertices,m=>Number(m[1])))).toEqual(new Set(heights));
    }
  }
  for(const slot of [1,2,3]){
    const assigned=settings.match(new RegExp('<part [^>]+><metadata [^>]+/><metadata key="extruder" value="'+slot+'"/>','g'));
    expect(assigned).toHaveLength(3);
  }
});
