import test from 'node:test'
import * as T from 'three'
import {replayCamera,replayOpacity} from '../web/replay-camera.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mapId,worldSize,weaponOffset,respawn,countdown,kickoffAge} from '../web/match.js'
import {room} from '../scripts/room.mjs'

const wasm=new WebAssembly.Module(readFileSync('public/arena.wasm'))
const core=()=>new WebAssembly.Instance(wasm).exports
test('Foundry blocks the goal lane in both directions for gold, forecasts, drones and bludgeons',()=>{
  for(const side of [-1,1]){
    const c=core(),s=new Float32Array(c.memory.buffer,c.arena_test_flight(),worldSize)
    c.arena_set_map(1)
    const b=weaponOffset(0)
    s.set([side*30,3,16,side*8,0,0,side,0,0,0,1],20)
    s.set([side*30.8,-3,16,side*12,0,0],8)
    s.set([side*30.7,-5,16,side*16,0,0],b)
    const aim=new Float32Array(c.memory.buffer,c.arena_aim(0),3)
    assert.ok(side*aim[0]<31)
    s[3]=0
    const shot=new Float32Array(c.memory.buffer,c.arena_shot(0),95)
    assert.equal(shot[94],0)
    assert.ok(shot[0]*side<30)
    s[3]=-1
    s[20]=side*30.9
    c.arena_step()
    assert.ok(s[23]*side<0&&s[b+3]*side<0&&s[11]*side<0)
    assert.equal(s[mapId],1)
    c.arena_reset(1)
    assert.equal(s[mapId],0)
  }
})
test('Foundry has matching geometry on both halves and an open deck at goal height',()=>{
  const c=core(),s=new Float32Array(c.memory.buffer,c.arena_test_flight(),worldSize)
  c.arena_set_map(1)
  const geometry=new Float32Array(c.memory.buffer,c.arena_obstacles(),6*c.arena_obstacle_count())
  const blocks=[]
  for(let k=0;k<geometry.length;k+=6)blocks.push([...geometry.slice(k,k+6)])
  for(const [x,y,z,a,b,h] of blocks){
    assert.ok(blocks.some(([X,Y,Z,A,B,H])=>X===-x&&Y===-y&&Z===z&&A===a&&B===b&&H===h))
  }
  s.set([10,20,16,8,0,0],20)
  c.arena_step()
  assert.equal(s[23],8)
  s.set([10,20,10,0,0,-8],20)
  c.arena_step()
  assert.ok(s[25]>0)
})
test('bots route to loose gold around buildings, goal boards and wall contacts',()=>{
  const c=core()
  // Reuse the same world to exercise both map changes and old route resets.
  for(const scale of [1,1.25,1.5])for(const side of [-1,1]){
    const slot=side===1?0:3
    const mirror=values=>values.map((v,j)=>j%3===2?v:v*side)
    for(const [name,map,start,ball,seconds] of [
      ['low wing behind the pillars',1,[-11.1,-12,.43],[-11.5,-26.8,.8],4],
      ['head-on at midfield post',1,[0,8.08,1,0,12,0],[0,14,.8],3],
      ['from roof to lower deck',1,[10,20,29.1],[11,19,12],4],
      ['lip of the first floor',1,[23,16.45,4.5],[12.94,13.88,11.79],4],
      ['angled goal board',0,[49.1,9.7,15.6],[58.1,19.3,14.5],3.5],
      ['end wall into corner',0,[59.58,19,4,9,0,0],[54,30,.8],2],
      ['unobstructed bay',1,[2,20,15],[19,20,15],2],
      ['tower impact',1,[30.58,0,10,16,0,0],[39,0,.8],4.5]
    ]){
      const s=new Float32Array(c.memory.buffer,c.arena_reset_seeded(0,2),worldSize)
      c.arena_set_map(map)
      c.arena_set_thrust(scale)
      s[countdown]=0
      s[kickoffAge]=1500
      for(let j=0;j<6;j++)if(j!==slot)s[respawn+j]=-1
      s.set(mirror(start),20+14*slot)
      s.set(mirror(ball),8)
      for(let tick=0;tick<seconds*250&&s[3]<0;tick++)c.arena_step()
      assert.equal(s[3],slot,name+' for pilot '+slot+' at '+scale+'× thrust')
    }
  }
})

test('only the captain chooses the arena, locked after kickoff',()=>{
  const r=room(core())
  const join=id=>r.join({bufferedAmount:0,send(m){if(typeof m==='string')this.state=JSON.parse(m)}},id,
    {reset(){},body:{quat:[1,0,0,0],motorOmega:[0]}},.3,3,'Keyboard',1)
  const captain=join('A'),guest=join('B')
  const choose=(seat,mapId)=>r.message(seat,{type:'map',mapId},0)
  choose(guest,0)
  assert.equal(captain.ws.state.mapId,1)
  choose(captain,0)
  assert.equal(guest.ws.state.mapId,0)
  choose(captain,1)
  r.message(captain,{type:'start'},0)
  choose(captain,0)
  assert.equal(r.world[mapId],1)
})

test('Foundry replay cameras clear both mirrored sets of buildings, including on a seek',()=>{
  const c=core(),s=new Float32Array(c.memory.buffer,c.arena_reset(63),worldSize)
  c.arena_set_map(1)
  const data=new Float32Array(c.memory.buffer,c.arena_obstacles(),6*c.arena_obstacle_count())
  const blocks=[]
  for(let i=0;i<data.length;i+=6){
    const [n,x,y,d,w,h]=data.subarray(i,i+6)
    const center=new T.Vector3(x,y,-n),half=new T.Vector3(w,h,d)
    const box=new T.Box3().setFromCenterAndSize(center,half.clone().multiplyScalar(2))
    blocks.push({box,center,half})
  }
  const cam=new T.PerspectiveCamera(),ray=new T.Ray(),hit=new T.Vector3()
  for(const team of [0,1])for(const wing of [-1,1])for(const angle of [0,1]){
    const sign=team===0?1:-1
    const clip={team,samples:s.slice(),finish:5.28,duration:7.28}
    clip.samples[8]=0
    clip.samples[9]=wing
    let blocked=0
    function sample(time){
      const u=Math.min(1,time/clip.finish)
      s.set([50.8*sign*u,wing*18*Math.sin(Math.PI*u),16],8)
      const sight=replayCamera(cam,s,clip,time,angle)
      const alphas=[]
      for(const {box,center,half} of blocks){
        assert.ok(box.distanceToPoint(cam.position)>1)
        const alpha=replayOpacity(sight,center,half)
        alphas.push(alpha)
        for(const target of [sight.ball,sight.goal]){
          ray.origin.copy(cam.position)
          ray.direction.subVectors(target,cam.position).normalize()
          if(ray.intersectBox(box,hit)&&hit.distanceTo(cam.position)<target.distanceTo(cam.position)){
            assert.ok(alpha<.05,'concrete between camera and play must fade')
            blocked++
          }
        }
      }
      assert.ok(alphas.includes(1),'distant buildings stay solid')
      return [...cam.position.toArray(),...cam.quaternion.toArray(),...alphas]
    }
    const paused=sample(1.35)
    for(let t=0;t<clip.duration;t+=.04)sample(t)
    assert.deepEqual(sample(1.35),paused)
    assert.ok(blocked>0)
  }
})

test('replay fades are gradual and stop at the ball and ring',()=>{
  const v=(x,y,z)=>new T.Vector3(x,y,z)
  const sight={eye:v(0,0,0),ball:v(0,0,-20),goal:v(20,0,0),radius:4.5}
  const opacity=(x,z)=>replayOpacity(sight,v(x,0,z),v(1,1,1))
  assert.ok(opacity(0,-10)<.05)
  assert.ok(opacity(10,-4)<.05,'near edge of rim')
  assert.ok(opacity(4,-10)>.1&&opacity(4,-10)<.9)
  assert.equal(opacity(0,-30),1)
  assert.equal(opacity(-10,0),1)
})
