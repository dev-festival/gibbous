import {expect} from '@playwright/test';

export async function tuneDateTime(page, date, time, {skipped=false}={}){
  const open=page.locator('#openControls');
  const trayOpen=await open.getAttribute('aria-expanded')==='true';
  if(trayOpen)await page.getByRole('button',{name:'Close controls'}).click();
  const values={};
  if(date){
    const [year,month,day]=date.split('-').map(Number);
    Object.assign(values,{'Year':year,'Month':month,'Day':day});
  }
  if(time){
    const [hour,minute]=time.split(':').map(Number);
    values['Local time']=hour*60+minute;
  }
  for(const [name,value] of Object.entries(values)){
    const slider=page.getByRole('slider',{name,exact:true});
    await slider.evaluate((element,value)=>{
      const min=Number(element.getAttribute('aria-valuemin'));
      const max=Number(element.getAttribute('aria-valuemax'));
      const width=element.querySelector('.tuner-track').offsetWidth;
      element.scrollLeft=(value-min)*width/(max-min);
    },value);
    await expect(slider).toHaveAttribute('aria-valuenow',String(value));
  }
  if(skipped)await expect(page.locator('#tuningStatus')).toContainText('skipped');
  else{
    if(date)await expect(page.locator('#date')).toHaveValue(date);
    if(time)await expect(page.locator('#time')).toHaveValue(time);
  }
  if(trayOpen)await open.click();
}
