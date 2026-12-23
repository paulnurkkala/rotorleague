import {replayLeadTicks,replayLeadTime,replaySlow,replayFast,replayTail,multiplayerReplayTicks,countdown,worldSize,respawn,weaponCount,weaponOffset,scorer,assister} from './match.js'

// Record at 62.5 Hz. Reserve one extra sample for the exact goal tick.
const stride=worldSize+5, capacity=replayLeadTicks/4+1, hz=250
export class GoalRecorder {
  buffer=new Float32Array(capacity*stride)
  reset(){this.head=0;this.count=0}
  constructor(){this.reset()}
  record(world,quat,tilt){
    if(world[0]%4&&!world[4])return
    const offset=this.head*stride
    this.buffer.set(world,offset)
    this.buffer.set(quat,offset+worldSize)
    this.buffer[offset+stride-1]=tilt
    this.head=(this.head+1)%capacity
    this.count=Math.min(capacity,this.count+1)
  }
  finish(){
    const out=new Float32Array(this.count*stride)
    const start=(this.head+capacity-this.count)%capacity
    const first=Math.min(this.count,capacity-start)
    out.set(this.buffer.subarray(start*stride,(start+first)*stride))
    out.set(this.buffer.subarray(0,(this.count-first)*stride),first*stride)
    return out
  }
}

// Keep received multiplayer frames locally, including the pilot's own camera.
// Pack only on a goal. Network snapshots have irregular tick spacing.
export class NetworkReplay {
  frames=[]
  reset(){this.frames.length=0}
  push(frame){
    const {world,me}=frame
    if(world[countdown]){this.reset();return}
    const tick=world[0]
    if(this.frames.at(-1)?.world[0]===tick)return
    this.frames.push(frame)
    while(this.frames[0].world[0]<tick-replayLeadTicks)this.frames.shift()
    if(!world[4])return
    if(this.frames.length<2){this.reset();return}
    const samples=new Float32Array(this.frames.length*stride)
    this.frames.forEach(({world,quat,tilt},i)=>{
      const k=i*stride
      samples.set(world,k)
      samples.set(quat,k+worldSize)
      samples[k+worldSize+4]=tilt
    })
    this.reset()
    // A fast goal or a late join may leave less footage. Stretch that
    // pilot's lead-in so the ring crossing stays on the shared clock.
    const clip=goalClip(samples)
    const duration=multiplayerReplayTicks/hz,finish=duration-replayTail
    return {...clip,me,rate:clip.finish/finish,finish,duration}
  }
}

export function goalClip(samples){
  const last=samples.length-stride,s=samples.subarray(last)
  const seconds=(s[0]-samples[0])/hz
  const slow=Math.min(seconds,replaySlow)
  const finish=replayLeadTime(seconds)
  return {samples,last,seconds,slow,finish,duration:finish+replayTail,
    team:s[6],scorer:s[scorer],assist:s[assister],blue:s[1],orange:s[2],
    remaining:s[7],tick:s[0],speed:Math.round(Math.hypot(s[11],s[12],s[13])*3.6)}
}

// Slow down near the goal. Interpolate only continuous quantities, never
// player IDs, timers, possession or the score. Do not sweep across respawns.
export function replayFrame(clip,time,out=new Float32Array(stride)){
  const {samples,last,finish,slow}=clip
  const before=Math.max(0,finish-time)*(clip.rate??1)
  const tick=Math.max(samples[0],clip.tick-hz*(Math.min(slow,before*replaySlow)+Math.max(0,before-slow/replaySlow)*replayFast))
  let left=0,right=last/stride
  while(left<right){
    const mid=Math.ceil((left+right)/2)
    if(samples[mid*stride]<=tick)left=mid
    else right=mid-1
  }
  const a=left*stride,b=Math.min(last,a+stride)
  out.set(samples.subarray(a,a+stride))
  if(a===b)return out
  const u=(tick-samples[a])/(samples[b]-samples[a])
  function blend(index,n,sign=1){
    for(let j=index;j<index+n;j++)out[j]+=(samples[b+j]*sign-out[j])*u
  }
  blend(0,1)
  blend(8,6)
  for(let i=0;i<6;i++){
    const k=20+i*14
    if(Math.hypot(out[k]-samples[b+k],out[k+1]-samples[b+k+1],out[k+2]-samples[b+k+2])>3)continue
    blend(k,9)
    blend(122+i*3,3)
    if(i===(clip.me??0)&&!out[respawn+i]){
      let dot=0
      for(let j=worldSize;j<worldSize+4;j++)dot+=out[j]*samples[b+j]
      blend(worldSize,4,dot<0?-1:1)
      blend(worldSize+4,1)
    }
  }
  for(let i=0;i<weaponCount;i++)blend(weaponOffset(i),6)
  return out
}
