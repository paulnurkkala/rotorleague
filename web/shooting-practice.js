import {countdown,kickoffAge,respawn,spawnOffset,weaponCount,weaponOffset,statsOffset,iceTick} from './match.js'

export const shootingLevels=[
  {name:'1v1',detail:'Beat the keeper',seconds:10,speed:0},
  {name:'Wide angles',detail:'Alternate wings',seconds:8,speed:8,wide:true},
  {name:'Breakaway',detail:'Outrun a defender',seconds:7,speed:10,chase:true},
  {name:'Crossfire',detail:'Dodge a bludgeon',seconds:6,speed:11,armed:true},
  {name:'Overdrive',detail:'All threats',seconds:5,speed:13,wide:true,chase:true,armed:true}
]
export const quota=3
export const unlocked=progress=>Math.min(shootingLevels.length,1+Math.floor(progress/quota))

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
const violet=weaponOffset(0)
function face(s,i,x,y,z){
  const k=20+14*i
  const dx=x-s[k],dy=y-s[k+1],dz=z-s[k+2],len=Math.hypot(dx,dy,dz)||1
  s.set([dx/len,dy/len,dz/len],k+6)
  s.set(s.subarray(k+6,k+9),122+3*i)
}

// Only the keeper and bludgeon pilot have scripted movement. The normal
// match drives the pursuit bot, tackles, charge, flight, catches and goals.
export function shootingPractice(core,s,resetFlight,level=1,progress=0,random=Math.random){
  const stats={ticks:0,attempts:0,goals:0,saves:0,knockouts:0,streak:0,best:0}
  // Replaying a cleared mode starts a fresh set without losing the unlock.
  const saved=()=>progress>=level*quota&&level<shootingLevels.length?0:clamp(progress-(level-1)*quota,0,quota)
  let made=saved()
  let mode,side=random()<.5?-1:1,start,heading,phase,release,result,rest,promote
  function spawn(i,pos){
    s.set(pos,spawnOffset(i))
    core.arena_recover(i)
  }
  function next(retry=false){
    if(promote&&level<shootingLevels.length){
      level++
      made=saved()
      retry=false
    }
    mode=shootingLevels[level-1]
    if(!retry){
      side=-side
      const width=mode.wide?8+random()*6:level===1?0:random()*5
      start=[level===1?25:21+random()*7,side*width,level===1?9.2:8+random()*6]
      // Back up along the approach by about one second of loaded coasting
      // distance. A full charge still brings the pilot into the shooting lane.
      heading=Math.atan2(-start[1],s[17]-start[0])
      start[0]-=.65*mode.speed*Math.cos(heading)
      start[1]-=.65*mode.speed*Math.sin(heading)
      phase=random()*Math.PI*.6
    }
    result=''
    promote=false
    rest=release=0
    core.arena_reset(63)
    s[countdown]=0
    s[kickoffAge]=1500
    for(let i=0;i<weaponCount;i++)s[weaponOffset(i)+6]=-2
    spawn(0,start)
    spawn(3,[47,side*2.5,16])
    if(mode.speed){
      // Set momentum once. Pilot input and flight physics take over immediately.
      s.set([mode.speed*Math.cos(heading),mode.speed*Math.sin(heading),0],23)
      face(s,0,s[17],0,s[22])
      s[32]=1
      s.set([0,-side*2,.6],65)
    }
    for(const i of [1,2])s[respawn+i]=-1
    if(mode.chase){
      spawn(4,[start[0]-(level===5?23:28),start[1]-side*3,start[2]+1])
      s.set([mode.speed+2,s[24],0],79)
      core.arena_set_external(4,0)
    }else s[respawn+4]=-1
    if(mode.armed){
      spawn(5,[34,-side*18,15])
      s[93]=-side*5
      s[violet+6]=5
    }else s[respawn+5]=-1
    resetFlight(heading)
    s[3]=0
    s[33]=1
    core.arena_step()
  }
  function steer(k,target,speed,accel){
    const v=clamp((target-s[k])*5,-speed,speed)
    s[k+3]+=clamp(v-s[k+3],-accel,accel)
    s[k]+=s[k+3]/250
  }
  function guard(){
    const t=s[0]/250
    // Shade the carrier, then commit to a dive after seeing the release.
    // Read the moving ball, never the player's aim or predicted endpoint.
    let y=side*(3.3-.27*level)*Math.cos(t*(1.5+.16*level)+phase)+s[9]*.10
    let z=16+Math.sin(t*2+phase)*1.4
    const dive=release&&s[0]-release>=125-level*7&&s[11]>0
    if(dive){
      const lead=clamp((s[62]-s[8])/s[11],0,.16)
      y=clamp(s[9]+s[12]*lead,-3.4,3.4)
      z=clamp(s[10]+s[13]*lead,12.6,19.4)
    }
    const x=47-.8*Math.sin(t*2+phase)
    const speed=dive?3+level*.75:5
    const accel=(dive?7+level*1.25:14)/250
    steer(62,x,speed,accel)
    steer(63,y,speed,accel)
    steer(64,z,speed,accel)
    face(s,3,s[8],s[9],s[10])
  }
  function attack(){
    const fire=level===5?350:595
    const t=s[0]/250
    s[93]=-side*5*Math.cos(t)
    s[94]=side*5*Math.sin(t)
    s[90]+=s[93]/250
    s[91]+=s[94]/250
    if(s[0]<fire-65)face(s,5,s[20],s[21],s[22])
    s[99]=s[0]>=fire-150&&s[0]<fire?1:0
  }
  function finish(reason){
    result=reason
    rest=340
    stats.attempts++
    if(reason==='GOAL'){
      stats.goals++
      stats.best=Math.max(stats.best,++stats.streak)
      if(made<quota){
        made++
        progress=Math.max(progress,(level-1)*quota+made)
        promote=made===quota
      }
    }else{
      stats.streak=0
      if(reason==='SAVED')stats.saves++
      if(reason==='KNOCKOUT')stats.knockouts++
    }
  }
  function step(advance){
    stats.ticks++
    if(rest){
      if(!--rest)next()
      return
    }
    if(!s[respawn]&&!s[104]&&!s[116])advance()
    if(!s[107]&&!s[119])guard()
    if(mode.armed&&!s[109]&&!s[121])attack()
    core.arena_step()
    if(!release&&s[141]===0)release=s[140]
    if(s[1])return finish('GOAL')
    if(s[iceTick])return finish('ICING')
    if(s[respawn]>0&&!release)return finish('KNOCKOUT')
    if(s[3]>=3)return finish(release?'SAVED':'STRIPPED')
    if(!release){
      if(s[0]>=mode.seconds*250)return finish('TIME UP')
      return
    }
    for(let i=3;i<6;i++)if(s[statsOffset(i)+4])return finish('SAVED')
    // Any shot released before the buzzer can still finish, including banks.
    if(s[2]||s[3]===0||s[0]-release>=750)return finish('WIDE')
  }
  next()
  return {step,repeat:()=>next(true),status:()=>({...stats,kind:'shooting',level,name:mode.name,
    progress,made,quota,promote,next:shootingLevels[level]?.name,round:stats.attempts+(rest?0:1),
    remaining:Math.max(0,mode.seconds-s[0]/250),limit:mode.seconds,released:!!release,
    threat:!!mode.armed,chase:!!mode.chase,result,rest})}
}
