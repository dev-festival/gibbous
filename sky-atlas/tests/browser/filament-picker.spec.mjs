import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {unzipSync,strFromU8} from 'fflate';

test('selects official Bambu colors and reusable custom filament spools',async({page},info)=>{
  await page.route('https://api.maptiler.com/**',route=>route.abort());
  await page.goto('/');
  await page.getByRole('button',{name:'Open controls',exact:true}).click();
  await expect(page.locator('#sheets > svg').first()).toBeVisible();
  await page.getByRole('button',{name:'3D print',exact:true}).click();
  const canvas=page.locator('#modelCanvas canvas');
  await expect(canvas).toBeVisible({timeout:30000});
  await expect(page.locator('#modelStatus')).toBeEmpty();
  const original=await canvas.screenshot();

  const dialog=page.getByRole('dialog',{name:'Choose filament'});
  await page.getByRole('button',{name:'Choose card body filament'}).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Filament type').selectOption('PLA Basic');
  await dialog.getByLabel('Search colors').fill('Jade White');
  await dialog.getByLabel('Save chosen filament to My filaments').check();
  await dialog.getByRole('button',{name:/Jade White.*PLA Basic/}).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#bodyColor')).toHaveValue('#FFFFFF'.toLowerCase());
  await expect(page.locator('#bodyFilamentName')).toHaveText('Jade White');
  expect((await canvas.screenshot()).equals(original)).toBe(false);
  await page.getByRole('button',{name:'Choose chart filament'}).click();
  await dialog.getByRole('button',{name:'My filaments',exact:true}).click();
  await dialog.getByRole('button',{name:/Jade White.*Bambu Lab/}).click();
  await expect(page.locator('#chartFilamentName')).toHaveText('Jade White');

  await page.getByRole('button',{name:'Choose map filament'}).click();
  await dialog.getByRole('button',{name:'Add custom',exact:true}).click();
  await dialog.getByLabel('Brand',{exact:true}).fill('Generic');
  await dialog.getByLabel('Material / type').fill('PLA+');
  await dialog.getByLabel('Color name').fill('Forest & Pine');
  await dialog.getByRole('combobox',{name:'Finish',exact:true}).selectOption('silk');
  await dialog.getByLabel('Swatch').fill('#24684c');
  await dialog.getByRole('button',{name:'Save and use filament'}).click();
  await expect(page.locator('#mapColor')).toHaveValue('#24684c');
  await expect(page.locator('#mapFilamentName')).toHaveText('Forest & Pine');
  await expect(page.locator('#mapFilamentDetails')).toContainText('Silk');

  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download map card 3MF'}).click();
  const download=await pending;
  const files=unzipSync(readFileSync(await download.path()));
  const model=strFromU8(files['3D/3dmodel.model']);
  const project=JSON.parse(strFromU8(files['Metadata/project_settings.config']));
  expect(project.filament_colour).toEqual(['#FFFFFF','#24684C','#E5EDED']);
  expect(project.filament_settings_id).toEqual(['Bambu PLA Basic @BBL X1C','Generic PLA Silk','Generic PLA']);
  const settings=strFromU8(files['Metadata/model_settings.config']);
  expect(settings.match(/value="Sky Atlas"\/><metadata key="extruder" value="1"/g)).toHaveLength(2);
  expect(model).toContain('name="Card body · Bambu Lab · PLA Basic · Jade White · 10100" displaycolor="#FFFFFFFF"');
  expect(model).toContain('name="Event location · Generic · PLA+ · Forest &amp; Pine · Silk" displaycolor="#24684CFF"');

  await page.reload();
  await page.getByRole('button',{name:'Open controls',exact:true}).click();
  await expect(page.locator('#mapFilamentName')).toHaveText('Forest & Pine');
  await expect(page.locator('#mapFilamentDetails')).toContainText('Silk');
  await expect(page.locator('#bodyFilamentName')).toHaveText('Jade White');
  await page.getByRole('button',{name:'Choose chart filament'}).click();
  await dialog.getByRole('button',{name:'My filaments',exact:true}).click();
  await expect(dialog.getByRole('button',{name:/Jade White.*Bambu Lab/})).toBeVisible();
  await dialog.screenshot({path:info.outputPath('saved-filaments.png')});
  await dialog.getByRole('button',{name:/Forest & Pine.*Generic/}).click();
  await expect(page.locator('#chartColor')).toHaveValue('#24684c');
  await expect(page.locator('#chartFilamentDetails')).toContainText('Silk');

  await page.getByRole('button',{name:'Choose chart filament'}).click();
  await dialog.getByRole('button',{name:'Edit Forest & Pine',exact:true}).click();
  await expect(dialog.getByRole('combobox',{name:'Finish',exact:true})).toHaveValue('silk');
  await dialog.getByRole('combobox',{name:'Finish',exact:true}).selectOption('matte');
  await dialog.getByRole('button',{name:'Save and use filament'}).click();
  await expect(page.locator('#chartFilamentDetails')).toContainText('Matte');
  await expect(page.locator('#mapFilamentDetails')).toContainText('Matte');

  await page.locator('#chartColor').fill('#112233');
  await expect(page.locator('#chartFilamentName')).toHaveText('Choose filament');
  await expect(page.locator('#chartHex')).toHaveText('#112233');
});


test('Bambu Basic, Matte and Silk reflect differently at the same RGB without a mesh rebuild',async({page},info)=>{
  await page.route('https://api.maptiler.com/**',route=>route.abort());
  await page.goto('/');
  await page.getByRole('button',{name:'Open controls',exact:true}).click();
  await expect(page.locator('#sheets > svg').first()).toBeVisible();
  await page.getByRole('button',{name:'3D print',exact:true}).click();
  const canvas=page.locator('#modelCanvas canvas');
  await expect(canvas).toBeVisible({timeout:30000});
  await expect(page.locator('#modelStatus')).toBeEmpty();
  await page.evaluate(()=>{
    window.finishMessages=[];
    const status=document.getElementById('modelStatus');
    new MutationObserver(()=>{if(status.textContent)window.finishMessages.push(status.textContent);})
      .observe(status,{childList:true,subtree:true,characterData:true});
  });
  const dialog=page.getByRole('dialog',{name:'Choose filament'});
  let previous;
  for(const [family,name,finish] of [
    ['PLA Basic','Jade White','satin'],
    ['PLA Matte','Ivory White','matte'],
    ['PLA Silk+','White','silk']
  ]){
    await page.getByRole('button',{name:'Choose card body filament'}).click();
    await dialog.getByLabel('Filament type').selectOption(family);
    await dialog.getByLabel('Search colors').fill(name);
    await dialog.getByRole('button',{name:new RegExp('^'+name+' '+family.replace('+','\\+'))}).click();
    await expect(page.locator('#bodyColor')).toHaveValue('#ffffff');
    await expect(page.locator('#bodyFilamentDetails')).toContainText(new RegExp(finish,'i'));
    const current=await canvas.screenshot({path:info.outputPath(finish+'.png')});
    if(previous)expect(current.equals(previous)).toBe(false);
    previous=current;
  }
  await page.getByRole('button',{name:'Choose card body filament'}).click();
  await dialog.getByRole('button',{name:'Add custom',exact:true}).click();
  await dialog.getByLabel('Color name').fill('Slate Blue');
  await dialog.getByLabel('Swatch').fill('#365c85');
  await dialog.getByRole('combobox',{name:'Finish',exact:true}).selectOption('satin');
  await dialog.getByRole('button',{name:'Save and use filament'}).click();
  let colored=await canvas.screenshot({path:info.outputPath('blue-satin.png')});
  for(const finish of ['matte','silk']){
    await page.getByRole('button',{name:'Choose card body filament'}).click();
    await dialog.getByRole('button',{name:'Edit Slate Blue',exact:true}).click();
    await dialog.getByRole('combobox',{name:'Finish',exact:true}).selectOption(finish);
    await dialog.getByRole('button',{name:'Save and use filament'}).click();
    await expect(page.locator('#bodyColor')).toHaveValue('#365c85');
    const current=await canvas.screenshot({path:info.outputPath('blue-'+finish+'.png')});
    expect(current.equals(colored)).toBe(false);
    colored=current;
  }
  expect(await page.evaluate(()=>window.finishMessages)).toEqual([]);
});
