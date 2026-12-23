import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mapId,worldSize,weaponOffset} from '../web/match.js'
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
