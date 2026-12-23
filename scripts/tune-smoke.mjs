import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {countdown,mapId} from '../web/match.js'
const browser=await chromium.launch({channel:process.env.BROWSER||(process.platform==='win32'?'msedge':'chrome'),headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args)
        this.addEventListener('message',({data})=>{
          if(data.world)window.frameData=data
          if(data.tuned)window.applied=data.tuned
        })
      }
    }
  })
  await page.goto('http://127.0.0.1:'+(process.env.PORT||5173))
  await page.waitForSelector('#testFlight:enabled')
  await page.screenshot({path:'build/flight-menu.jpg'})
  await page.click('#testFlight')
  await page.waitForFunction(()=>frameData.practice)
  await page.keyboard.press('Shift+Slash')
  await page.waitForSelector('#hotkeys:visible',{timeout:3000})
  await page.keyboard.press('Shift+Slash')
  assert.equal(await page.isVisible('#hotkeys'),false)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(()=>localStorage.getItem('rotor-fov')),'88')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.evaluate(()=>localStorage.getItem('rotor-fov')),'87')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>frameData.world[20]>-21)
  await page.keyboard.up('w')
  assert.equal(await page.evaluate(()=>frameData.world[7]),300)
  await page.screenshot({path:'build/test-flight.jpg'})
  const pause=async()=>{
    await page.keyboard.press('Escape')
    await page.waitForSelector('#tuner:visible')
  }
  await pause()
  await page.screenshot({path:'build/tuner.jpg'})
  await page.fill('#center0','800')
  await page.click('#applyTune')
  await page.waitForSelector('#tuneStatus.error')
  const settings={fov:103,center0:180,rates0:600,expo1:23,p0:59,i1:60,d2:2,mid:44,throttleExpo:15}
  for(const [id,value] of Object.entries(settings))await page.fill('#'+id,String(value))
  await page.click('#applyTune')
  await page.waitForSelector('#tuner',{state:'hidden',timeout:8000})
  assert.equal(await page.evaluate(()=>window.applied.mid),44)
  assert.equal(await page.evaluate(()=>frameData.practice),true)
  await page.reload()
  await page.click('#testFlight:enabled')
  await page.waitForFunction(()=>frameData.practice)
  await pause()
  for(const [id,value] of Object.entries(settings))assert.equal(await page.inputValue('#'+id),String(value))
  await page.click('#resetTune')
  assert.equal(await page.inputValue('#fov'),'87')
  assert.equal(await page.inputValue('#p0'),'64')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#tuner',{state:'hidden'})
  await pause()
  assert.equal(await page.inputValue('#fov'),'103')
  assert.equal(await page.inputValue('#p0'),'59')
  await page.click('#exitFlight')
  await page.click('#start:enabled')
  assert.equal(await page.inputValue('#solo input:checked'),'0')
  await page.check('#solo input[value="1"]')
  await page.keyboard.press('Escape')
  assert.equal(await page.inputValue('#map'),'0')
  await page.click('#start')
  assert.equal(await page.inputValue('#solo input:checked'),'0')
  await page.check('#solo input[value="1"]')
  await page.screenshot({path:'build/solo.jpg'})
  await page.click('#soloContinue')
  await page.waitForFunction(i=>frameData.world[i]>250&&frameData.world[i]<500,countdown)
  assert.equal(await page.evaluate(i=>frameData.world[i],mapId),1)
  assert.equal(await page.evaluate(()=>localStorage.getItem('rotor-map')),'1')
  await page.screenshot({path:'build/countdown.jpg'})
  assert.equal(await page.evaluate(()=>frameData.world[0]),0)
  await page.waitForFunction(()=>frameData.world[0]>5)
  assert.deepEqual(errors,[])
  console.log('Test Flight, tune validation, apply, reload, discard and solo countdown passed.')
}finally{await browser.close()}
