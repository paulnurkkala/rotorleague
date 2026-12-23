import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {worldSize,respawn,weaponOffset,isGoalie} from '../web/match.js'
import {deck,plays,goaliePractice} from '../web/goalie-practice.js'

const arena=new WebAssembly.Module(readFileSync('public/arena.wasm'))
const idle=()=>{}
function setup(index,mirror=1){
  const core=new WebAssembly.Instance(arena).exports
  const s=new Float32Array(core.memory.buffer,core.arena_reset(63),worldSize)
  const level=Math.floor(index/10)+1
  const d=goaliePractice(core,s,idle,level,()=>({play:plays[index],mirror,level}))
  assert.ok(isGoalie(s,0))
  return {s,d}
}
test('goalie deck shuffles ten unique plays per level then continues at full difficulty',()=>{
  assert.equal(new Set(plays.map(p=>p.name)).size,50)
  const draw=deck(0,()=>.3)
  const seen=new Set()
  for(let i=0;i<50;i++){
    const card=draw()
    assert.equal(card.level,1+Math.floor(i/10))
    seen.add(card.play)
  }
  assert.equal(seen.size,50)
  for(let i=0;i<20;i++)assert.equal(draw().level,5)
  assert.equal(deck(3)().level,4)
})
test('each mirrored drill physically completes its passes, banks and on-target finish against an open goal',()=>{
  for(const [index,play] of plays.entries())for(const mirror of [1,-1]){
    const {s,d}=setup(index,mirror)
    s[respawn]=-1
    const touches=[3]
    let bank=false,shot=false,releases=0
    for(let tick=0;tick<3000&&!d.status().result;tick++){
      const vy=s[12],owner=s[3]
      d.step(idle)
      if(owner>=3){
        const k=20+14*owner
        assert.ok(Math.hypot(s[k+3],s[k+4],s[k+5])>2.5,play.name+' stalled')
        if(s[140]===s[0]){
          assert.ok(Math.hypot(s[k+3],s[k+4],s[k+5])>4,play.name+' stopped to shoot')
          releases++
        }
      }
      if(s[3]>=3&&s[3]!==owner){
        const k=20+14*s[3]
        assert.ok(Math.hypot(s[k+3],s[k+4],s[k+5])>1,play.name+' receiver stopped')
      }
      if(s[3]>=0&&s[3]!==touches.at(-1))touches.push(s[3])
      if(vy*s[12]<0&&Math.abs(s[9])>34)bank=true
      if(d.status().crossing)shot=true
    }
    assert.equal(d.status().result,'GOAL',play.name)
    assert.equal(releases,play.route.length,play.name)
    assert.equal(s[2],1,play.name)
    assert.ok(shot,play.name)
    assert.deepEqual(touches,play.route.map((_,i)=>3+i),play.name)
    assert.equal(bank,!!play.bank,play.name)
    assert.equal(s[weaponOffset(0)+9]>0,!!play.threat,play.name)
  }
})
test('keeper stops, retry, reset and a live bludgeon knockout use the real match state',()=>{
  const {s,d}=setup(0)
  for(let i=0;i<1200&&!d.status().result;i++)d.step(idle)
  assert.equal(d.status().result,'SAVE')
  assert.equal(s[3],0)
  assert.equal(d.status().stops,1)
  d.repeat()
  assert.equal(d.status().round,1)
  assert.equal(d.status().result,'')
  assert.equal(s[3],3)
  for(let i=0;i<1400&&d.status().round===1;i++)d.step(idle)
  assert.equal(d.status().round,2)
  assert.equal(d.status().best,2)
  const threat=setup(30)
  for(let i=0;i<1000&&!threat.d.status().result;i++)threat.d.step(idle)
  assert.equal(threat.d.status().result,'KNOCKOUT')
  assert.ok(threat.s[respawn]>0)
  assert.equal(threat.d.status().knockouts,1)
  for(let i=0;i<350;i++)threat.d.step(idle)
  assert.equal(threat.s[respawn],0)
  assert.ok(isGoalie(threat.s,0))
})
