import {horn,oneShot} from './impact-audio.js'
import {countdown,overtime} from './match.js'
// Short procedural cues use the same AudioContext as the motors and throws.
export function matchSound(ctx){
  const airHorn=oneShot(ctx,horn)
  const crowd=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*1.65),ctx.sampleRate)
  const noise=crowd.getChannelData(0)
  for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1
  function note(hz,end,duration,volume,delay=0,type='sine'){
    const t=ctx.currentTime+delay
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.type=type
    osc.frequency.setValueAtTime(hz,t)
    osc.frequency.exponentialRampToValueAtTime(end,t+duration)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(volume,t+.01)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t);osc.stop(t+duration)
  }
  function cheer(){
    const t=ctx.currentTime
    const roar=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
    roar.buffer=crowd
    filter.type='bandpass'
    filter.frequency.setValueAtTime(380,t)
    filter.frequency.linearRampToValueAtTime(1650,t+.25)
    filter.frequency.exponentialRampToValueAtTime(450,t+1.55)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(.20,t+.18)
    gain.gain.exponentialRampToValueAtTime(.001,t+1.62)
    roar.connect(filter).connect(gain).connect(ctx.destination)
    roar.start(t)
  }
  function goal(){
    note(154,42,.36,.2)
    cheer()
    airHorn()
  }
  function finish(won){
    const notes=won?[392,494,587,784]:[330,294,247,196]
    notes.forEach((hz,i)=>note(hz,hz,.68,.075,i*.14,'triangle'))
  }
  function update(s,prev,me=0){
    const count=Math.ceil(s[countdown]/250)
    if(count!==Math.ceil(prev[countdown]/250)){
      if(count)note(430,480,.12,.07)
      else note(720,1100,.28,.09)
    }
    if(s[countdown])return
    if(s[4]||prev[4])return
    const sec=Math.ceil(s[7])
    if(sec!==Math.ceil(prev[7])&&(sec===60||sec===30)){
      note(660,880,.2,.06)
      note(880,1100,.2,.06,.24)
    }
    if(sec!==Math.ceil(prev[7])&&sec<=10){
      if(!sec&&!s[overtime]&&s[5]<0)note(440,330,.32,.07)
      else if(sec)note(sec>3?660:880,510,.14,.045)
    }
    // A sharp change in free flight signals contact with the rim, cage
    // or a bludgeon. Subtle landings stay quiet.
    if(s[3]<0&&prev[3]<0){
      const impulse=Math.hypot(s[11]-prev[11],s[12]-prev[12],s[13]-prev[13])
      if(impulse>5){
        const dist=Math.hypot(s[8]-s[20+me*14],s[9]-s[21+me*14],s[10]-s[22+me*14])
        const level=Math.min(1,impulse/38)*Math.min(1,22/(dist+8))
        const rim=Math.abs(Math.abs(s[8])-s[17])<1.5
        note(190,62,.21,.1*level)
        if(rim)note(980,925,.32,.048*level)
      }
    }
  }
  return {goal,cheer,finish,update}
}
