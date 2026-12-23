import {countdown,kickoffAge,respawn,spawnOffset,statsOffset,weaponCount,weaponOffset} from './match.js'

// Each route lists release stations in pass order, then a landing point
// relative to goal center. All distances are in the arena's metre coordinates.
function play(name,route,target,power,options={}){
  return {name,route,target,power,...options}
}
export const levels=['Warm-up','Angles','Passing','Pressure','Overdrive']
export const plays=[
  play('Center line',[[-22,0,17]],[0,0],.38),
  play('High float',[[-24,0,22]],[0,2.7],.32),
  play('Low drive',[[-23,0,11]],[0,-2.7],.42),
  play('Near post',[[-22,9,17]],[2.5,0],.48),
  play('Across goal',[[-23,10,18]],[-2.7,0],.46),
  play('Rising diagonal',[[-25,7,10]],[-1.9,2.1],.41),
  play('Down the seam',[[-21,8,23]],[1.6,-2.2],.46),
  play('Late climb',[[-21,1,18]],[-1.9,2.1],.52,{rise:8}),
  play('Shallow cut',[[-24,4,15]],[-2.4,-1.5],.48,{cut:9}),
  play('Deep release',[[-15,4,20]],[1.8,2],.55),

  play('Wide hook',[[-29,18,16]],[-2.9,.4],.64),
  play('Top shelf',[[-27,6,13]],[1,2.9],.73,{rise:6}),
  play('Skimmer',[[-30,11,6]],[-1.4,-2.7],.63),
  play('Dive bomb',[[-23,6,30]],[1.8,-2.3],.68,{rise:-5}),
  play('Far corner',[[-25,21,21]],[-2.2,2.1],.75),
  play('Inside out',[[-27,12,19]],[2.7,1.2],.66,{cut:-11}),
  play('Reverse sweep',[[-25,-5,16]],[2.8,-1],.72,{cut:14}),
  play('Delayed cut',[[-32,2,20]],[-1.5,-2.7],.59,{delay:130}),
  play('Pump fake',[[-31,9,14]],[-1.8,2.4],.71,{fake:true}),
  play('Wall return',[[-24,22,17]],[0,0],1,{bank:true}),

  play('Square ball',[[-23,11,16],[-23,-10,16]],[-2.5,1.6],.7),
  play('Cutback',[[-33,15,17],[-21,2,17]],[-2.7,-1.4],.77),
  play('Drop pass',[[-20,6,26],[-30,-3,12]],[2.4,-1.8],.69),
  play('Over the top',[[-16,-2,9],[-31,9,23]],[-2,2.3],.78),
  play('Through ball',[[-11,10,18],[-32,8,17]],[2.9,.3],.66),
  play('Cross court',[[-20,17,16],[-28,-16,18]],[2.7,1.4],.83),
  play('Elevator',[[-28,7,8],[-28,7,25]],[-1,-2.9],.75),
  play('Back door',[[-24,4,16],[-33,-8,14]],[-2.4,-.8],.64),
  play('Double clutch',[[-24,-7,12],[-30,6,17]],[.3,3],.8,{fake:true}),
  play('Triangle',[[-14,-9,15],[-24,11,21],[-30,-4,16]],[2.5,-1.7],.7),

  play('Violet warning',[[-24,3,18]],[-2.3,2],.78,{threat:-17}),
  play('Split attack',[[-26,14,19]],[-2.7,-1.3],.84,{threat:-12}),
  play('Blind side',[[-31,-8,13]],[2.9,.5],.8,{threat:21}),
  play('High escort',[[-25,-8,24]],[-1.8,-2.4],.87,{threat:12,alt:26}),
  play('Under cover',[[-30,5,10]],[1.6,2.6],.83,{threat:-14,alt:7}),
  play('Delayed strike',[[-29,8,17]],[-2.9,.8],.85,{threat:-9,delay:160}),
  play('Crossfire',[[-18,11,17],[-29,-8,19]],[2.2,-2.2],.85,{threat:16}),
  play('Double switch',[[-15,13,19],[-26,-9,13],[-32,6,18]],[-1.4,2.7],.86),
  play('Bank transfer',[[-17,-4,18],[-24,24,18]],[1,-.5],1,{bank:true}),
  play('Smoke screen',[[-25,3,21]],[2.8,-1],.88,{threat:14,fake:true,cut:-10}),

  play('Point blank',[[-37,5,19]],[-2.4,2],.99,{cut:10}),
  play('Roof drop',[[-29,7,31]],[-2.1,-2.3],1,{threat:-15,alt:24}),
  play('Floor rocket',[[-31,-9,5]],[1.4,2.8],1,{threat:11,alt:9}),
  play('Zigzag',[[-12,1,22],[-24,14,11],[-35,-10,21]],[2.8,-1.4],.94),
  play('Triple stack',[[-22,-4,8],[-25,5,26],[-36,1,14]],[-1.7,2.6],.9,{fake:true}),
  play('Violet bank',[[-23,23,21]],[-.5,1],1,{bank:true,threat:-16}),
  play('The decoy',[[-30,15,14],[-34,-7,17]],[2.6,1.6],.94,{threat:10,fake:true}),
  play('Late switch',[[-19,-14,20],[-37,8,14]],[-2.9,-1],1,{threat:-9,delay:65}),
  play('Corkscrew',[[-12,-11,10],[-23,12,24],[-34,-3,20]],[.3,-3.1],1,{cut:9}),
  play('Last stand',[[-17,1,22],[-36,-4,12]],[2,2.4],1,{threat:14,alt:21,fake:true})
]

export function deck(start=0,random=Math.random){
  let tier=start,bag=[],previous
  return ()=>{
    if(!bag.length){
      const first=tier*10
      bag=plays.slice(first,first+10)
      for(let i=bag.length-1;i;i--){
        const j=Math.floor(random()*(i+1))
        ;[bag[i],bag[j]]=[bag[j],bag[i]]
      }
      if(bag.at(-1)===previous)bag.reverse()
      tier=Math.min(levels.length-1,tier+1)
    }
    previous=bag.pop()
    return {play:previous,level:Math.floor(plays.indexOf(previous)/10)+1,mirror:random()<.5?-1:1}
  }
}

const slot=i=>20+i*14
function direction(from,to){
  const d=to.map((v,k)=>v-from[k])
  const length=Math.hypot(...d)||1
  return d.map(v=>v/length)
}
function look(s,i,aim){
  s.set(aim,slot(i)+6)
  s.set(aim,122+i*3)
}

// Use the same WASM flight predictor as the match. Correct for drag, spin
// and the loss of lateral speed on a bank. The actual release stays physical.
function aimAt(core,s,i,intercept,charge,bank){
  const k=slot(i),from=[s[k],s[k+1],s[k+2]-.82]
  const speed=12+26*charge,velocity=s.slice(k+3,k+6)
  // Estimate time and lead in the moving shooter's frame before refining
  // against actual physics. A moving receiver may cut across the shot.
  let t=.6,aim
  for(let n=0;n<5;n++){
    const target=intercept(t).slice()
    if(bank){
      const wall=Math.sign(from[1])*34.2
      target[1]=wall+(wall-target[1])/.85
    }
    const travel=(1-Math.exp(-.45*t))/.45
    const gap=target.map((v,j)=>v-from[j]-.65*velocity[j]*travel)
    t=-Math.log(Math.max(.265,1-.45*Math.hypot(...gap)/speed))/.45
    aim=direction([0,0,0],gap)
  }
  const old=s[k+10]
  s[k+10]=charge
  for(let n=0;n<5;n++){
    const unit=direction([0,0,0],aim)
    look(s,i,unit)
    const hit=new Float32Array(core.memory.buffer,core.arena_preview(i,t),3)
    const travel=(1-Math.exp(-.45*t))/.45
    const error=intercept(t).map((v,j)=>(v-hit[j])*(bank&&j===1?-1/.85:1))
    for(let j=0;j<3;j++)aim[j]=unit[j]+error[j]/(speed*travel)
    t=Math.max(.05,Math.min(2.98,t+error.reduce((sum,v,j)=>sum+v*unit[j],0)/(speed*Math.exp(-.45*t))))
  }
  s[k+10]=old
  return direction([0,0,0],aim)
}

// Only the orange pilots are choreographed. The core handles every pass,
// catch, shot, collision and knockout at the normal 250 Hz.
export function goaliePractice(core,s,resetFlight,level=1,draw=deck(level-1)){
  const stats={round:0,stops:0,goals:0,knockouts:0,streak:0,best:0,ticks:0}
  const b=weaponOffset(0)
  let current,route,runs,target,stage,aim,result,rest,release,flightTime,approach,crossing
  function next(repeat=false){
    if(!repeat){current=draw();stats.round++}
    const {play,mirror,level}=current
    core.arena_reset(63)
    s[countdown]=0
    s[kickoffAge]=1500
    s.set([-47,0,16],spawnOffset(0))
    core.arena_recover(0)
    resetFlight()
    route=play.route.map(([x,y,z])=>[x,y*mirror,z])
    target=[-50.8,play.target[0]*mirror,16+play.target[1]]
    for(let i=1;i<6;i++)s[respawn+i]=-1
    for(let j=0;j<weaponCount;j++)s[weaponOffset(j)+6]=-2
    if(play.threat){
      s[respawn+5]=0
      s[b+6]=5
    }
    crossing=null
    result=''
    rest=flightTime=0
    stage=0
    approach=460-level*38
    // Stations mark the intended release point, not a waiting position.
    // Each runner keeps advancing, cutting and changing height through the pass.
    let at=approach
    runs=route.map(([x,y,z],j)=>{
      if(j){
        const prev=route[j-1]
        const distance=Math.hypot(x-prev[0],y-prev[1],z-prev[2])
        at+=250*(-Math.log(1-.45*distance/33)/.45)
      }
      at+=j===route.length-1?250*play.power+(play.delay||0):198
      const side=y?Math.sign(y):mirror
      const stride=3+level*.8
      const cut=!j&&play.cut?-play.cut*.7*mirror:-side*(3.5+level*.75)
      return {at,speed:play.bank?3:stride,cut:play.bank?side*3:cut,
        climb:!j&&play.rise?play.rise*.6:z<16?2:-2}
    })
    for(let j=0;j<route.length;j++){
      s[respawn+3+j]=0
      move(j,0)
    }
    s[3]=3
    if(play.threat)attack(0)
    core.arena_step()
    windUp()
  }
  function path(j,tick){
    const [x,y,z]=route[j],run=runs[j]
    const t=(tick-run.at)/250
    // Sweep across the shooting lane, then curl away from the ring.
    const drive=t<0?t:Math.tanh(t)
    return [x-run.speed*drive,y+run.cut*Math.sin(t),z+run.climb*Math.sin(t*.8)]
  }
  function move(j,tick){
    const k=slot(j+3),pos=path(j,tick),last=path(j,tick-1)
    s.set(pos,k)
    for(let d=0;d<3;d++)s[k+d+3]=(pos[d]-last[d])*250
    if(j>stage)look(s,3+j,direction(pos,s.slice(8,11)))
    else if(j<stage)look(s,3+j,direction(pos,target))
  }
  function windUp(){
    const {play}=current,final=stage===route.length-1
    const power=final?play.power:.79
    release=s[0]+(stage?0:approach)+Math.round(250*power)+(final?play.delay||0:0)
    aim=null
  }
  function attack(tick){
    const {play,mirror}=current
    const k=slot(5)
    const fire=approach+(play.route.length>1?320:100)+(play.delay||0)
    const t=tick/fire,side=play.threat*mirror
    const pos=[-19-11*t,side*(1-.34*t),play.alt||17]
    if(tick>fire){
      // Break wide after firing rather than braking in front of the shooter.
      const dt=(tick-fire)/250
      pos[0]=-30-6*Math.sin(dt)
      pos[1]=side*.66+Math.sign(side)*5*(1-Math.cos(dt))
    }
    for(let j=0;j<3;j++)s[k+3+j]=tick?(pos[j]-s[k+j])*250:0
    s.set(pos,k)
    if(tick<=fire-65)look(s,5,direction(pos,s.slice(20,23)))
    s[k+9]=tick>=fire-145&&tick<fire?1:0
  }
  function direct(){
    const {play,mirror}=current
    const i=3+stage,k=slot(i)
    const final=stage===route.length-1
    const remaining=release-s[0]
    for(let j=0;j<route.length;j++)move(j,s[0])
    if(play.threat)attack(s[0])
    if(s[3]!==i)return
    const power=final?play.power:.79
    if(remaining>Math.round(power*250)){
      look(s,i,direction(s.slice(k,k+3),final?target:path(stage+1,s[0])))
      return
    }
    // Refresh the sight in motion and solve once more at the exact release.
    if(!aim||remaining%12===0){
      const intercept=final?()=>target:t=>path(stage+1,s[0]+250*t)
      aim=aimAt(core,s,i,intercept,Math.round(power*250)/250,final&&play.bank)
    }
    const fake=final&&play.fake&&remaining>85
    look(s,i,fake?direction(s.slice(k,k+3),[-50,mirror*9,12]):aim)
    s[k+9]=remaining>0?1:0
    if(final&&remaining===0){
      const shot=new Float32Array(core.memory.buffer,core.arena_shot(i),95)
      if(shot[94])crossing=shot.slice(90,93)
    }
  }
  function finish(reason){
    result=reason
    rest=340
    if(reason==='SAVE'||reason==='INTERCEPTION'){
      stats.stops++
      stats.best=Math.max(stats.best,++stats.streak)
    }else if(reason==='GOAL'||reason==='KNOCKOUT'){
      stats.streak=0
      if(reason==='GOAL')stats.goals++
      else stats.knockouts++
    }
  }
  function step(advance){
    stats.ticks++
    if(rest){
      if(!--rest)next()
      return
    }
    if(!s[104]&&!s[116])advance()
    direct()
    core.arena_step()
    if(s[respawn]>0)return finish('KNOCKOUT')
    if(s[4])return finish('GOAL')
    if(s[3]===0||s[statsOffset(0)+4])return finish(stage===route.length-1?'SAVE':'INTERCEPTION')
    if(s[3]===4+stage&&stage+1<route.length){
      stage++
      flightTime=0
      windUp()
    }else if((s[3]<0&&++flightTime>780)||s[0]>3000)finish('WIDE')
  }
  next()
  return {step,repeat:()=>next(true),status:()=>({...stats,level:current.level,name:current.play.name,
    threat:!!current.play.threat,stage,result,rest,crossing:result?null:crossing})}
}
