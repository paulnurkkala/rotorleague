import * as T from 'three'
import {blast,oneShot} from './impact-audio.js'
import {weaponCount,weaponOffset,respawn,killer,knockoutCount} from './match.js'

// The release timestamp survives message coalescing and distinguishes a
// real throw from a tackle or a lost payload during recovery.
const pos=new T.Vector3()
function spatial(camera,n,e,h,local){
  if(local)return [1,0]
  pos.set(e,h,-n).applyMatrix4(camera.matrixWorldInverse)
  const distance=pos.length()
  return [Math.min(.8,18/(distance+13)),pos.x/Math.max(1,distance)]
}
function voice(ctx){
  const charge=ctx.createOscillator(),gain=ctx.createGain(),pan=ctx.createStereoPanner()
  charge.type='sine'
  gain.gain.value=0
  charge.connect(gain).connect(pan).connect(ctx.destination)
  charge.start()
  return {charge,gain,pan,active:false}
}
export function shotSound(ctx){
  const detonate=oneShot(ctx,blast)
  function knockouts(s,prev,camera,me=0){
    for(let i=0;i<6;i++){
      if(s[respawn+i]<=0||prev[respawn+i]!==0||s[killer+i]<0)continue
      const p=20+14*i,hit=s[killer+i]===me
      const [level,balance]=spatial(camera,s[p],s[p+1],s[p+2],i===me)
      // Keep a distant direct hit satisfying without losing its direction.
      const chain=Math.max(0,s[knockoutCount+i]-1)
      detonate((hit ? .87 : level*.84)/(1+.45*chain),hit?balance*.62:balance,1+.055*chain-.018*(i%3))
    }
  }
  const voices=Array.from({length:weaponCount+1},()=>voice(ctx))
  const noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.32),ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  function burst(power,level,balance,pitch=1){
    const t=ctx.currentTime
    const out=ctx.createStereoPanner(),envelope=ctx.createGain()
    out.pan.value=balance
    envelope.gain.setValueAtTime(.0001,t)
    envelope.gain.exponentialRampToValueAtTime((.13+.12*power)*level,t+.008)
    envelope.gain.exponentialRampToValueAtTime(.0001,t+.25+.06*power)
    envelope.connect(out).connect(ctx.destination)
    const air=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
    filter.type='bandpass'
    filter.frequency.setValueAtTime(4200+2000*power,t)
    filter.frequency.exponentialRampToValueAtTime(270,t+.24)
    air.buffer=noise
    air.connect(filter).connect(envelope)
    air.start()
    const kick=ctx.createOscillator()
    kick.frequency.setValueAtTime((320+power*170)*pitch,t)
    kick.frequency.exponentialRampToValueAtTime(60,t+.16)
    kick.connect(envelope)
    kick.start();kick.stop(t+.31)
  }
  return {
    knockouts,
    stop(){
      for(const v of voices){
        v.gain.gain.setTargetAtTime(0,ctx.currentTime,.015)
        v.active=false
      }
    },
    update(s,previous,camera,me=0){
      const t=ctx.currentTime
      for(let i=0;i<voices.length;i++){
        const v=voices[i],b=i?weaponOffset(i-1):8
        const owner=s[i?b+6:3],power=owner<0?0:s[30+14*owner]
        if(power&&!s[4]){
          const [level,balance]=spatial(camera,s[b],s[b+1],s[b+2],owner===me)
          const wave=Math.sin(s[0]*.16)
          v.pan.pan.setTargetAtTime(balance,t,.025)
          v.charge.frequency.setTargetAtTime((i?540:340)+510*power+wave*9*power,t,.025)
          v.gain.gain.setTargetAtTime(level*(.021+.024*power)*(1+wave*.15),t,.02)
          v.active=true
        }else if(v.active){
          v.gain.gain.setTargetAtTime(0,t,.015)
          v.active=false
        }
        const tick=i?b+9:140,origin=i?b+11:143
        if(s[tick]&&s[tick]!==previous[tick]){
          burst(s[i?b+10:142],...spatial(camera,s[origin],s[origin+1],s[origin+2],s[i?b+8:141]===me),i?2:1)
        }
      }
      knockouts(s,previous,camera,me)
    }
  }
}
const tau=Math.PI*2
export function shotGraphics(c,s,project,w,h,me=0){
  if(s[4])return
  drawShot(c,s,project,w,h,me,8,s[3],s[141],s[140],s[142],143,false)
  for(let i=0;i<weaponCount;i++){
    const b=weaponOffset(i)
    drawShot(c,s,project,w,h,me,b,s[b+6],s[b+8],s[b+9],s[b+10],b+11,true)
  }
}
function drawShot(c,s,project,w,h,me,b,owner,shooter,tick,strength,origin,violet){
  const power=owner<0?0:s[30+14*owner]
  const age=(s[0]-tick)/250
  if(!power&&(shooter<0||age>.36))return
  c.save()
  c.lineCap='round'
  c.shadowColor=violet?'#c261ff':'#ff9c0e'
  c.shadowBlur=9
  function arc(x,y,r,a,b,color,width){
    c.strokeStyle=color;c.lineWidth=width
    c.beginPath();c.arc(x,y,r,a,b);c.stroke()
  }
  if(power){
    const [X,Y,,off,fullX,fullY]=project(s[b],s[b+1],s[b+2])
    const x=owner===me?w/2:off?X:fullX
    const y=owner===me?h/2:off?Y:fullY
    const dist=Math.hypot(s[20+14*me]-s[b],s[21+14*me]-s[b+1],s[22+14*me]-s[b+2])
    const radius=owner===me?26:off?17:Math.min(115,Math.max(21,h*.68/dist+8))
    const pulse=.5+.5*Math.sin(s[0]*.16)
    arc(x,y,radius,-Math.PI/2,tau*power-Math.PI/2,violet?'#d786ff':'#ffe964',2+power)
    for(let i=0;i<3;i++){
      const a=tau*i/3+s[0]*.022
      arc(x,y,radius+5+pulse*3,a,a+.42+power*.53,'#fffadf',1.7)
    }
  }
  if(shooter>=0&&age>=0&&age<.36){
    const [X,Y,,off,fullX,fullY]=project(s[origin],s[origin+1],s[origin+2])
    const x=shooter===me?w/2:off?X:fullX
    const y=shooter===me?h/2:off?Y:fullY
    const u=age/.36,r=(off&&shooter!==me ? .55 : 1)*(20+(46+26*strength)*Math.sqrt(u))
    c.globalAlpha=(1-u)**2
    arc(x,y,r,0,tau,'#fffcd7',3)
    for(let i=0;i<12;i++){
      const a=tau*i/12
      c.beginPath()
      c.moveTo(x+Math.cos(a)*(r+5),y+Math.sin(a)*(r+5))
      c.lineTo(x+Math.cos(a)*(r+18),y+Math.sin(a)*(r+18))
      c.strokeStyle=violet?'#dd83ff':'#ffde3e';c.lineWidth=2;c.stroke()
    }
  }
  c.restore()
}
