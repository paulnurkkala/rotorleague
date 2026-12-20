import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const module=new WebAssembly.Module(readFileSync('public/arena.wasm'))
function setup(mask=63){
  const c=new WebAssembly.Instance(module).exports
  const s=new Float32Array(c.memory.buffer,c.arena_reset(mask),116)
  const p=s.subarray(20,34)
  const run=(n=1)=>{for(let i=0;i<n;i++)c.arena_step()}
  return {c,s,p,run}
}
test('an unspun ball drops briskly while keeping the original horizontal drag',()=>{
  const {s,run}=setup()
  s.set([0,0,20,10,0,0],8)
  run(500)
  assert.ok(Math.abs(s[10]-15.68)<.04)
  assert.ok(Math.abs(s[11]-4.06)<.02)
  let ticks=500
  while(s[13]<0&&ticks<1500){run();ticks++}
  assert.ok(ticks/250>4.9&&ticks/250<5.2)
})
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
  run(300)
  s.set([-23,0,20,10,0,0],20)
  s.set([-22,0,20,0,0,0],62)
  run()
  assert.equal(s[3],3,'a second tackle requires a clean separation')
  s[20]=-29
  run()
  s.set([-23,0,20,10,0,0],20)
  s.set([-22,0,20,0,0,0],62)
  run()
  assert.equal(s[3],0)
})
test('a direct bash disables an off-ball rival for one second and prevents a stun chain',()=>{
  const {s,run,c}=setup()
  s.set([10,0,0],23)
  s.set([-22,0,20,0,0,0],62)
  run()
  assert.equal(s[107],250)
  assert.equal(s[113],0)
  c.arena_recover(3)
  assert.equal(s[107],250)
  run(249)
  assert.ok(s[64]<16)
  assert.equal(s[107],1)
  run()
  assert.equal(s[107],0)
  s.set([-23,0,20,10,0,0],20)
  s.set([-22,0,20,0,0,0],62)
  run()
  assert.equal(s[107],0)
})
test('full charge bends toward camera up and the sight matches the actual shot',()=>{
  function fire(up){
    const {c,s,run}=setup()
    s[62]=55
    s[20]=20
    s.set([20,0,20],8)
    s[29]=1
    c.arena_set_up(0,...up)
    run(260)
    s[25]=0
    const shot=new Float32Array(c.memory.buffer,c.arena_shot(0),95)
    assert.equal(shot[94],1)
    s[29]=0
    run()
    c.arena_set_up(0,0,0,-1)
    run(249)
    assert.deepEqual([...s.slice(8,11)],[...shot.slice(27,30)])
    run(5)
    assert.equal(s[1],1)
    return shot.slice(90,93)
  }
  const level=fire([0,0,1]),inverted=fire([0,0,-1])
  assert.ok(Math.abs(level[2]-19.18)<.06)
  assert.ok(inverted[2]<level[2]-1.5)
  assert.ok(fire([0,1,0])[1]>.8)
  assert.ok(fire([0,-1,0])[1]<-.8)
})
test('two opposing chasers close on a fast descending ball',()=>{
  const {s,run}=setup(54)
  run(190)
  s.set([0,0,19,0,0,-4],8)
  s.set([.7,0,21,0,0,-4],34)
  s.set([-.7,0,21,0,0,-4],62)
  for(let i=0;i<200&&s[3]<0;i++)run()
  assert.ok(s[3]===1||s[3]===3)
  assert.ok(s[10]>15)
})
test('support bot can ram a keeper while its pilot carries the ball',()=>{
  const {s,run}=setup(61)
  run(190)
  s.set([22,0,20],20)
  s.set([31,0,20,0,0,0],34)
  s.set([15,-15,20],62)
  s.set([45,0,20,0,0,0],90)
  run()
  s.set([22,0,20],8)
  for(let i=0;i<600&&!s[109];i++)run()
  assert.equal(s[115],1)
  assert.equal(s[3],0)
})
test('bot with an open teammate passes before shooting',()=>{
  const {s,run}=setup(61)
  run(190)
  s.set([30,0,20,0,0,0],34)
  s.set([30,0,20],8)
  s.set([38,10,20],20)
  s.set([12,-15,20],62)
  run()
  assert.equal(s[3],1)
  for(let i=0;i<500&&s[3]!==0;i++)run()
  assert.equal(s[3],0)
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
