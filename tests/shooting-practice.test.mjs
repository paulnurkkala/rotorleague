import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {worldSize,mapId,isGoalie,respawn,weaponOffset} from '../web/match.js'
import {shootingPractice,unlocked} from '../web/shooting-practice.js'

const wasm=new WebAssembly.Module(readFileSync('public/arena.wasm'))
const idle=()=>{}
function setup(level=1,progress=0){
  const c=new WebAssembly.Instance(wasm).exports
  const s=new Float32Array(c.memory.buffer,c.arena_reset(63),worldSize)
  c.arena_set_map(1)
  const d=shootingPractice(c,s,idle,level,progress,()=>.4)
  const run=(n,advance=idle)=>{for(let i=0;i<n;i++)d.step(advance)}
  const finish=()=>{
    for(let i=0;i<3000&&!d.status().result;i++)d.step(idle)
    assert.ok(d.status().result)
    return d.status()
  }
  function shoot(offset=2.5,height=2){
    // Aim from the real spawn and charge for one second. No keeper,
    // ball, score or progress overrides.
    const side=Math.sign(s[63])
    s.set([50.8-s[20],offset*side-s[21],16.82+height-s[22]],26)
    run(250,()=>s[29]=1)
    d.step(()=>s[29]=0)
    return finish()
  }
  return {s,d,run,finish,shoot}
}
test('one-on-one starts with gold, a moving keeper and a live release deadline',()=>{
  const {s,d,run,finish}=setup()
  assert.equal(s[mapId],0)
  assert.equal(s[3],0)
  assert.ok(isGoalie(s,3))
  assert.deepEqual([...s.slice(respawn,respawn+6)],[0,-1,-1,0,-1,-1])
  const opening=s.slice(20,23),keeper=s.slice(62,65)
  run(180)
  assert.notDeepEqual(s.slice(62,65),keeper)
  assert.equal(finish().result,'TIME UP')
  d.repeat()
  assert.equal(d.status().attempts,1)
  assert.equal(d.status().goals,0)
  assert.deepEqual(s.slice(20,23),opening)
  assert.deepEqual(s.slice(62,65),keeper)
  assert.equal(s[3],0)
  run(2498,()=>s[29]=1)
  d.step(()=>s[29]=0)
  assert.equal(d.status().remaining,0)
  assert.ok(d.status().released)
  assert.equal(d.status().result,'')
  assert.ok(['GOAL','SAVED','WIDE'].includes(finish().result))
})
test('three real goals per set unlock the next challenge and the last remains playable',()=>{
  const {s,d,run,shoot}=setup()
  for(let i=1;i<=16;i++){
    const level=Math.min(5,Math.ceil(i/3))
    assert.equal(d.status().level,level)
    assert.equal(s[respawn+4]===0,[3,5].includes(level))
    assert.equal(s[weaponOffset(0)+6]===5,[4,5].includes(level))
    if([2,5].includes(level))assert.ok(Math.abs(s[21])>=8)
    const result=shoot()
    assert.equal(result.result,'GOAL','attempt '+i)
    assert.equal(result.goals,i)
    assert.equal(result.best,i)
    assert.equal(result.progress,Math.min(15,i))
    assert.equal(unlocked(result.progress),Math.min(5,1+Math.floor(i/3)))
    const previous=s[21]
    run(result.rest)
    if(level===2&&d.status().level===2)assert.ok(previous*s[21]<0)
  }
})
test('saves, tackles and violet knockouts cannot advance shooting practice',()=>{
  const keeper=setup(1,2)
  const saved=keeper.shoot(-2,0)
  assert.equal(saved.result,'SAVED')
  assert.equal(saved.saves,1)
  assert.equal(saved.made,2)
  keeper.d.repeat()
  assert.equal(keeper.shoot().progress,3)
  keeper.d.repeat()
  assert.equal(keeper.d.status().level,2)
  const chase=setup(3,6),attack=setup(4,9)
  assert.equal(chase.finish().result,'STRIPPED')
  assert.equal(chase.d.status().progress,6)
  assert.equal(attack.finish().result,'KNOCKOUT')
  assert.equal(attack.d.status().knockouts,1)
  assert.ok(attack.s[respawn]>0)
  assert.equal(attack.d.status().progress,9)
})
test('revisiting a cleared set keeps partial progress on the highest unlocked level',()=>{
  const {d,run,shoot}=setup(1,5)
  assert.equal(d.status().made,0)
  for(let i=0;i<3;i++)run(shoot().rest)
  assert.equal(d.status().level,2)
  assert.equal(d.status().made,2)
  assert.equal(d.status().progress,5)
})
