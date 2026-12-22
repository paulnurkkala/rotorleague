// The USB channel order is learned, independent of the AETR order used by SITL.
export const channels=[
  {name:'Roll',dest:'CH1',positive:'right',negative:'left'},
  {name:'Pitch',dest:'CH2',positive:'forward',negative:'back'},
  {name:'Throttle',dest:'CH3',positive:'fully up'},
  {name:'Yaw',dest:'CH4',positive:'right',negative:'left'},
  {name:'Throw',dest:'AUX2',fallback:'Space'},
  {name:'Recover',dest:'AUX3',fallback:'R'},
  {name:'Pause',dest:'AUX4',fallback:'Esc'}
]
export const steps=[2,0,1,3,4,5,6]
// Mode 2 follows the pilot's hands, independent of receiver channel order.
export const modeTwo=[3,2,0,1,4]
export const layout=pad=>[pad.id,pad.axes.length,pad.buttons.length,pad.mapping||''].join('|')
export const isGamepad=pad=>pad.mapping==='standard'||/xbox|xinput/i.test(pad.id)
export const xboxBindings=()=>[manual('a2'),manual('a3',true),manual('a1',true),manual('a0'),manual('b7'),manual('b3'),manual('b9')]
export const label=key=>key?(key[0]==='a'?'Axis ':'Button ')+(Number(key.slice(1))+1):'Keyboard'
export function samples(pad){
  const raw={}
  pad.axes.forEach((v,i)=>raw['a'+i]=v)
  pad.buttons.forEach((b,i)=>raw['b'+i]=2*b.value-1)
  return raw
}
export function manual(key,invert=false){
  if(!key)return null
  return {key,low:invert?1:-1,mid:0,high:invert?-1:1}
}
const clamp=x=>Math.min(1,Math.max(0,x))
export function normalized(binding,index,raw,spring=false){
  if(!binding)return -1
  const {key,low,mid,high}=binding
  const value=raw[key]
  if((index===2&&!spring)||index>=4)return 2*clamp((value-low)/(high-low))-1
  // Independent travel either side of neutral accommodates uneven endpoints.
  const pos=(value-mid)/(high-mid)
  const neg=(value-mid)/(low-mid)
  const deadzone=spring?.10:.015
  const magnitude=clamp((Math.max(pos,neg)-deadzone)/(1-deadzone))
  return pos>0||magnitude===0?magnitude:-magnitude
}
export function mapped(pad,bindings,spring=false){
  const raw=samples(pad)
  const values=bindings.map((b,i)=>normalized(b,i,raw,spring))
  return values.every(Number.isFinite)?values:null
}

// One movement at a time. Require a sustained excursion so a noisy trim,
// accidental diagonal or single stale sample cannot silently bind a stick.
export class Calibration {
  constructor(spring=false,quick=false){
    this.spring=spring
    this.quick=quick
    this.order=quick?modeTwo:steps
    this.bindings=Array(channels.length).fill(null)
    this.index=-1
    this.phase='idle'
  }
  get slot(){return this.order[this.index]}
  get done(){return this.index===this.order.length}
  begin(reference){
    this.reference={...reference}
    this.goto(0)
  }
  goto(index){
    this.index=index
    this.phase=this.done?'done':'positive'
    this.key=null
    this.pending=null
    this.warning=''
    this.peak=0
    for(let i=index;i<this.order.length;i++)this.bindings[this.order[i]]=null
  }
  stable(token,now,ms){
    if(this.pending!==token){this.pending=token;this.start=now;return false}
    return now-this.start>=ms
  }
  skip(){
    if(this.slot>=4&&!this.quick)this.goto(this.index+1)
  }
  update(raw,now){
    if(this.done||this.index<0)return
    const slot=this.slot
    const sw=slot>=4, throttle=slot===2&&!this.spring
    const threshold=sw?.42:throttle?.68:this.quick?.5:.33
    const ref=this.reference
    this.warning=''
    if(!this.key){
      const moved=Object.keys(raw).filter(k=>Math.abs(raw[k]-ref[k])>threshold)
      const eligible=moved.filter(k=>(sw||k[0]==='a')&&!this.bindings.some(b=>b?.key===k))
      if(eligible.length!==1||moved.length>1){
        this.pending=null
        if(moved.length>1)this.warning='Several inputs moved. Return them to rest and move only one.'
        else if(moved.some(k=>this.bindings.some(b=>b?.key===k)))this.warning='Already mapped. Try a different control.'
        else if(moved.length)this.warning='Use a stick axis for this step.'
        return
      }
      const key=eligible[0]
      const delta=raw[key]-ref[key]
      if(!this.stable(key+Math.sign(delta),now,sw?35:100))return
      this.key=key
      this.sign=Math.sign(delta)
      this.peak=Math.abs(delta)
      this.pending=null
      this.phase=this.quick||sw||throttle?'return':'negative'
    }
    const key=this.key
    const travel=(raw[key]-ref[key])*this.sign
    this.peak=Math.max(this.peak,travel)
    if(this.phase==='negative'){
      if(travel>-.33){this.pending=null;return}
      if(!this.stable('negative',now,80))return
      this.opposite=-travel
      this.phase='return'
      this.pending=null
    }
    if(!sw&&!throttle)this.opposite=this.quick?this.peak:Math.max(this.opposite,-travel)
    if(Math.abs(travel)>(sw?.14:.09)){this.pending=null;return}
    if(!this.stable('rest',now,160))return
    const low=sw||throttle?ref[key]:ref[key]-this.sign*this.opposite
    const binding={key,low,mid:ref[key],high:ref[key]+this.sign*this.peak}
    if(this.quick&&(slot===3||slot===0))[binding.low,binding.high]=[binding.high,binding.low]
    this.bindings[slot]=binding
    this.goto(this.index+1)
  }
}
