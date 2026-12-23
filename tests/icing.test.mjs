import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {iceTick,icePilot,iced,respawn,worldSize,countdown,kickoffAge,pilotStats} from '../web/match.js'
const wasm=new WebAssembly.Module(readFileSync('public/arena.wasm'))
for(const i of [0,3])for(const origin of [-2,0,2])test('release at '+origin+' m relative to midfield by slot '+i,()=>{
  const c=new WebAssembly.Instance(wasm).exports
  const s=new Float32Array(c.memory.buffer,c.arena_reset(63),worldSize)
  const side=i===0?1:-1
  s[countdown]=0;s[kickoffAge]=1000
  for(let k=0;k<6;k++)if(k!==i)s[respawn+k]=-1
  s.set([origin*side,0,16.82,side*18,0,0,side,0,0,0,1],20+i*14)
  s[3]=i
  c.arena_step()
  assert.equal(s[iced],Number(origin<0))
  for(let n=0;n<700&&!s[4]&&!s[iceTick];n++)c.arena_step()
  const stats=pilotStats(s,i)
  if(origin<0){
    assert.equal(s[icePilot],i)
    assert.equal(s[1]+s[2],0)
    assert.equal(stats.points,10)
    assert.equal(stats.goals,0)
    assert.equal(s[4],0)
    const x=s[8]
    c.arena_step()
    assert.ok(side*(s[8]-x)>0)
    s.set([side*50.75,0,16,side*30,0,0],8)
    c.arena_step()
    assert.equal(pilotStats(s,i).points,10)
  }else{
    assert.equal(stats.goals,1)
    assert.equal(s[4],500)
  }
})
