import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {room,controls} from '../scripts/room.mjs'
import {createFlight} from '../public/flight.js'
import {pack,unpack} from '../web/snapshot.js'
import {latestKnockout,killer,respawn,respawnTicks,weaponOffset,spawnOffset,countdown,kickoffAge,worldSize,multiplayerReplayTicks} from '../web/match.js'

const wasm=new WebAssembly.Module(readFileSync('public/arena.wasm'))
const input={roll:0,pitch:0,yaw:0,throttle:0,tilt:.3}
const peer=()=>({bufferedAmount:0,send(msg){if(typeof msg==='string')this.status=JSON.parse(msg);else this.packet=msg}})
test('server accepts bounded pilot controls only',()=>{
  assert.equal(controls({roll:1}),null)
  assert.equal(controls({...input,tilt:Infinity}),null)
  assert.deepEqual(controls({...input,radio:true,roll:45,pitch:-3,throttle:-.6,hold:'true',slot:3}),
    {...input,roll:1,pitch:-1,radio:true,hold:false,assisted:false})
})
test('1.5× playtest advances both clients, flight and shared replay at the same rate',()=>{
  const gameSpeed=1.5
  const match=room(new WebAssembly.Instance(wasm).exports,gameSpeed),s=match.world
  let steps=0
  const join=name=>match.join(peer(),name,{
    reset(){},advance(){steps++},facing:[1,0,0],cameraUp:[0,0,1],body:{quat:[1,0,0,0],motorOmega:[0]}
  },.3,2)
  const a=join('Blue'),b=join('Orange')
  let now=1234
  match.message(a,{type:'start'},now)
  const advance=ms=>{
    while(ms>0){
      const dt=Math.min(ms,12)
      match.step(now+=dt)
      ms-=dt
    }
    assert.equal(a.ws.packet,b.ws.packet)
  }
  advance(1999)
  assert.equal(s[countdown],1)
  advance(1)
  assert.equal(s[countdown],0)
  assert.equal(steps,0)
  advance(1000)
  assert.equal(a.ws.packet[0],375)
  assert.equal(steps,750)
  assert.equal(s[7],298.5)
  s.set([50.75,0,16,30,0,0],8)
  const replayMs=Math.ceil((multiplayerReplayTicks+1)*4/gameSpeed)
  advance(replayMs-1)
  assert.equal(s[4],1)
  advance(1)
  assert.equal(s[4],0)
  assert.equal(s[countdown],750)
  assert.equal(steps,752)
  match.step(now+5000)
  assert.equal(s[countdown],720,'catch-up remains bounded to 80 ms of real time')
})
test('shared room handles teams, synchronized flight, a goal, results, departure and a new captain',async()=>{
  const core=new WebAssembly.Instance(wasm).exports
  const match=room(core),s=match.world
  const a=match.join(peer(),'A',await createFlight(),.3)
  const b=match.join(peer(),'B',await createFlight(),.3,3,'USB radio')
  assert.equal(b.ws.status.sources[0],'Unknown')
  match.message(b,{type:'connection',offline:true})
  assert.equal(a.ws.status.sources[3],'Disconnected')
  match.message(b,{type:'connection',offline:false})
  assert.equal(a.ws.status.sources[3],'USB radio')
  assert.equal(a.slot,0)
  assert.equal(b.slot,3)
  // Exact 4 ms tick assertions need an integer origin. A fractional clock
  // can round an 80 ms jump down just before the catch-up clamp.
  let t=Math.ceil(performance.now())
  match.message(b,{type:'start'},t)
  assert.equal(match.phase,'lobby')
  match.message(a,{type:'start'},t)
  assert.equal(match.phase,'live')
  function waitForGo(){
    while(s[countdown])match.step(t+=Math.min(80,s[countdown]*4))
  }
  assert.equal(a.ws.packet[countdown],750)
  waitForGo()
  assert.equal(b.ws.packet[0],0)
  const x=s[62]
  for(let i=0;i<15;i++){
    match.message(b,{type:'input',input:{...input,pitch:1,slot:0}},t)
    match.step(t+=80)
  }
  assert.ok(s[62]<x-2)
  assert.ok(s[26]>.8&&s[68]<-.3,'pilots face opposite goals')
  assert.equal(a.ws.packet,b.ws.packet)
  assert.equal(s[0],300)
  const blue=unpack(a.ws.packet.buffer,0),orange=unpack(b.ws.packet.buffer,3)
  assert.equal(blue.world[0],orange.world[0])
  assert.notDeepEqual(blue.quat,orange.quat)
  s[3]=3
  s[72]=.6
  const data=pack(core,s,match.seats)
  assert.ok(unpack(data.buffer,3).preview.length>0)
  assert.equal(unpack(data.buffer,0).aims[0].i,3)
  s[3]=-1
  s.set([50.75,0,16,30,0,0],8)
  match.step(t+=20)
  assert.equal(s[1],1)
  assert.ok(s[4]>0)
  const tick=s[0]
  assert.equal(s[4],multiplayerReplayTicks-4)
  for(let ticks=multiplayerReplayTicks-20;ticks>0;ticks-=20)match.step(t+=Math.min(80,ticks*4))
  assert.equal(b.ws.packet[4],16)
  assert.equal(s[0],tick)
  match.step(t+=80)
  assert.equal(s[4],0)
  assert.equal(s[0],tick)
  assert.equal(b.ws.packet[countdown],746)
  waitForGo()
  match.leave(a)
  assert.equal(b.ws.status.captain,3)
  assert.equal(b.ws.status.pilots[0],null)
  const c=match.join(peer(),'C',a.flight,.25)
  assert.equal(c.slot,0)
  assert.equal(c.ws.status.phase,'live')
  s[0]=74998
  match.step(t+=12)
  assert.equal(match.phase,'live')
  s.set([0,0,.81,0,0,-20],8)
  match.step(t+=8)
  assert.equal(b.ws.packet[5],0)
  assert.equal(match.phase,'results')
  match.step(t+=9000)
  assert.equal(match.phase,'lobby')
  match.message(b,{type:'start'},t)
  assert.equal(s[0],0)
  assert.equal(s[1],0)
  match.leave(c)
  match.leave(b)
  assert.equal(match.phase,'lobby')
})
test('captain can select doubles, four seats are enforced through late joins and vacancies',()=>{
  const match=room(new WebAssembly.Instance(wasm).exports)
  const join=(name,size=3)=>match.join(peer(),name,{reset(){},body:{quat:[1,0,0,0],motorOmega:[0]}},.3,size)
  const a=join('A',2),b=join('B'),c=join('C'),d=join('D')
  assert.deepEqual([a.slot,b.slot,c.slot,d.slot],[0,3,1,4])
  assert.equal(join('E'),null)
  const resize=(seat,teamSize)=>match.message(seat,{type:'size',teamSize},0)
  resize(b,3)
  assert.equal(match.capacity,4)
  resize(a,3)
  const e=join('E')
  assert.equal(e.slot,2)
  resize(a,2)
  assert.equal(match.capacity,6)
  match.leave(c)
  resize(a,2)
  assert.equal(match.capacity,4)
  assert.equal(a.ws.status.pilots[2],null)
  match.message(a,{type:'start'},0)
  resize(a,3)
  assert.equal(match.capacity,4)
  assert.equal(a.ws.packet[respawn+2],-1)
  assert.equal(a.ws.packet[respawn+5],-1)
  match.leave(d)
  assert.equal(join('F').slot,d.slot)
  assert.equal(join('G'),null)
})
test('both clients see the four-second demo and the same return to spawn',()=>{
  const match=room(new WebAssembly.Instance(wasm).exports),s=match.world
  const join=name=>match.join(peer(),name,{
    reset(){},advance(){},facing:[1,0,0],cameraUp:[0,0,1],body:{quat:[1,0,0,0],motorOmega:[0]}
  },.3,2)
  const blue=join('Blue'),orange=join('Orange')
  let now=0
  match.message(blue,{type:'start'},now)
  s[countdown]=0
  s[respawn+1]=s[respawn+4]=-1
  s.set([12,0,16],62)
  s.set([11,0,16,90,0,0,-1,500,0],weaponOffset(0))
  const step=(ms,remaining)=>{
    while(ms>0){
      const dt=Math.min(ms,80)
      match.step(now+=dt)
      ms-=dt
    }
    for(const pilot of [blue,orange])assert.equal(pilot.ws.packet[respawn+3],remaining)
  }
  step(4,1000)
  const start=orange.ws.packet.slice(spawnOffset(3),spawnOffset(3)+3)
  assert.ok(Math.abs(start[1])>10)
  step(3000,250)
  match.message(orange,{type:'recover'},now)
  step(996,1)
  step(4,0)
  for(const pilot of [blue,orange])assert.deepEqual(pilot.ws.packet.slice(62,65),start)
})
test('mid-play joins use a wing and preserve pending stuns and demos',()=>{
  const match=room(new WebAssembly.Instance(wasm).exports),s=match.world
  const join=name=>match.join(peer(),name,{
    reset(){},advance(){},facing:[1,0,0],cameraUp:[0,0,1],body:{quat:[1,0,0,0],motorOmega:[0]}
  },.3,3)
  const captain=join('Blue')
  match.message(captain,{type:'start'},0)
  s[countdown]=0
  s.set([0,0,12],62)
  s[107]=80
  s[113]=0
  const rival=join('Orange')
  const ally=join('Wing')
  for(const {slot,ws} of [rival,ally]){
    const k=20+slot*14
    assert.ok(Math.abs(ws.packet[k+1])>10)
    assert.deepEqual(ws.packet.slice(k,k+3),s.slice(spawnOffset(slot),spawnOffset(slot)+3))
  }
  assert.equal(s[107],80)
  assert.equal(s[113],0)
  match.leave(rival)
  s[107]=0
  s.set([12,0,16],62)
  s.set([11,0,16,90,0,0,-1,500,0],weaponOffset(0))
  match.step(4)
  const preview=s.slice(spawnOffset(3),spawnOffset(3)+3)
  match.step(84)
  const replacement=join('Replacement')
  assert.equal(replacement.slot,3)
  assert.equal(replacement.ws.packet[respawn+3],respawnTicks-20)
  assert.deepEqual(replacement.ws.packet.slice(spawnOffset(3),spawnOffset(3)+3),preview)
})
test('orange pilots receive personal knockout feedback on blue opponents',()=>{
  const s=new Float32Array(worldSize)
  s[killer+1]=5
  s[respawn+1]=respawnTicks-10
  assert.equal(latestKnockout(s,5),1)
  assert.equal(latestKnockout(s,4),-1)
})

test('friendly bot tackles track human opponents joining and leaving a live room',()=>{
  for(const size of [2,3]){
    const match=room(new WebAssembly.Instance(wasm).exports),s=match.world
    const join=name=>match.join(peer(),name,{
      reset(){},advance(){},facing:[1,0,0],cameraUp:[0,0,1],body:{quat:[1,0,0,0],motorOmega:[0]}
    },.3,size)
    const pilot=join('North')
    let now=0
    match.message(pilot,{type:'start'},now)
    s[countdown]=0
    s[kickoffAge]=1500
    const rival=join('South')
    const ally=join('East')
    function tackle(){
      s.fill(0,116,122)
      s.set([0,0,16,9,0,0],20)
      s.set([1,0,16,0,0,0],34)
      s[3]=1
      match.step(now+=4)
      return pilot.ws.packet[3]
    }
    assert.equal(tackle(),1,'human holds gold')
    match.leave(ally)
    assert.equal(tackle(),1,'bot holds gold while a rival human plays')
    match.leave(rival)
    assert.equal(tackle(),0,'the pilot now faces only bots')
  }
})
