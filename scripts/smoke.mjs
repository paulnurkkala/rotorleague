import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({viewport:{width:1440,height:900}})
  await p.addInitScript(()=>{
    const radio={id:'Virtual AETR test',axes:[0,0,-.12,0],buttons:[{value:0}]}
    Object.defineProperty(navigator,'getGamepads',{value:()=>sessionStorage.unplugged?[]:[radio]})
    window.disconnectRadio=()=>{
      sessionStorage.unplugged='true'
      window.dispatchEvent(new Event('gamepaddisconnected'))
    }
    window.simRadio=radio
  })
  const errors=[]
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('pageerror',err=>errors.push(err.message))
  await p.goto('http://127.0.0.1:'+(process.env.PORT||5173))
  try{
    await p.waitForSelector('#start:enabled',{timeout:20000})
    await p.evaluate(()=>document.fonts.ready)
    await p.screenshot({path:'build/home.jpg'})
    await p.click('#controls')
    await p.click('#padTab')
    await p.click('#keysTab')
    await p.click('#save')
    await p.click('#start')
    await p.keyboard.down('w')
    await p.waitForTimeout(1800)
    await p.screenshot({path:'build/flight.jpg'})
    await p.keyboard.up('w')
    await p.keyboard.press('Escape')
    await p.waitForSelector('#resume:visible',{timeout:3000})
    await p.click('#resume')
    await p.keyboard.press('r')
    await p.keyboard.press('Escape')
    await p.click('#quit')
    await p.waitForSelector('#start:enabled')
    await p.click('#controls')
    await p.click('#padTab')
    await p.click('#save')
    await p.waitForSelector('#start:enabled')
    assert.equal(await p.textContent('#source'),'USB RADIO')
    await p.click('#start')
    await p.evaluate(()=>{window.simRadio.axes[1]=-.14;window.simRadio.buttons[0].value=1})
    await p.waitForTimeout(300)
    await p.evaluate(()=>window.disconnectRadio())
    await p.waitForSelector('#resume:visible',{timeout:5000})
    await p.reload()
    await p.waitForSelector('#start:enabled')
    await p.click('#start')
    assert.match(await p.textContent('#notice'),/disconnected/)
  }finally{console.log('Browser errors',errors)}
  assert.deepEqual(errors,[])
}finally{await browser.close()}
