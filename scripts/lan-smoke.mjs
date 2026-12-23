// Run against an empty test instance. Does not inject game state.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {countdown} from '../web/match.js'
const host='http://127.0.0.1:'+(process.env.PORT||5177)
const {urls}=await (await fetch(host+'/lan.json')).json()
const guest=process.env.GUEST_URL||urls[0]||host
const browser=await chromium.launch({channel:process.env.BROWSER||(process.platform==='win32'?'msedge':'chrome'),headless:true,args:['--enable-unsafe-swiftshader']})
const errors=[]
async function client(origin,name){
  const p=await browser.newPage({viewport:{width:960,height:620}})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        this.addEventListener('message',e=>{
          if(typeof e.data==='string')window.rosterData=JSON.parse(e.data)
          else window.state=new Float32Array(e.data)
        })
      }
    }
  })
  await p.goto(origin)
  await p.waitForSelector('#lan:enabled')
  await p.selectOption('#quality','fast')
  await p.click('#lan')
  if(name==='North'){
    await p.evaluate(()=>{
      const pad={id:'Xbox 360 Controller',mapping:'standard',index:0,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))}
      Object.defineProperty(navigator,'getGamepads',{value:()=>{
        if(window.blocked)throw new DOMException('Blocked','SecurityError')
        return window.unplugged?[]:[pad]
      }})
      window.blocked=true
    })
    await p.waitForFunction(()=>document.querySelector('#inputHint').textContent.includes('Chrome or Edge'))
    await p.evaluate(()=>window.blocked=false)
    await p.waitForSelector('#useWizard:visible')
    assert.match(await p.textContent('#inputHint'),/Keyboard is still active/)
    await p.click('#useWizard')
    await p.waitForSelector('#guide:visible')
    await p.keyboard.press('Escape')
    await p.click('#useXbox')
    await p.click('#save')
    await p.waitForFunction(()=>document.querySelector('#localInput').textContent.includes('Gamepad'))
  }
  await p.fill('#callsign',name)
  await p.click('#join')
  await p.waitForSelector('#roster:visible, #hud:visible')
  return p
}
try{
  const a=await client(host,'North')
  const b=await client(guest,'South')
  await a.waitForFunction(()=>rosterData.pilots.includes('South'))
  assert.match(await b.textContent('#blue'),/Gamepad/)
  assert.match(await a.textContent('#orange'),/Keyboard/)
  await a.evaluate(()=>window.unplugged=true)
  await b.waitForFunction(()=>rosterData.sources[0]==='Disconnected')
  await a.evaluate(()=>window.unplugged=false)
  await b.waitForFunction(()=>rosterData.sources[0]==='Gamepad')
  assert.equal(await a.evaluate(()=>rosterData.me),0)
  assert.equal(await b.evaluate(()=>rosterData.me),3)
  assert.equal(await b.isVisible('#kickoff'),false)
  assert.equal(await a.locator('.teams li').count(),6)
  await a.selectOption('#roomSize','2')
  await b.waitForFunction(()=>rosterData.teamSize===2)
  assert.equal(await b.locator('.teams li').count(),4)
  assert.equal(await b.isVisible('#sizePicker'),false)
  await a.screenshot({path:'build/lan-lobby.jpg'})
  await a.click('#kickoff')
  await Promise.all([a,b].map(p=>p.waitForSelector('#hud:visible')))
  await b.waitForFunction(i=>window.state?.[i]>0,countdown)
  assert.equal(await b.evaluate(()=>state[0]),0)
  assert.equal(await a.evaluate(()=>state[0]),0)
  await b.waitForFunction(()=>window.state?.[0]>12)
  const spawn=await b.evaluate(()=>state[62])
  assert.ok(spawn>0)
  await b.keyboard.down('w')
  await b.waitForFunction(x=>state[62]<x-2,spawn,{timeout:9000})
  await b.keyboard.up('w')
  await a.waitForFunction(x=>state[62]<x-2,spawn,{timeout:5000})
  await b.keyboard.down('Tab')
  await b.waitForSelector('#board .me')
  assert.equal(await b.locator('#board tbody tr').count(),4)
  assert.equal(await b.textContent('#board .me td:first-child'),'South')
  assert.equal(await b.textContent('#board tbody tr:first-child td:first-child'),'North')
  await b.screenshot({path:'build/lan-orange.jpg'})
  await b.keyboard.up('Tab')
  await b.keyboard.press('Escape')
  await b.waitForSelector('#pause:visible')
  const tick=await b.evaluate(()=>state[0])
  await b.waitForFunction(t=>state[0]>t+35,tick)
  await b.click('#resume')
  await a.close()
  await b.waitForFunction(()=>rosterData.captain===3&&rosterData.pilots[0]===null)
  const c=await client(host,'West')
  await c.waitForSelector('#hud:visible')
  await b.waitForFunction(()=>rosterData.pilots[0]==='West')
  assert.equal(await c.evaluate(()=>rosterData.me),0)
  await c.close()
  await b.keyboard.press('Escape')
  await b.click('#quit')
  await b.waitForSelector('#home:visible')
  await b.selectOption('#teamSize','2')
  await b.click('#start')
  await b.click('#soloContinue')
  await b.waitForSelector('#hud:visible')
  await b.waitForTimeout(400)
  await b.keyboard.press('Escape')
  await b.waitForSelector('#summary .me')
  assert.equal(await b.locator('#summary tbody tr').count(),4)
  assert.equal(await b.textContent('#summary .me td:first-child'),'YOU')
  assert.deepEqual(errors,[])
  console.log('LAN verified',host,guest,'team views, shared flight, pause, disconnect, late join and solo return')
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
