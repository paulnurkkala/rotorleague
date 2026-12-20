import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const module=new WebAssembly.Module(readFileSync('public/arena.wasm'))
function setup(mask=63){
  const c=new WebAssembly.Instance(module).exports
  const s=new Float32Array(c.memory.buffer,c.arena_reset(mask),104)
  const p=s.subarray(20,34)
  const run=(n=1)=>{for(let i=0;i<n;i++)c.arena_step()}
  return {c,s,p,run}
}
test('floating arena, rebounds and clear goal from attacking side only',()=>{
  const {s,run}=setup()
  assert.deepEqual([...s.slice(14,20)],[120,70,60,50,20,4.5])
  s.set([49,0,20,30,0,0],8)
  run(12)
  assert.equal(s[1],0)
  run(9)
  assert.equal(s[1],1)
  run(500)
  s.set([51,0,20,-30,0,0],8)
  run(30)
  assert.equal(s[1],1)
  s.set([59.19,0,20,25,0,0],8)
  run()
  assert.ok(s[11]<0)
  s.set([48,4.5,20,25,0,0],8)
  run(22)
  assert.ok(s[11]<0)
})
test('head-on interception transfers momentum and adds a one-second penalty',()=>{
  function receive(v){
    const f=setup()
    f.p[3]=15
    f.s.set([-23,0,20,v,0,0],8)
    f.run(45)
    assert.equal(f.s[3],0)
    return f
  }
  const clean=receive(15), headOn=receive(-15)
  assert.ok(headOn.p[3]<clean.p[3]-2)
  assert.ok(headOn.p[13]>clean.p[13]+.8)
  headOn.run(235)
  assert.equal(headOn.p[13],1)
})
test('throw follows optical axis, inherits motion and agrees with predictor',()=>{
  const {c,s,p,run}=setup()
  s.set(p.slice(0,3),8)
  run()
  p.set([10,0,0,0,.8,.6,1],3)
  run(260)
  const expected=[...new Float32Array(c.memory.buffer,c.arena_preview(0,.5),3)]
  p[9]=0
  run()
  assert.equal(s[3],-1)
  assert.ok(s[11]>6&&s[12]>30&&s[13]>22)
  run(124)
  assert.deepEqual([...s.slice(8,11)],expected)
})
test('a tackle transfers possession once, resets charge and pushes the carrier',()=>{
  const {s,p,run}=setup()
  s.set(p.slice(0,3),8)
  run()
  p[9]=1
  run(100)
  s.set([-22,0,20,-8,0,0],62)
  run()
  assert.equal(s[3],3)
  assert.equal(p[10],0)
  assert.ok(p[3]<0)
  run(20)
  assert.equal(s[3],3)
})
test('bots finish a timed match with deterministic outcomes',()=>{
  const simulate=()=>{
    const {s,run}=setup(1)
    run(90000)
    assert.ok(s[5]>=0)
    assert.ok(s[1]+s[2]>0)
    return s
  }
  assert.deepEqual(simulate(),simulate())
})
