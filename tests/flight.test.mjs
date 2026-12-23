import {createFlight} from '../public/flight.js'
import {worldSize,lane,countdown} from '../web/match.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
test('custom Actual rates and throttle curves change the real SITL response',async()=>{
  const input={roll:0,pitch:0,yaw:0,throttle:.6,tilt:0,radio:true}
  const speeds=[]
  for(const config of [{},{mid:40,throttleExpo:45,expo:[20,10,0],p:[60,60,90]}]){
    const flight=await createFlight([360,340,240],config)
    const p=new Float32Array(14)
    p[2]=20
    for(let i=0;i<200;i++)flight.advance(p,input)
    speeds.push(p[5])
    let peak=0
    for(let i=0;i<100;i++){
      flight.advance(p,{...input,roll:1})
      peak=Math.max(peak,flight.body.omega[0]*180/Math.PI)
    }
    assert.ok(Math.abs(peak-360)<15)
  }
  assert.ok(Math.abs(speeds[0]-speeds[1])>.3)
})
test('invalid tuning never reaches the flight controller',async()=>{
  await assert.rejects(createFlight(undefined,{p:[60,'90',2]}),/Check P/)
  await assert.rejects(createFlight(undefined,{mid:102}),/Throttle/)
  await assert.rejects(createFlight(undefined,{center:[600,200,200]}),/Center/)
})
test('7-inch Betaflight SITL arms, hovers, tips forward and respects governor',async()=>{
  const f=await createFlight()
  assert.equal(f.fc.armed,true)
  const p=new Float32Array(14)
  p[2]=20
  const sticks={roll:0,pitch:0,yaw:0,throttle:0,tilt:Math.PI/6}
  for(let i=0;i<750;i++)f.advance(p,sticks)
  assert.ok(Math.abs(p[2]-20)<2)
  assert.ok(Math.abs(p[8]-.5)<.02)
  assert.ok(Math.abs(f.facing[2])<.02,'camera tilt leaves the catching face level')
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
for(const scale of [1.25,1.5])test(scale+'× rotor thrust retains assisted hover and the RPM limit',async()=>{
  const stock=await createFlight()
  const trial=await createFlight(undefined,undefined,scale)
  const rpm=f=>f.body.motorOmega.reduce((a,v)=>a+v,0)*30/(4*Math.PI)
  assert.equal(trial.params.cT,stock.params.cT*scale)
  assert.equal(trial.params.cV,stock.params.cV*scale)
  assert.equal(trial.params.gravity,stock.params.gravity)
  assert.ok(Math.abs(rpm(trial)*Math.sqrt(scale)-rpm(stock))<1)
  for(const load of [0,1]){
    const speeds=[]
    // Start each payload with a fresh flight controller. A high-throttle
    // governor state carries over if only the aircraft pose is reset.
    for(const base of [stock,trial]){
      const f=load?await createFlight(undefined,undefined,base.thrustScale):base
      const p=new Float32Array(14)
      p[2]=25;p[13]=load
      const input={roll:0,pitch:0,yaw:0,tilt:0,throttle:0}
      for(let i=0;i<750;i++)f.advance(p,input)
      assert.ok(Math.abs(p[2]-25)<1&&Math.abs(p[5])<.1)
      for(let i=0;i<125;i++)f.advance(p,{...input,radio:true,throttle:1})
      assert.ok(rpm(f)>12800&&rpm(f)<13020)
      speeds.push(p[5])
    }
    assert.ok(speeds[1]>speeds[0]*scale)
  }
})
test('cutting throttle in Acro gives a decisive drop with or without the ball',async()=>{
  const f=await createFlight()
  for(const load of [0,1]){
    f.reset()
    const p=new Float32Array(14)
    p[2]=40;p[13]=load
    for(let i=0;i<125;i++)f.advance(p,{radio:true,roll:0,pitch:0,yaw:0,throttle:0,tilt:0})
    const pace=load?1:1.15
    assert.ok(Math.abs(p[5]/pace+6.7)<.3)
    assert.ok(Math.abs((40-p[2])/pace-1.65)<.12)
  }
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
  const speeds=[0,.2,1].map(load=>{
    f.reset()
    const p=new Float32Array(14)
    p[2]=20;p[13]=load
    for(let i=0;i<1750;i++)f.advance(p,{roll:0,pitch:1,yaw:0,throttle:0,tilt:0})
    return p[3]
  })
  assert.ok(Math.abs(speeds[0]-24.84)<.4)
  assert.ok(Math.abs(speeds[1]-19)<.4)
  assert.ok(Math.abs(speeds[2]-14)<.4)
})
test('an assisted sprint cannot carry during kickoff and can throw afterward',async()=>{
  const f=await createFlight()
  const {instance:{exports:c}}=await WebAssembly.instantiate(readFileSync('public/arena.wasm'))
  const s=new Float32Array(c.memory.buffer,c.arena_reset_seeded(63,3),worldSize)
  assert.equal(s[lane],0)
  while(s[countdown])c.arena_step()
  const p=s.subarray(20,34)
  const controls={roll:0,pitch:1,yaw:0,throttle:0,tilt:19*Math.PI/180}
  const advance=()=>{f.advance(p,controls);s.set(f.facing,122);c.arena_set_up(0,...f.cameraUp);c.arena_step()}
  for(let i=1;i<6;i++)s[216+i]=-1
  for(let i=0;i<750;i++){
    advance()
    assert.equal(s[3],-1)
  }
  s.set([p[0]+1,p[1],p[2],0,0,0],8)
  advance()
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
