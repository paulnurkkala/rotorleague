import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({viewport:{width:1120,height:700}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  await p.addInitScript(()=>{
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args)
        this.addEventListener('message',({data})=>{if(data.world)window.frameData=data})
      }
    }
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||5173))
  await p.waitForSelector('#training:enabled')
  await p.screenshot({path:'build/practice-home.jpg'})
  await p.selectOption('#map','1')
  await p.click('#training:enabled')
  await p.click('#goaliePractice:enabled')
  await p.screenshot({path:'build/drill-setup.jpg'})
  await p.click('#drillBack')
  await p.click('#goaliePractice')
  await p.check('#drillForm [value="3"]')
  await p.click('#drillStart')
  await p.waitForFunction(()=>window.frameData?.drill?.level===3&&frameData.world[324]===0)
  assert.equal(await p.evaluate(()=>frameData.world[329]),0)
  const name=await p.evaluate(()=>frameData.drill.name)
  await p.waitForFunction(()=>frameData.drill.stage===1)
  await p.screenshot({path:'build/drill-shot.jpg'})
  await p.keyboard.press('t')
  await p.waitForFunction(()=>!frameData.drill.stage&&frameData.world[0]<200)
  assert.equal(await p.evaluate(()=>frameData.drill.name),name)
  await p.keyboard.press('Escape')
  await p.waitForSelector('#repeatDrill:visible')
  assert.equal(await p.isVisible('#tuner'),false)
  await p.click('#repeatDrill')
  await p.waitForFunction(()=>frameData.drill.result)
  await p.screenshot({path:'build/drill-result.jpg'})
  await p.waitForFunction(()=>frameData.drill.round===2)
  assert.equal(await p.evaluate(()=>frameData.drill.stops+frameData.drill.goals),1)
  await p.keyboard.press('Escape')
  await p.click('#quit')
  await p.click('#start:enabled')
  await p.click('#soloContinue')
  await p.waitForFunction(()=>!frameData.drill&&frameData.world[329]===1)
  assert.deepEqual(errors,[])
  console.log('Goalie practice, real passes, retries, automatic progression and return to Foundry verified')
}finally{await browser.close()}
