// Route two browsers to an isolated room. Only scoring positions are staged.
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {room} from './room.mjs'
import {createFlight} from '../public/flight.js'
import {countdown,goalHoldTicks,iced} from '../web/match.js'
const core=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('public/arena.wasm'))).exports
const match=room(core),s=match.world
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
const timer=setInterval(()=>match.step(performance.now()),12)
async function client(name){
  const p=await browser.newPage({viewport:{width:1024,height:680}})
  p.setDefaultTimeout(13000)
  p.on('pageerror',e=>errors.push(e.message))
  const flight=await createFlight()
  await p.routeWebSocket('**/room',ws=>{
    let seat
    const peer={bufferedAmount:0,send:m=>ws.send(typeof m==='string'?m:Buffer.from(m.buffer))}
    ws.onMessage(raw=>{
      const d=JSON.parse(raw)
      if(d.type==='join')seat=match.join(peer,name,flight,.33,3,'Keyboard')
      else match.message(seat,d,performance.now())
    })
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||5173))
  await p.selectOption('#quality','fast')
  await p.click('#lan:enabled')
  await p.fill('#callsign',name)
  await p.click('#join')
  await p.waitForSelector('#roster:visible')
  return p
}
async function waitUntil(check){
  for(let i=0;i<300;i++){
    if(check())return
    await new Promise(done=>setTimeout(done,40))
  }
  throw Error('Room did not reach expected phase')
}
try{
  const a=await client('North'),b=await client('South')
  await a.click('#kickoff')
  await waitUntil(()=>s[0]>820)
  async function goal(){
    // A staged close shot must not inherit a prior release from the wrong half.
    s[3]=-1
    s[iced]=0
    const start=performance.now()
    s.set([50.75,0,16,30,0,0],8)
    await Promise.all([a,b].map(async p=>{
      await p.waitForSelector('#replay:visible')
      assert.ok(performance.now()-start>=goalHoldTicks*4-80,'preserve the scoring beat before replay')
    }))
  }
  await goal()
  const tick=s[0]
  assert.equal(await b.isVisible('#replayToggle'),false)
  await b.keyboard.press('c')
  await b.keyboard.press('c')
  assert.match(await b.textContent('#camera'),/FPV/)
  await a.screenshot({path:'build/shared-replay.jpg'})
  await a.keyboard.press('Space')
  assert.equal(await a.isVisible('#replay'),false)
  assert.equal(await b.isVisible('#replay'),true)
  assert.equal(s[0],tick)
  await waitUntil(()=>s[countdown]>0)
  await b.waitForSelector('#replay',{state:'hidden'})
  await waitUntil(()=>s[0]>tick+820)
  s[0]=74800
  await waitUntil(()=>s[0]>=74900)
  s[0]=74999
  await goal()
  for(const p of [a,b])await p.waitForSelector('#pause:visible')
  assert.equal(match.phase,'results')
  assert.deepEqual(errors,[])
  console.log('Shared replay, FPV, local skip, synchronized kickoff and winning goal verified')
}finally{clearInterval(timer);await browser.close()}
