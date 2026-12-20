import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {worldSize,weaponOffset,weaponCount,respawn,killer} from '../web/match.js'
const module=new WebAssembly.Module(readFileSync('public/arena.wasm'))
function setup(mask=63){
  const c=new WebAssembly.Instance(module).exports
  const s=new Float32Array(c.memory.buffer,c.arena_reset(mask),worldSize)
  const p=s.subarray(20,34)
  const run=(n=1)=>{for(let i=0;i<n;i++)c.arena_step()}
  return {c,s,p,run}
}
function clearLane(s){
  for(let i=1;i<6;i++)s.set([-44,i*3,18],20+14*i)
  for(let i=0;i<weaponCount;i++)s.set([-37,i*3,30,0,0,0],weaponOffset(i))
}
test('three distinct bank angles reflect the ball in each corner',()=>{
  for(const x of [-1,1])for(const y of [-1,1])for(const angle of [22.5,45,67.5]){
    const {s,run}=setup()
    const nx=x*Math.cos(angle*Math.PI/180),ny=y*Math.sin(angle*Math.PI/180)
    s.set([x*48+nx*11.15,y*23+ny*11.15,12,nx*25,ny*25,0],8)
    run()
    assert.ok(Math.abs(s[11]+21.21*nx)<.02)
    assert.ok(Math.abs(s[12]+21.21*ny)<.02)
  }
})
test('predicted floor, wall and 45-degree board banks score on the indicated tick',()=>{
  for(const [bank,y,z,dy,dz] of [['floor',0,16,0,-1.41],['wall',30,22,1.78,0],['board',18,16,-.273,0]]){
    const {c,s,p,run}=setup()
    clearLane(s)
    p.set([25,y,z,0,0,0,1,dy,dz,0,1])
    s[3]=0
    s.set([25,y,z-.82],8)
    c.arena_set_up(0,-dz,0,1)
    const shot=new Float32Array(c.memory.buffer,c.arena_shot(0),95)
    assert.equal(shot[94],1,bank)
    const ticks=Math.round(shot[93]*250)
    let bounced=false
    for(let i=1;i<ticks;i++){
      run()
      if(bank==='floor'?s[10]<=.801:bank==='wall'?s[9]>=34.19:s[8]>45&&s[12]<-15)bounced=true
    }
    assert.ok(bounced,bank)
    assert.equal(s[1],0)
    run()
    assert.equal(s[1],1,bank)
  }
})
test('five seeded pickups fly without gravity and bank off the cage',()=>{
  const {s,c,run}=setup()
  const paths=[]
  for(let i=0;i<5;i++){
    const b=weaponOffset(i)
    assert.equal(s[b+6],-1)
    const speed=Math.hypot(...s.slice(b+3,b+6))
    assert.ok(speed>=5&&speed<=8)
    paths.push(s[b+3])
  }
  assert.equal(new Set(paths).size,5)
  const b=weaponOffset(0)
  c.arena_reset_seeded(63,94)
  assert.notEqual(s[b+3],paths[0])
  s.set([59.4,4,47.4,5,0,4],b)
  run(30)
  assert.deepEqual([...s.slice(b+3,b+6)],[-5,0,-4])
})
test('a charged bludgeon crosses friendly space, destroys a carrier and forces a timed respawn',()=>{
  const {s,c,p,run}=setup()
  const b=weaponOffset(0)
  clearLane(s)
  s.set([-23,0,16,0,0,0],b)
  s.set([-3,0,16],34)
  s.set([20,0,16],62)
  s.set([20,0,16],8)
  run()
  assert.equal(s[b+6],0)
  assert.equal(s[3],3)
  p[9]=1
  run(260)
  assert.equal(p[10],1)
  assert.ok(Math.abs(p[13]-.2)<.001)
  p[9]=0
  run()
  assert.equal(s[b+3],90)
  assert.equal(s[b+6],-1)
  assert.equal(s[b+9],s[0])
  for(let tick=0;tick<130&&!s[respawn+3];tick++)run()
  assert.equal(s[respawn+1],0)
  assert.equal(s[respawn+3],750)
  assert.equal(s[killer+3],0)
  assert.equal(s[3],-1)
  assert.equal(s[b+7],0)
  c.arena_recover(3)
  run(749)
  assert.equal(s[respawn+3],1)
  run()
  assert.equal(s[respawn+3],0)
  assert.ok(s.slice(62,68).every((v,j)=>v===[23,0,16,0,0,0][j]))
})
test('bludgeons transfer a heavy normal impulse without changing tangential velocity',()=>{
  const {s,run}=setup()
  const b=weaponOffset(0)
  s.set([-1.4,0,20,80,3,0,-1,500,0],b)
  s.set([0,0,20,0,3,0],8)
  run()
  assert.ok(s[11]>110)
  assert.ok(Math.abs(s[11]+4*s[b+3]-320)<.01)
  assert.ok(Math.abs(s[12]-3)<.02)
  assert.ok(s[b+3]>50)
})
test('only one payload fits and a spent shot becomes a roaming pickup again',()=>{
  const {s,p,run}=setup()
  clearLane(s)
  const b=weaponOffset(0),other=weaponOffset(1)
  s.set([-23,0,16],b)
  s.set([-23,0,16],other)
  run()
  assert.equal(s[b+6],0)
  assert.equal(s[other+6],-1)
  s.set([-35,3,30],other)
  p[9]=1
  run()
  p[9]=0
  run()
  assert.ok(s[b+3]>48&&s[b+3]<49)
  run(499)
  assert.equal(s[b+7],0)
  assert.ok(Math.abs(Math.hypot(...s.slice(b+3,b+6))-6)<.001)
})
test('an unspun ball drops briskly while keeping the original horizontal drag',()=>{
  const {s,run}=setup()
  s.set([0,0,20,10,0,0],8)
  run(500)
  assert.ok(Math.abs(s[10]-14.17)<.04)
  assert.ok(Math.abs(s[11]-4.06)<.02)
  let ticks=500
  while(s[13]<0&&ticks<1500){run();ticks++}
  assert.ok(ticks/250>4&&ticks/250<4.3)
})
test('floating arena, rebounds and clear goal from attacking side only',()=>{
  const {s,run}=setup()
  assert.deepEqual([...s.slice(14,20)],[120,70,48,50,16,4.5])
  s.set([49,0,16,30,0,0],8)
  run(12)
  assert.equal(s[1],0)
  run(9)
  assert.equal(s[1],1)
  run(500)
  s.set([51,0,16,-30,0,0],8)
  run(30)
  assert.equal(s[1],1)
  s.set([59.19,0,16,25,0,0],8)
  run()
  assert.ok(s[11]<0)
  s.set([48,4.5,16,25,0,0],8)
  run(22)
  assert.ok(s[11]<0)
})
test('a rear strike rebounds off the airframe and only the front catches',()=>{
  for(const facing of [1,-1]){
    for(const side of [1,-1]){
      const {s,p,run}=setup()
      s.set([facing,0,0],122)
      // The camera deliberately points away from the aircraft nose.
      p.set([-facing,0,0],6)
      s.set([-23+2*side,0,16,-20*side,0,0],8)
      run(12)
      if(facing===side)assert.equal(s[3],0)
      else{
        assert.equal(s[3],-1)
        assert.ok(s[11]*side>12)
        assert.ok(p[3]*side<0)
        run(55)
        assert.equal(s[3],-1)
      }
    }
  }
})
test('head-on interception transfers momentum and adds a one-second penalty',()=>{
  function receive(v){
    const f=setup()
    f.p[3]=15
    f.s.set([-23,0,16,v,0,0],8)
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
  assert.equal(s[140],s[0])
  assert.equal(s[141],0)
  assert.equal(s[142],1)
  assert.ok(Math.abs(s[145]-(p[2]-.82))<.001)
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
  s.set([-22,0,16,-8,0,0],62)
  run()
  assert.equal(s[3],3)
  assert.equal(p[10],0)
  assert.equal(s[141],-1,'a tackle does not emit a throw')
  assert.ok(p[3]<0)
  run(20)
  assert.equal(s[3],3)
  run(300)
  s.set([-23,0,16,10,0,0],20)
  s.set([-22,0,16,0,0,0],62)
  run()
  assert.equal(s[3],3,'a second tackle requires a clean separation')
  s[20]=-29
  run()
  s.set([-23,0,16,10,0,0],20)
  s.set([-22,0,16,0,0,0],62)
  run()
  assert.equal(s[3],0)
})
test('a mutual bump interrupts both pilots briefly and costs altitude',()=>{
  const {s,run}=setup()
  s[23]=4
  s.set([-22,0,16,-4,0,0],62)
  run()
  assert.equal(s[116],40)
  assert.equal(s[119],40)
  assert.ok(s[23]<0&&s[65]>0)
  run(40)
  assert.ok(s[22]<15.8&&s[64]<15.8)
  assert.equal(s[116]+s[119]+s[104]+s[107],0)
})
test('a direct bash disables an off-ball rival for one second and prevents a stun chain',()=>{
  const {s,run,c}=setup()
  s.set([10,0,0],23)
  s.set([-22,0,16,0,0,0],62)
  run()
  assert.equal(s[107],250)
  assert.ok(s[116]>0,'the attacker also loses control briefly')
  assert.equal(s[113],0)
  c.arena_recover(3)
  assert.equal(s[107],250)
  run(249)
  assert.ok(s[64]<12)
  assert.equal(s[107],1)
  run()
  assert.equal(s[107],0)
  s.set([-23,0,16,10,0,0],20)
  s.set([-22,0,16,0,0,0],62)
  run()
  assert.equal(s[107],0)
})
test('full charge bends toward camera up and the sight matches the actual shot',()=>{
  function fire(up){
    const {c,s,run}=setup()
    s[62]=55
    s[20]=20
    // Launch a little higher so the stronger inverted curve clears the rim.
    s[22]=18
    s.set([20,0,18],8)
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
  assert.ok(Math.abs(level[2]-17.18)<.4)
  assert.ok(inverted[2]<level[2]-4)
  assert.ok(fire([0,1,0])[1]>2)
  assert.ok(fire([0,-1,0])[1]<-2)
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
test('a seeded attack can screen the keeper, go wide, cut inside or trail the pilot',()=>{
  const {c,s,run}=setup(61)
  function play(seed){
    c.arena_reset_seeded(61,seed)
    run(190)
    s.set([22,0,16],20)
    s.set([31,0,16,0,0,0],34)
    s.set([15,-15,16],62)
    s.set([45,0,16,0,0,0],90)
    run()
    s.set([22,0,16],8)
    for(let i=0;i<600&&!s[109];i++)run()
    assert.equal(s[3],0)
    return {screen:s[115]===1,x:s[34],y:s[35],z:s[36]}
  }
  const plays=Array.from({length:32},(_,i)=>play(i+1))
  const screens=plays.filter(p=>p.screen).length
  assert.ok(screens>0&&screens<plays.length/2)
  assert.ok(plays.some(p=>p.y>15)&&plays.some(p=>p.y< -15))
  assert.ok(plays.some(p=>!p.screen&&p.x>25&&Math.abs(p.y)<7))
  assert.ok(plays.some(p=>p.x<22))
  assert.deepEqual(play(1),plays[0])
})
test('bot with an open teammate passes before shooting',()=>{
  const {s,run}=setup(61)
  run(190)
  s.set([30,0,16,0,0,0],34)
  s.set([30,0,16],8)
  s.set([38,10,16],20)
  s.set([-1,0,0],122)
  s.set([12,-15,16],62)
  run()
  assert.equal(s[3],1)
  for(let i=0;i<500&&s[3]!==0;i++)run()
  assert.equal(s[3],0)
})
test('bots finish a timed match with deterministic outcomes',()=>{
  const simulate=()=>{
    const {s,run}=setup(1)
    run(125000)
    assert.ok(s[5]>=0)
    assert.ok(s[1]+s[2]>0)
    return s
  }
  assert.deepEqual(simulate(),simulate())
})
