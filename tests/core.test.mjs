import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {worldSize,knockoutAward,isGoalie,weaponOffset,weaponCount,spawnOffset,respawn,respawnTicks,killer,knockoutCount,latestKnockout,
  lane,kickoffAge,scorer,assister,pilotStats,countdown,overtime} from '../web/match.js'
const module=new WebAssembly.Module(readFileSync('public/arena.wasm'))
function setup(mask=63,opening=false){
  const c=new WebAssembly.Instance(module).exports
  const s=new Float32Array(c.memory.buffer,c.arena_reset(mask),worldSize)
  const p=s.subarray(20,34)
  // Physics fixtures count live and goal-restart ticks, skipping the preflight hold.
  const run=(n=1)=>{for(let i=0;i<n;i++){
    while(s[countdown])c.arena_step()
    c.arena_step()
  }}
  if(!opening)positionForPlay(s,run)
  return {c,s,p,run}
}
function positionForPlay(s,run){
  // Isolate contact fixtures from the randomized opening formation.
  s[kickoffAge]=1500
  for(let i=0;i<6;i++){
    const side=i<3?1:-1
    s.set([side*(i%3===2?-44:-23),side*[0,16,-7][i%3],16,0,0,0],20+14*i)
  }
  for(let i=0;i<weaponCount;i++)s.set([-37,i*3,30,0,0,0],weaponOffset(i))
  run()
}
function clearLane(s){
  for(let i=1;i<6;i++)s.set([-44,i*3,18],20+14*i)
  for(let i=0;i<weaponCount;i++)s.set([-37,i*3,30,0,0,0],weaponOffset(i))
}
test('kickoff freezes the whole world for 750 ticks at the start and after scoring',()=>{
  const {c,s}=setup(63,true)
  for(const start of [0,1]){
    const frozen=s.slice(0,countdown)
    assert.equal(s[0],start)
    for(let n=750;n>0;n--){
      assert.equal(s[countdown],n)
      c.arena_step()
    }
    assert.equal(s[countdown],0)
    assert.deepEqual(s.slice(0,countdown),frozen)
    s.set([50.75,0,16,30,0,0],8)
    c.arena_step()
    for(let n=0;n<500;n++)c.arena_step()
  }
})
test('0:00 stays live across a catch and a preview until gold touches the floor',()=>{
  for(const wall of [[59.18,16,16,20,0,0],[0,-34.19,15,0,-20,0],[0,0,.81,0,0,-20],[0,0,47.19,0,0,20],[55.9,30.9,16,20,20,0]]){
    const {s,c,run}=setup()
    s[1]=2;s[0]=74999
    s[3]=0
    run(500)
    c.arena_shot(0)
    assert.equal(s[7],0)
    assert.equal(s[5],-1)
    s[3]=-1
    s.set(wall,8)
    run()
    assert.equal(s[5],wall[2]<1?0:-1)
  }
})
test('late scores use the resulting scoreline, with sudden death after a tying goal or tied floor',()=>{
  for(const [blue,orange,goal,winner] of [[0,0,true,0],[0,2,true,1],[0,1,true,-1],[0,0,false,-1]]){
    const {s,run}=setup()
    s[0]=74998;s[1]=blue;s[2]=orange
    s.set([0,0,30,0,0,0],8)
    run(30)
    assert.equal(s[5],-1)
    s.set(goal?[50.75,0,16,30,0,0]:[0,0,.81,0,0,-20],8)
    run()
    assert.equal(s[5],winner)
    if(winner!==-1)continue
    if(goal)run(500)
    assert.equal(s[overtime],1)
    assert.equal(s[countdown],750)
    s.set([0,0,.81,0,0,-20],8)
    run()
    assert.equal(s[5],-1)
    s.set([-50.75,0,16,-30,0,0],8)
    run()
    assert.equal(s[5],1)
  }
})
test('test flight keeps the arena bounds with pickups but no match clock or opponent',()=>{
  const {s,c,run,p}=setup()
  c.arena_test_flight()
  p.set([61,0,16,20,0,0])
  run(1000)
  assert.equal(s[countdown],0)
  assert.equal(s[7],300)
  assert.ok(p[0]<60&&p[3]<0)
  s.set([p[0]+1,p[1],p[2],0,0,0],8)
  run()
  assert.equal(s[3],0)
  c.arena_recover(0)
  assert.deepEqual([...p.slice(0,3)],[-23,0,16])
})
test('doubles keeps one center and one wing per side through goals and disables the extra seats',()=>{
  const {c,s,run}=setup(0,true)
  for(let seed=1;seed<=10;seed++){
    c.arena_reset_teams(0,seed,2)
    for(const team of [0,3]){
      assert.equal(Math.abs(s[lane+team])+Math.abs(s[lane+team+1]),1)
      assert.equal(s[respawn+team+2],-1)
    }
    s.set([50.75,0,16,30,0,0],8)
    run(501)
    assert.equal(s[1],1)
    run(1200)
    for(const i of [2,5]){
      assert.equal(s[respawn+i],-1)
      assert.notEqual(s[3],i)
      for(let k=0;k<weaponCount;k++)assert.notEqual(s[weaponOffset(k)+6],i)
      assert.equal(pilotStats(s,i).points,0)
    }
  }
  c.arena_reset(0)
  assert.deepEqual([...s.slice(respawn,respawn+6)],[0,0,0,0,0,0])
})
test('seeded openings rotate roles, keep gold free for three seconds and stage wing pickups',()=>{
  const {s,c,run}=setup(0,true)
  const roles=new Set(),depths=new Set(),offsets=new Set()
  for(let seed=1;seed<=24;seed++){
    c.arena_reset_seeded(0,seed)
    roles.add(s[lane]);depths.add(s[20]);offsets.add(s[21])
    for(const team of [0,3])assert.deepEqual([...s.slice(lane+team,lane+team+3)].sort(),[-1,0,1])
    const pickups=new Set()
    for(let i=0;i<900&&s[3]<0;i++){
      run()
      for(let k=0;k<4;k++){
        const owner=s[weaponOffset(k)+6]
        if(owner>=0)pickups.add(owner)
      }
    }
    assert.equal(pickups.size,4)
    assert.ok([...pickups].every(i=>s[lane+i]!==0))
    assert.ok(s[kickoffAge]>750)
    assert.ok(s.slice(respawn,respawn+6).every(t=>t===0))
  }
  assert.equal(roles.size,3)
  assert.ok(depths.size>20&&offsets.size>20)
})
test('the lower bank is open and the top and side boards still block aim',()=>{
  const {s,c,p}=setup()
  for(const [y,z,open] of [[0,5,true],[0,27,false],[11,16,false],[-11,16,false]]){
    p.set([25,y,z,0,0,0,1,0,0])
    const end=new Float32Array(c.memory.buffer,c.arena_aim(0),3)
    assert.ok(open?end[0]>59:end[0]<49)
  }
})
test('a direct shot can knock out two rivals in one tick, awarding one collateral and two KOs',()=>{
  const {s,run}=setup()
  clearLane(s)
  s.set([1,-.7,16],62)
  s.set([1,.7,16],76)
  run()
  const b=weaponOffset(0)
  s.set([0,0,16,90,0,0,-1,500,0],b)
  run()
  assert.equal(s[respawn+3],respawnTicks)
  assert.equal(s[respawn+4],respawnTicks)
  assert.equal(s[knockoutCount+latestKnockout(s)],2)
  assert.equal(pilotStats(s,0).knockouts,2)
  assert.equal(pilotStats(s,0).points,80)
  run(15)
  assert.equal(s[b+3],90)
  assert.equal(pilotStats(s,0).points,80)
})
test('one bludgeon passes through a carrier and a second opponent downrange',()=>{
  const {s,run}=setup()
  clearLane(s)
  s.set([0,0,16],62)
  s.set([9,0,16],76)
  s[3]=3
  run()
  const b=weaponOffset(0)
  const before=s.slice()
  s.set([-2,0,16,85,0,0,-1,500,0],b)
  run(36)
  assert.ok(s[respawn+3]>0&&s[respawn+4]>0)
  assert.equal(s[b+3],85)
  assert.equal(s[knockoutCount+4],2)
  assert.equal(pilotStats(s,0).points,100)
  assert.equal(knockoutAward(s,before,0),'CARRIER KO')
  assert.ok(s[8]>4&&s[10]<15)
})
test('carrier KO awards 60 for gold, 40 for violet or empty, on either team',()=>{
  for(const shooter of [0,3])for(const payload of ['gold','violet','empty']){
    const {s,run}=setup()
    const victim=3-shooter,side=shooter===0?1:-1
    s.set([0,0,16],20+14*victim)
    s.set([0,0,35],8)
    if(payload==='gold')s[3]=victim
    if(payload==='violet')s[weaponOffset(1)+6]=victim
    run()
    const before=s.slice()
    s.set([-side*1.4,0,16,90*side,0,0,-1,500,shooter],weaponOffset(0))
    run(5)
    assert.equal(pilotStats(s,shooter).knockouts,1)
    assert.equal(pilotStats(s,shooter).points,payload==='gold'?60:40)
    assert.equal(knockoutAward(s,before,shooter),payload==='gold'?'CARRIER KO':'')
    assert.equal(knockoutAward(s,before,victim),'')
  }
})
test('goalie bonus uses the distance from gold to the defended ring at impact',()=>{
  // The hit occurs halfway through the tick. The last two shots cross
  // the 30 m boundary after impact but before the next frame.
  const cases=[
    [0,0,16,0,40],[-50,0,16,0,40],
    [20,0,16,0,80],[19.99,0,16,0,40],
    [26,18,16,0,80],[26,18.1,16,0,40],
    [50,0,47,0,40],[50,0,45,0,80],
    [19.9,0,16,37,40],[20.1,0,16,-37,80]
  ]
  for(const map of [0,1])for(const shooter of [0,3])for(const [x,y,z,vx,points] of cases){
    const {s,c,run}=setup()
    c.arena_set_map(map)
    const keeper=3-shooter,side=shooter===0?1:-1
    for(let i=0;i<6;i++)if(i!==keeper&&i!==shooter)s[respawn+i]=-1
    s.set([side*44,0,16],20+14*keeper)
    run()
    assert.ok(isGoalie(s,keeper))
    s.set([side*x,y,z,side*vx,0,0],8)
    s.set([side*42.7,0,16,90*side,0,0,-1,500,shooter],weaponOffset(0))
    const before=s.slice()
    run()
    assert.equal(pilotStats(s,shooter).points,points,'gold at '+[side*x,y,z,side*vx])
    assert.equal(knockoutAward(s,before,shooter),points===80?'GOALIE KO':'')
    assert.equal(s[324+keeper/3],-1,'a regular KO still releases the crease')
  }
})
test('a high goalie carrying gold outside the bonus range still earns only the carrier bonus',()=>{
  const {s,run}=setup()
  s[respawn+5]=-1
  s.set([44,0,47],62)
  s[3]=3
  run()
  assert.ok(isGoalie(s,3))
  const before=s.slice()
  s.set([42.7,0,47,90,0,0,-1,500,0],weaponOffset(0))
  run()
  assert.equal(pilotStats(s,0).points,60)
  assert.equal(knockoutAward(s,before,0),'CARRIER KO')
})
test('only the active home goalie gets the nearby bonus before the crease transfers',()=>{
  for(const shooter of [0,3])for(const carrier of [false,true])for(const first of [false,true]){
    const {s,run}=setup()
    const keeper=3-shooter,side=shooter===0?1:-1
    const victim=first?keeper:keeper+1
    s.set([side*26,9,16],20+14*(keeper+2))
    s.set([side*44,0,16],20+14*keeper)
    s.set([side*44,6,16],20+14*(keeper+1))
    s.set([side*28,10,16],8)
    if(carrier)s[3]=victim
    run()
    assert.ok(isGoalie(s,keeper))
    const before=s.slice()
    s.set([side*42.6,first?0:6,16,90*side,0,0,-1,500,shooter],weaponOffset(0))
    run(5)
    assert.equal(s[killer+victim],shooter)
    assert.ok(isGoalie(s,first?keeper+1:keeper))
    const stats=pilotStats(s,shooter)
    assert.equal(stats.knockouts,1)
    assert.equal(stats.points-stats.onTarget*10,(first?80:40)+(carrier?20:0))
    const label=first?(carrier?'GOALIE + CARRIER KO':'GOALIE KO'):(carrier?'CARRIER KO':'')
    assert.equal(knockoutAward(s,before,shooter),label)
    assert.equal(knockoutAward(s,before,victim),'')
  }
})
test('after a wall bank only the first rival is destroyed',()=>{
  const {s,run}=setup()
  clearLane(s)
  s.set([54,0,16],62)
  s.set([49,0,16],76)
  run()
  const b=weaponOffset(0)
  s.set([59.4,0,16,90,0,0,-1,500,0],b)
  run(40)
  assert.ok(s[respawn+3]>0)
  assert.equal(s[respawn+4],0)
  assert.equal(s[b+7],0)
  assert.equal(pilotStats(s,0).knockouts,1)
})
test('a catch or a deflection stopping a predicted goal earns one save',()=>{
  for(const face of [-1,1]){
    const {s,p,run}=setup()
    clearLane(s)
    p.set([25,0,16])
    s.set([40,0,16],62)
    s[131]=face
    run()
    s[3]=0
    p[10]=1
    run(180)
    assert.equal(pilotStats(s,0).points,10)
    assert.equal(pilotStats(s,0).accuracy,'100%')
    assert.equal(pilotStats(s,3).points,80)
    assert.equal(pilotStats(s,3).saves,1)
    assert.equal(pilotStats(s,3).saveShare,'100%')
    assert.equal(s[3],face===-1?3:-1)
    assert.equal(s[1],0)
  }
})
test('a wide shot and an ordinary catch earn no shooting or save points',()=>{
  const {s,p,run}=setup()
  clearLane(s)
  p.set([25,17,16])
  s.set([40,17,16],62)
  run()
  s[3]=0
  p[10]=1
  run(180)
  assert.equal(s[3],3)
  assert.equal(pilotStats(s,0).accuracy,'0%')
  assert.equal(pilotStats(s,0).points,0)
  assert.equal(pilotStats(s,3).saves,0)
})
test('a pass followed by a goal gives separate credit that survives kickoff',()=>{
  const {s,p,run}=setup()
  clearLane(s)
  p.set([12,0,16])
  p[8]=.12
  s.set([24,0,16],34)
  s[125]=-1
  run()
  s[3]=0
  p[10]=.3
  for(let i=0;i<230&&s[3]!==1;i++)run()
  assert.equal(s[3],1)
  s[44]=1
  for(let i=0;i<350&&!s[4];i++)run()
  assert.equal(s[1],1)
  assert.equal(s[scorer],1)
  assert.equal(s[assister],0)
  assert.equal(pilotStats(s,1).points,110)
  assert.equal(pilotStats(s,0).points,25)
  run(500)
  assert.equal(pilotStats(s,1).goals,1)
  assert.equal(pilotStats(s,0).assists,1)
  assert.equal(s[scorer],-1)
})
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
test('six bludgeons stage between the goals at kickoff and in Test Flight',()=>{
  for(const map of [0,1])for(const practice of [false,true]){
    const {c,s,run}=setup(63,true)
    if(practice)c.arena_test_flight()
    c.arena_set_map(map)
    run(250)
    const sites=new Set()
    for(let k=0;k<weaponCount;k++){
      const b=weaponOffset(k)
      assert.ok(Math.abs(s[b])<=s[17]-10)
      sites.add(s[b]+','+s[b+1])
      assert.deepEqual([...s.slice(b+2,b+7)],[s[18],0,0,0,-1])
    }
    assert.deepEqual(sites,new Set(['-40,-27','-40,27','40,-27','40,27','0,-27','0,27']))
  }
})
test('a defender keeps the crease from floor to ceiling until crossing the horizontal radius',()=>{
  for(const map of [0,1])for(const end of [0,1]){
    const {c,s,run}=setup()
    c.arena_set_map(map)
    const side=end?1:-1,home=end*3
    const place=(i,x,y,z)=>s.set([side*x,y,z,0,0,0],20+14*i)
    for(let i=0;i<6;i++)place(i,0,i*4,16)
    run()
    place(home+1,40,8,.6)
    run()
    assert.equal(s[324+end],home+1)
    place(home,44,-6,16)
    place(home+1,40,8,47.4)
    run()
    assert.equal(s[324+end],home+1,'altitude preserves entry priority')
    place(home+1,40,10,47.4)
    run()
    assert.equal(s[324+end],home,'a diagonal exit hands off the role')
    place(home,36.5,0,47.4)
    run()
    assert.equal(s[324+end],home,'the boundary is inclusive')
    place(home,36.49,0,47.4)
    run()
    assert.equal(s[324+end],-1)
  }
})
test('only defenders queue for each crease and inherit double reach in entry order',()=>{
  for(const end of [0,1]){
    const {s,run}=setup()
    const side=end?1:-1,home=end*3,attacker=3-home
    const place=(i,x,y)=>s.set([side*x,y,16,0,0,0],20+14*i)
    for(let i=0;i<6;i++)place(i,0,i*4)
    s.set([0,0,38,0,0,0],8)
    run()
    place(attacker,44,0)
    run()
    assert.equal(s[324+end],-1)
    s.set([side*46.5,0,16,0,0,0],8)
    run()
    assert.equal(s[3],-1,'attacker has ordinary reach')
    place(home+1,44,-6)
    run()
    place(home,44,6)
    run()
    assert.equal(s[324+end],home+1)
    place(home+1,30,-6)
    run()
    assert.equal(s[324+end],home)
    s.set([side*41.5,6,16,0,0,0],8)
    run()
    assert.equal(s[3],home)
    place(home,30,6)
    run()
    assert.equal(s[324+end],-1,'attacker cannot inherit the role')
  }
})
test('the usual keeper bot moves upfield behind a teammate in goal and returns when needed',()=>{
  for(const end of [0,1])for(const map of [0,1]){
    const {c,s,run}=setup()
    c.arena_set_map(map)
    const side=end?1:-1,home=3*end,bot=home+2,k=20+14*bot
    for(let i=0;i<6;i++)s.set([0,i*4,16,0,0,0],20+14*i)
    s[3]=home+1
    s.set([side*48,0,16],20+14*home)
    run()
    s.set([side*44,5,16],k)
    c.arena_set_external(bot,0)
    run(650)
    assert.equal(s[324+end],home)
    assert.ok(side*s[k]<32,'bot vacates the covered goal')
    s[20+14*home]=side*20
    run(1150)
    assert.equal(s[324+end],bot,'bot covers the vacated goal')
  }
})
test('front contact bumps gold on the last protected tick then catches normally',()=>{
  const {s,p,run}=setup()
  s[kickoffAge]=749
  p[3]=8
  s.set([-22,0,16,0,0,0],8)
  run()
  assert.equal(s[3],-1)
  assert.ok(s[11]>10)
  run(46)
  s.set([-22,0,16,0,0,0],8)
  run()
  assert.equal(s[3],0)
})
test('mid-play recoveries and knockouts use the home wings, even for the kickoff center',()=>{
  for(const size of [2,3])for(const team of [0,3])for(const map of [0,1]){
    const {s,c,run}=setup(63,true)
    const start=i=>s.slice(spawnOffset(i),spawnOffset(i)+3)
    const pos=i=>s.slice(20+14*i,23+14*i)
    for(let seed=1;seed<=12;seed++){
      c.arena_reset_teams(63,seed,size)
      c.arena_set_map(map)
      const center=team+s.slice(lane+team,lane+team+size).indexOf(0)
      assert.ok(Math.abs(start(center)[1])<4)
      s[countdown]=0
      c.arena_recover(center)
      assert.deepEqual(pos(center),start(center))
      assert.ok(Math.abs(pos(center)[1])>10)
      const wing=team+(center-team+1)%size
      if(size===2)assert.ok(pos(center)[1]*pos(wing)[1]<0,'take the free wing')
      // Simulate a single shot taking the whole team out at once.
      const cluster=[[0,-.8,11.5],[0,.8,11.5],[0,0,13]]
      for(let j=0;j<size;j++)s.set(cluster[j],20+14*(team+j))
      run()
      s.set([-.08,0,12,90,0,0,-1,500,3-team],weaponOffset(0))
      run()
      const preview=Array.from({length:size},(_,j)=>start(team+j))
      for(const [j,spot] of preview.entries()){
        assert.equal(s[respawn+team+j],respawnTicks)
        assert.ok(Math.abs(spot[1])>10&&spot[0]*(team?1:-1)>26&&spot[2]===s[18])
        for(const other of preview.slice(0,j))assert.ok(Math.hypot(spot[0]-other[0],spot[1]-other[1])>3)
      }
      run(respawnTicks)
      for(const [j,spot] of preview.entries())assert.deepEqual(pos(team+j),spot)
    }
  }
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
  const launchVelocity=s.slice(b+3,b+6)
  assert.ok(Math.abs(Math.hypot(...launchVelocity)-90)<.001&&launchVelocity[0]>89.9)
  assert.equal(s[b+6],-1)
  assert.equal(s[b+9],s[0])
  for(let tick=0;tick<130&&!s[respawn+3];tick++)run()
  assert.equal(s[respawn+1],0)
  assert.equal(s[respawn+3],4*250)
  const spawn3=s.slice(spawnOffset(3),spawnOffset(3)+3)
  assert.ok(Math.abs(spawn3[1])>10)
  assert.equal(s[killer+3],0)
  assert.equal(s[3],-1)
  assert.ok(s[b+7]>0)
  assert.ok(s[11]>40&&s[13]<-8)
  c.arena_recover(3)
  run(25)
  assert.ok(s[8]>24&&s[10]<14)
  assert.deepEqual(s.slice(b+3,b+6),launchVelocity,'no second impulse from the released ball')
  run(725)
  assert.equal(s[respawn+3],250)
  run(249)
  assert.equal(s[respawn+3],1)
  run()
  assert.equal(s[respawn+3],0)
  assert.deepEqual(s.slice(62,65),spawn3)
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
test('only one payload fits and a shot refills its station after 20 live seconds',()=>{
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
  assert.equal(s[b+6],-2)
  run(4500)
  assert.equal(s[b+6],-2)
  run()
  assert.deepEqual([...s.slice(b,b+7)],[-40,-27,16,0,0,0,-1])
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
test('angled shots clearing the rim score once and match the sight at both ends of both maps',()=>{
  for(const map of [0,1])for(const side of [-1,1])for(const [y,z] of [[1,0],[-1,0],[0,1],[0,-1],[.8,.6]]){
    const {c,s,run}=setup()
    c.arena_set_map(map)
    const i=side===1?0:3
    for(let k=0;k<6;k++)if(k!==i)s[respawn+k]=-1
    s.set([side*47,1.23*y,16.82+1.23*z,0,0,0,side,.65*y,.65*z,0,1],20+14*i)
    s[3]=i
    const shot=new Float32Array(c.memory.buffer,c.arena_shot(i),95)
    // The ball is inside the opening at the hoop, then drifts outward as
    // its tail clears. It never touches the wire, even at closest approach.
    const ticks=Math.round(shot[93]*250)
    assert.ok(ticks>0&&ticks<50)
    for(let t=0;t<ticks;t++){
      assert.equal(s[1]+s[2],0)
      run()
      const radial=Math.hypot(s[9],s[10]-s[18])
      assert.ok(Math.hypot(side*s[8]-s[17],radial-s[19])>.8+.23+.06)
    }
    assert.ok(Math.hypot(shot[91],shot[92]-s[18])>s[19]-.23-.8)
    assert.equal(s[1+i/3],1)
    assert.equal(shot[94],1)
    assert.equal(s[scorer],i)
    assert.equal(pilotStats(s,i).onTarget,1)
    assert.equal(pilotStats(s,i).points,110)
    run(5)
    assert.equal(s[1]+s[2],1)
  }
})
test('a rear bump can finish a crossing, while a catch short of the line stops it',()=>{
  for(const side of [-1,1])for(const catchBall of [true,false]){
    const {s,run}=setup()
    const i=side===1?0:3
    for(let k=0;k<6;k++)if(k!==i)s[respawn+k]=-1
    const slot=20+14*i
    s.set([side*49.38,0,16,side*20,0,0],slot)
    s.set([catchBall?side:-side,0,0],122+3*i)
    run()
    s.set([side*50.77,0,16,side,0,0],8)
    s[slot]=side*49.46
    run()
    assert.equal(s[3],catchBall?i:-1)
    if(!catchBall)assert.ok(side*s[8]>50.8)
    assert.equal(s[1+i/3],catchBall?0:1)
  }
})
test('a keeper can stop a goal only before the whole ball crosses, even within one tick',()=>{
  for(const side of [-1,1])for(const offset of [-.035,.035]){
    const {s,run}=setup()
    const keeper=side===1?3:0
    for(let i=0;i<6;i++)if(i!==keeper)s[respawn+i]=-1
    // The near edge of the keeper's 2.7 m reach is 3.5 cm either side
    // of full clearance. Both contacts and the crossing fall in one step.
    s.set([side*(50.8+2.7+offset),0,16],20+14*keeper)
    run()
    s.set([side*50.73,0,16,side*38,0,0],8)
    run()
    assert.equal(s[3],offset<0?keeper:-1)
    assert.equal(s[side===1?1:2],offset<0?0:1)
  }
})
test('a free ball passing outside the ring or back to front never scores',()=>{
  for(const side of [-1,1])for(const reverse of [true,false]){
    const {s,run}=setup()
    s.set([side*(reverse?52:48),reverse?0:5.7,16,side*(reverse?-30:30),0,0],8)
    run(36)
    assert.ok(reverse?side*s[8]<49:side*s[8]>51)
    assert.equal(s[1]+s[2],0)
  }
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
test('a pilot can take gold from a friendly bot only against all-bot opposition',()=>{
  function clash(taker,carrier,humans,speed=6){
    const {c,s,run}=setup()
    for(let i=0;i<6;i++)c.arena_set_external(i,Number(humans.includes(i)))
    s.set([0,0,16,speed,0,0],20+14*taker)
    s.set([1,0,16,0,0,0],20+14*carrier)
    s[3]=carrier
    run()
    return s
  }
  for(const team of [0,3]){
    const rival=3-team
    for(const [pilot,mate] of [[team,team+1],[team+2,team]]){
      const taken=clash(pilot,mate,[pilot])
      assert.equal(taken[3],pilot)
      assert.equal(taken[141],-1)
      assert.equal(taken[30+14*mate],0)
      assert.equal(clash(pilot,mate,[pilot],1)[3],mate,'a brush cannot steal')
      assert.equal(clash(pilot,mate,[mate])[3],mate,'bot cannot steal from a friendly human')
      assert.equal(clash(pilot,mate,[])[3],mate,'bots cannot steal from each other')
      assert.equal(clash(pilot,mate,[pilot,mate])[3],mate,'human carrier protected')
      assert.equal(clash(pilot,mate,[pilot,rival])[3],mate,'human opponent disables friendly steals')
      assert.equal(clash(pilot,rival,[pilot,rival])[3],pilot,'ordinary PvP tackle')
    }
  }
})
test('a bot teammate keeps normal catch protection and a friendly collision cannot bash',()=>{
  const {s,run}=setup(1)
  s.set([0,0,16,0,0,0],34)
  s.set([0,0,16,0,0,0],8)
  run()
  assert.equal(s[3],1)
  s.set([s[34]-1,s[35],s[36],9,0,0],20)
  run()
  assert.equal(s[3],1)
  assert.equal(s[105],0)
  const open=setup(1)
  open.s.set([0,0,16,12,0,0],20)
  open.s.set([1,0,16,0,0,0],34)
  open.run()
  assert.equal(open.s[105],0)
  assert.equal(open.s[3],-1)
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
    positionForPlay(s,run)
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
  assert.equal(pilotStats(s,1).attempts,0)
})
test('both bot teams scale acceleration with the usual clock and ball physics',()=>{
  const {c,s,run}=setup(0,true)
  for(const team of [0,3])for(const loaded of [false,true]){
    const sample=scale=>{
      c.arena_set_thrust(scale)
      c.arena_reset_teams(0,13,3)
      assert.equal(c.arena_thrust(),scale)
      assert.equal(s[countdown],750)
      for(let i=0;i<6;i++)if(i!==team)s[respawn+i]=-1
      s[kickoffAge]=1500
      const k=20+14*team
      s.set([team?20:-20,0,16,0,0,0],k)
      s.set([0,0,16,0,0,0],8)
      if(loaded){s[3]=team;s[k+13]=1}
      run()
      return {speed:Math.hypot(...s.slice(k+3,k+6)),clock:s[7],gold:s.slice(8,14)}
    }
    const normal=sample(1)
    for(const scale of [1.25,1.5]){
      const trial=sample(scale)
      assert.ok(Math.abs(trial.speed/normal.speed-scale)<.001)
      assert.equal(normal.clock,trial.clock)
      if(!loaded)assert.deepEqual(normal.gold,trial.gold)
    }
  }
})
test('bot breakaways release from farther out on both maps and stay in the attacking half',()=>{
  const {s,c,run}=setup(0,true)
  for(const map of [0,1])for(const i of [0,3]){
    const side=i===0?1:-1
    let longShots=0
    for(let seed=1;seed<=16;seed++){
      c.arena_reset_seeded(0,seed)
      c.arena_set_map(map)
      s[kickoffAge]=1500
      for(let j=0;j<6;j++)if(i!==j)s[respawn+j]=-1
      s[3]=i
      s.set([side*5,0,16.82,side*10,0,0],20+14*i)
      for(let tick=0;tick<1300&&s[3]===i;tick++)run()
      assert.equal(s[141],i)
      assert.equal(pilotStats(s,i).attempts,1)
      const x=side*s[143],y=s[144],z=s[145]
      assert.ok(x>0)
      if(Math.hypot(x-s[17],y,z-s[18])>=20)longShots++
      if(map&&x<35.8)assert.ok(Math.abs(y)>8.8||z>26.8,'clear the tower')
    }
    assert.ok(longShots>=8,'at least half the breakaways shoot from 20 m or more')
  }
})
test('bot aim depends on range, pressure and selected level, with no release-time dice roll',()=>{
  const {c,s,p,run}=setup(62,true)
  function drill(level,distance,pressured){
    let shots=0,hits=0
    for(let seed=1;seed<=96;seed++){
      c.arena_reset_seeded(62,seed)
      c.arena_set_bot_aim(level)
      s[kickoffAge]=1500
      clearLane(s)
      const pos=[50-distance,0,16.82]
      if(pressured)s.set([pos[0]-1,3,16],62)
      // Settle the staged positions before presenting the ball. Otherwise the
      // defender can sweep through it while teleporting from the kickoff lane.
      p.set(pos)
      s.set([0,0,38,0,0,0],8)
      run()
      s.set([pos[0]+.5,0,pos[2],0,0,0],8)
      run()
      assert.equal(s[3],0)
      p[12]=3
      // Hold the shooter in a fixed position so each seeded attempt
      // differs only by its aim, with the same line to goal.
      for(let i=0;i<250&&s[3]===0;i++){
        p.set(pos)
        p.fill(0,3,6)
        run()
      }
      assert.equal(s[141],0)
      const speed=12+26*s[142]
      for(let j=0;j<3;j++){
        const launch=p[6+j]*speed+p[3+j]*.65
        // The solver advances the ball by 4 ms, including spin and drag.
        assert.ok(Math.abs(s[11+j]-launch)<.12)
      }
      const stats=pilotStats(s,0)
      hits+=stats.onTarget
      shots+=stats.attempts
    }
    assert.equal(shots,96,'a rim bounce or short attempt must count')
    return hits
  }
  const standard=drill(1,16,true)
  assert.ok(standard>0&&standard<96)
  assert.ok(drill(1,8,true)>standard)
  assert.ok(drill(1,16,false)>standard)
  assert.ok(drill(0,16,true)<standard)
  assert.ok(drill(2,16,true)>standard)
  assert.equal(drill(1,16,true),standard)
})
test('a manual shot striking the front of the ring counts as a miss at every bot level',()=>{
  const shots=[0,1,2].map(level=>{
    const {c,s,p,run}=setup()
    c.arena_set_bot_aim(level)
    clearLane(s)
    p.set([30,4.5,16.82])
    s[3]=0
    p[10]=1
    const path=new Float32Array(c.memory.buffer,c.arena_shot(0),95)
    assert.equal(path[93],0)
    run(200)
    assert.ok(s[11]<0)
    assert.equal(pilotStats(s,0).accuracy,'0%')
    assert.equal(pilotStats(s,0).points,0)
    return [...s.slice(8,14)]
  })
  assert.deepEqual(shots[0],shots[1])
  assert.deepEqual(shots[1],shots[2])
})
test('a stationary carrier keeps last play live even after a long hold',()=>{
  const {s,run}=setup()
  s[0]=74999;s[1]=1;s[3]=0
  run(15000)
  assert.equal(s[5],-1)
  assert.equal(s[3],0)
  s[22]=1.5
  run()
  assert.equal(s[5],0)
})
test('bots finish a timed match with deterministic outcomes',()=>{
  const simulate=()=>{
    const {s,run}=setup(0,true)
    run(125000)
    assert.ok(s[5]>=0)
    assert.ok(s[1]+s[2]>0)
    return s
  }
  assert.deepEqual(simulate(),simulate())
})

test('seeker leads a moving rival once, preserves launch speed and ignores teammates and wide targets',()=>{
  function fire(y,vy){
    const {s,p,run}=setup()
    clearLane(s)
    const b=weaponOffset(0)
    s.set([-23,0,16,0,0,0],b)
    s.set([7,y,16,0,vy,0],62)
    s.set([-8,0,16],34)
    run()
    assert.equal(s[b+6],0)
    p[10]=1
    run()
    const v=s.slice(b+3,b+6)
    s[66]=-vy
    run(15)
    assert.deepEqual(s.slice(b+3,b+6),v)
    assert.ok(Math.abs(Math.hypot(...v)-90)<.001)
    return v[1]
  }
  assert.ok(Math.abs(fire(0,9)-1.8)<.02)
  const capped=fire(8,30)
  assert.ok(capped>5.8&&capped<6.3)
  assert.equal(fire(24,0),0)
})

test('a quick return tackle flicks gold away, leaving other pilots free to catch',()=>{
  function clash(seed,delay){
    const {s,c,run}=setup()
    c.arena_reset_seeded(63,seed)
    positionForPlay(s,run)
    s[3]=0
    s.set([-22,0,16,-6,0,0],62)
    run()
    assert.equal(s[3],3)
    s.set([-29,0,16,0,0,0],20)
    s.set([-22,0,16,0,0,0],62)
    run(delay-1)
    s.set([-23,0,16,6,0,0],20)
    s[72]=.5;s[71]=1
    run()
    return {s,run}
  }
  const early=clash(42,20)
  assert.equal(early.s[3],-1,'quick reversal can dislodge during normal tackle protection')
  // Hold gold inside the previous owner's reach to check the exact pickup delay.
  for(let tick=1;tick<=70;tick++){
    early.s.set([early.s[20]+.5,early.s[21],early.s[22],0,0,0],8)
    early.run()
    assert.equal(early.s[3],tick<70?-1:0)
  }
  const {s,run}=clash(42,125)
  assert.equal(s[3],-1)
  assert.equal(s[72],0)
  assert.equal(s[141],-1)
  assert.ok(Math.abs(s[12])>9&&s[13]>1)
  assert.deepEqual(clash(42,125).s.slice(11,14),s.slice(11,14))
  assert.notDeepEqual(clash(7,125).s.slice(11,14),s.slice(11,14))
  assert.equal(clash(42,126).s[3],3,'ordinary tackle lock still applies')
  // Put a third pilot directly in the loose ball's path.
  const side=Math.sign(s[12])
  s.set([s[8],side*3,s[10]+.6],34)
  s.set([0,-side,0],125)
  run(45)
  assert.equal(s[3],1)
})
test('rapid return passes pop free on either team, ordinary passes and slower returns still work',()=>{
  for(const other of [1,3])for(const delay of [0,130]){
    const {s,run}=setup()
    const k=20+other*14
    s.set([0,0,16],20)
    s.set([4,0,16],k)
    s.set([-1,0,0],122+other*3)
    s.set([-1,0,0],k+6)
    s[3]=0
    run()
    s[30]=.6
    for(let i=0;i<60&&s[3]!==other;i++)run()
    assert.equal(s[3],other)
    run(delay)
    s[k+10]=.6
    run(45)
    assert.equal(s[3],delay?0:-1)
    if(!delay){
      assert.ok(Math.abs(s[12])>9)
      assert.ok(s[13]>0)
    }
  }
})
