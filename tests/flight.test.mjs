import {createFlight} from '../public/flight.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
test('7-inch Betaflight SITL arms, hovers, tips forward and respects governor',async()=>{
  const f=await createFlight()
  assert.equal(f.fc.armed,true)
  const p=new Float32Array(14)
  p[2]=20
  const sticks={roll:0,pitch:0,yaw:0,throttle:0,tilt:Math.PI/6}
  for(let i=0;i<750;i++)f.advance(p,sticks)
  assert.ok(Math.abs(p[2]-20)<2)
  assert.ok(Math.abs(p[8]-.5)<.02)
  assert.equal(f.params.mass,1.2)
  sticks.pitch=1
  for(let i=0;i<500;i++)f.advance(p,sticks)
  assert.ok(p[3]>6)
  sticks.radio=true
  sticks.pitch=0
  sticks.throttle=1
  p[13]=1
  for(let i=0;i<500;i++){
    f.advance(p,sticks)
    const rpm=f.body.motorOmega.reduce((a,v)=>a+v,0)*30/(4*Math.PI)
    assert.ok(rpm<=13020)
    if(i===499)assert.ok(rpm>12800)
  }
  assert.ok(f.params.mass>1.34)
  assert.ok(p.every(Number.isFinite))
  f.advance(p,{radio:true,roll:-1,pitch:.5,throttle:.4,yaw:1,tilt:0,hold:true,recover:true})
  assert.deepEqual([...f.fc.rc.slice(0,8)],[1000,1750,1400,2000,1800,2000,2000,1000])
  f.reset()
  p.fill(0)
  p[2]=20
  const pad={radio:true,assisted:true,roll:0,pitch:0,yaw:0,throttle:.5,tilt:0}
  for(let i=0;i<500;i++)f.advance(p,pad)
  assert.ok(Math.abs(p[2]-20)<2)
  assert.deepEqual([...f.fc.rc.slice(5,8)],[1000,1000,1000])
})
test('Acro roll snaps settle without bounce-back or mixer clipping',async()=>{
  const f=await createFlight()
  for(const [throttle,load] of [[.75,0],[1,1],[.25,1]]){
    const p=new Float32Array(14)
    p[2]=35;p[13]=load
    f.reset()
    let peak=0,reverse=0,late=0,individual=0
    for(let i=-180;i<245;i++){
      f.advance(p,{radio:true,roll:i>=0&&i<60?1:0,pitch:0,yaw:0,tilt:0,throttle})
      const rate=f.body.omega[0]*180/Math.PI
      individual=Math.max(individual,Math.max(...f.body.motorOmega)*30/Math.PI)
      peak=Math.max(peak,rate)
      if(i>=60)reverse=Math.max(reverse,-rate)
      if(i>=145)late=Math.max(late,Math.abs(rate))
    }
    assert.ok(peak>470&&peak<570,'peak '+peak)
    assert.ok(reverse<10,'bounce '+reverse)
    assert.ok(late<5,'settling '+late)
    if(throttle===1)assert.ok(individual>13050)
  }
})
test('assisted sprint has a meaningful payload penalty',async()=>{
  const f=await createFlight()
  const speeds=[0,1].map(load=>{
    f.reset()
    const p=new Float32Array(14)
    p[2]=20;p[13]=load
    for(let i=0;i<1750;i++)f.advance(p,{roll:0,pitch:1,yaw:0,throttle:0,tilt:0})
    return p[3]
  })
  assert.ok(Math.abs(speeds[0]-18)<.4)
  assert.ok(speeds[1]/speeds[0]<.8&&speeds[1]/speeds[0]>.72)
})
test('an assisted sprint can win kickoff and throw before the first tackle',async()=>{
  const f=await createFlight()
  const {instance:{exports:c}}=await WebAssembly.instantiate(readFileSync('public/arena.wasm'))
  const s=new Float32Array(c.memory.buffer,c.arena_reset(1),104)
  const p=s.subarray(20,34)
  const controls={roll:0,pitch:1,yaw:0,throttle:0,tilt:19*Math.PI/180}
  const advance=()=>{f.advance(p,controls);c.arena_step()}
  for(let i=0;i<1000&&s[3]===-1;i++)advance()
  assert.equal(s[3],0)
  controls.pitch=0
  controls.hold=true
  for(let i=0;i<60;i++)advance()
  assert.ok(p[10]>.23)
  controls.hold=false
  advance()
  assert.equal(s[3],-1)
  assert.ok(s[11]>15)
})
