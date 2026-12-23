import {chromium} from 'playwright-core'
import {weaponCount,weaponOffset} from '../web/match.js'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Inject a clear shooting lane in this browser only. Actual flight,
// match scoring, timeline, restarts and input flow run unmodified.
const source=readFileSync('web/worker.js','utf8')+`
self.addEventListener('message',({data})=>{
  if(data.type!=='test-shot')return
  if(data.overtime){
    world[0]=74930;world[2]=world[1]
    recorder.reset()
  }
  for(let i=1;i<6;i++){
    world.set([-32,i*4,24,0,0,0],20+i*14)
    world[104+i]=950
  }
  for(const b of [${Array.from({length:weaponCount},(_,i)=>weaponOffset(i))}])world.set([-38,(b%5)*3,37,0,0,0,-1,0],b)
  world.set([15,0,16,0,0,0,1,0,0,0,1],20)
  world[3]=0;world[104]=world[116]=world[respawn]=0
  input.tilt=0
  flight.reset()
})
`
const {outputFiles}=await build({stdin:{contents:source,resolveDir:'web'},bundle:true,write:false,format:'esm',target:'es2022'})
const browser=await chromium.launch({channel:process.env.BROWSER||(process.platform==='win32'?'msedge':'chrome'),headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1200,height:750}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/worker.js',route=>route.fulfill({contentType:'text/javascript',body:outputFiles[0].text}))
  await page.addInitScript(()=>{
    window.pad={id:'Xbox 360 Controller',index:0,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:16},()=>({value:0}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args)
        window.host=this
        this.addEventListener('message',({data})=>{if(data.world)window.snapshot=data.world})
      }
    }
  })
  const fire=overtime=>page.evaluate(overtime=>host.postMessage({type:'test-shot',overtime}),overtime)
  const button=(id,value)=>page.evaluate(([i,v])=>pad.buttons[i].value=v,[id,value])
  await page.goto('http://127.0.0.1:'+(process.env.PORT||5173))
  await page.click('#controls:enabled')
  await page.click('#padTab')
  await page.click('#xbox')
  await page.click('#save')
  await page.click('#start:enabled')
  await page.click('#soloContinue')
  await page.waitForFunction(()=>snapshot[0]>=440)
  await fire(false)
  await page.waitForSelector('#replay:visible',{timeout:9000})
  await button(9,1)
  await page.waitForFunction(()=>document.getElementById('replayToggle').textContent==='Play')
  await button(9,0)
  assert.equal(await page.textContent('#replayName'),'YOU')
  const stopped=await page.evaluate(()=>snapshot[0])
  const seek=n=>page.evaluate(n=>{
    const el=document.getElementById('seek')
    el.value=n;el.dispatchEvent(new Event('input'))
  },n)
  await seek(635)
  await page.waitForTimeout(250)
  await page.screenshot({path:'build/replay.jpg'})
  await button(3,1)
  await page.waitForFunction(()=>document.getElementById('camera').textContent.includes('Goal cam'))
  await button(3,0)
  await seek(844)
  await page.waitForTimeout(250)
  await page.screenshot({path:'build/goal.jpg'})
  await page.keyboard.press('c')
  assert.match(await page.textContent('#camera'),/FPV/)
  assert.equal(await page.evaluate(()=>snapshot[0]),stopped)
  await button(7,1)
  await page.waitForFunction(t=>snapshot[0]>t&&snapshot[4]===0,stopped)
  await button(7,0)
  await page.keyboard.press('Escape')
  await page.click('#watch')
  await page.keyboard.press('Space')
  await page.waitForSelector('#pause:visible')
  assert.equal(await page.locator('#clips option').count(),1)
  await page.click('#resume')
  await fire(true)
  await page.waitForSelector('#replay:visible',{timeout:9000})
  await page.waitForSelector('#pause:visible',{timeout:13000})
  assert.equal(await page.textContent('#resume'),'Rematch')
  assert.equal(await page.locator('#clips option').count(),2)
  await page.screenshot({path:'build/end.jpg'})
  await button(9,1)
  await page.waitForFunction(()=>snapshot[0]>0&&snapshot[0]<500&&snapshot[1]===0&&snapshot[2]===0)
  await button(9,0)
  assert.equal(await page.locator('#clips option').count(),0)
  await page.keyboard.press('Escape')
  await page.uncheck('#autoReplay')
  await page.click('#resume')
  await fire(false)
  await page.waitForFunction(()=>snapshot[1]===1&&snapshot[4]===0,null,{timeout:9000})
  assert.equal(await page.locator('#replay').isVisible(),false)
  assert.equal(await page.locator('#clips option').count(),1)
  assert.deepEqual(errors,[])
  console.log('Goal replay, three camera angles, pause, overtime, rematch and opt-out passed.')
}finally{await browser.close()}
