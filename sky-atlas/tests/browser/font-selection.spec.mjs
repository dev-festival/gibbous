import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {unzipSync,strFromU8} from 'fflate';

test('all local font choices appear in the print model and embedded PDF',async({page},info)=>{
  await page.route('https://api.maptiler.com/**',route=>route.abort());
  await page.goto('/');
  await page.getByRole('button',{name:'Open controls',exact:true}).click();
  await expect(page.locator('#sheets > svg').first()).toBeVisible();
  await page.getByLabel('Title',{exact:true}).fill('Our First Day');
  await page.getByRole('textbox',{name:'Subtitle (120 characters)'}).fill('Since 1987 & always');
  await page.getByLabel('Include location map in PDF and 3MF').uncheck();
  await page.getByRole('button',{name:'Generate report'}).click();
  await page.getByRole('button',{name:'3D print',exact:true}).click();
  const canvas=page.locator('#modelCanvas canvas');
  await expect(canvas).toBeVisible({timeout:30000});
  await expect(page.locator('#modelStatus')).toBeEmpty();
  await page.getByRole('button',{name:'Front',exact:true}).click();
  let previous,previousMesh;
  for(const [choice,family,file] of [
    ['sans','InterPrint','Inter-Regular'],
    ['gibbous','GibbousPrint','GibbousSans-Regular'],
    ['script','SkyAtlasScriptPrint','SkyAtlasScript-Regular'],
    ['serif','LibreBaskervillePrint','LibreBaskerville-Regular'],
    ['mono','SpaceMonoPrint','SpaceMono-Regular']
  ]){
    await page.getByLabel('Typeface',{exact:true}).selectOption(choice);
    await expect(page.locator('#sheets [data-custom-title]').first()).toHaveAttribute('font-family',family);
    await expect(page.locator('#modelStatus')).toBeEmpty({timeout:30000});
    const screenshot=await canvas.screenshot({path:info.outputPath(choice+'-print.png')});
    if(previous)expect(screenshot.equals(previous)).toBe(false);
    previous=screenshot;
    const pendingMesh=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download card 3MF'}).click();
    const meshFile=await pendingMesh;
    const model=strFromU8(unzipSync(readFileSync(await meshFile.path()))['3D/3dmodel.model']);
    const chart=model.match(/<object[^>]*name="Sky Atlas"[^>]*>([\s\S]*?)<\/object>/)[1];
    if(previousMesh)expect(chart).not.toBe(previousMesh);
    previousMesh=chart;
    const edges=new Map();
    for(const [,a,b,c] of chart.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)){
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        const key=Number(u)<Number(v)?u+'/'+v:v+'/'+u;
        const edge=edges.get(key)??[0,0];
        edge[0]++;
        edge[1]+=Number(u)<Number(v)?1:-1;
        edges.set(key,edge);
      }
    }
    expect(edges.size).toBeGreaterThan(0);
    expect([...edges.values()].filter(([count,balance])=>count!==2||balance!==0).length,choice).toBe(0);
    const pending=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download PDF'}).click();
    const download=await pending;
    const pdfPath=info.outputPath(choice+'.pdf');
    await download.saveAs(pdfPath);
    const pdf=readFileSync(pdfPath).toString('latin1');
    const fontNames=pdf.match(/\/BaseFont\s*\/[^\s]+/g)??[];
    expect(fontNames.some(name=>name.includes(family)||name.includes(file)),fontNames.join(', ')).toBe(true);
    execFileSync('pdftoppm',['-png','-f','1','-l','1','-r','90',pdfPath,info.outputPath(choice+'-page')]);
  }
});
