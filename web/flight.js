// This host owns one aircraft. Match coordinates are north/east/up,
// FPVsim and Betaflight use north/east/down.
import {Betaflight} from '../.upstream/sim/src/fc/betaflight.ts'
import {SimLoop} from '../.upstream/sim/src/sim/loop.ts'
import {AIRCRAFT_PROFILES,aircraftFcConfigCommands} from '../.upstream/sim/src/physics/aircraft.ts'
import {DAMAGE_PRESETS} from '../.upstream/sim/src/physics/damage-policy.ts'
import {TALL_GRASS_PATCHES} from '../.upstream/sim/src/map/grass.ts'
import {qRotate} from '../.upstream/sim/src/physics/math3d.ts'
import {defaults,tuning} from './tuning.js'
export {defaults}

const frame=AIRCRAFT_PROFILES['multigp-pro-7']
// Scale translation at the match boundary. Rates, RPM governor and
// Betaflight time remain in the original 7-inch rig's units.
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const pulse=x=>Math.round(1500+500*clamp(x,-1,1))
// Simulator-only tune for the 7-inch inertia and rotor model. Keep D
// authority at high throttle and limit I buildup on large rate steps.
const tune={
  f_roll:90,f_pitch:85,f_yaw:195,
  iterm_relax:'RPY',iterm_relax_cutoff:5,feedforward_boost:5,tpa_rate:20
}
export async function createFlight(rates=defaults,settings,thrustScale=1){
  const config=tuning(rates,settings)
  TALL_GRASS_PATCHES.length=0
  const url=new URL('./bf/bf_sitl.mjs',import.meta.url)
  const factory=(await import(url.href)).default
  const fc=await Betaflight.create(factory,{onPrint:()=>{}})
  fc.state[5]=-9.81
  fc.state[6]=1
  fc.state[10]=101325
  fc.rc.fill(1000)
  fc.rc[0]=fc.rc[1]=fc.rc[3]=1500
  fc.rcFrame()
  fc.run(4000)
  fc.cliEnter()
  const commands=['aux 0 0 0 1700 2100 0 0','set motor_poles = 14','set dshot_bidir = ON',
    'set small_angle = 180','set rates_type = ACTUAL',...aircraftFcConfigCommands(frame.id)]
  for(const [i,axis] of ['roll','pitch','yaw'].entries()){
    commands.push('set '+axis+'_rc_rate = '+config.center[i]/10,
      'set '+axis+'_expo = '+config.expo[i],'set '+axis+'_srate = '+config.rates[i]/10)
    for(const term of ['p','i','d'])commands.push('set '+term+'_'+axis+' = '+config[term][i])
    const dMax=Math.min(250,Math.round(config.d[i]*[58/48,54/44,0][i]))
    commands.push('set d_max_'+axis+' = '+dMax)
  }
  commands.push('set thr_mid = '+config.mid,'set thr_expo = '+config.throttleExpo)
  for(const [field,value] of Object.entries(tune))commands.push('set '+field+' = '+value)
  for(const cmd of commands){
    const reply=fc.cliCommand(cmd)
    if(/###ERROR|INVALID NAME|INVALID VALUE/i.test(reply))throw Error(cmd+' '+reply)
  }
  fc.cliCommand('save',500)
  const params=structuredClone(frame.params)
  // FPVsim models thrust as cT·ω² − cV·ω·inflow. Scale both terms so
  // the same rotor speed and airflow give the requested force in flight.
  params.cT*=thrustScale
  params.cV*=thrustScale
  const hoverPower=.565/Math.sqrt(thrustScale)
  const loop=new SimLoop(fc,params)
  const quad=loop.quad, body=quad.s
  quad.setBatteryMode('lap-two')
  quad.setDamagePolicy(DAMAGE_PRESETS.off)
  loop.setRC(1500,1500,1000,1500,1000)
  loop.run(6500)
  loop.setRC(1500,1500,1000,1500,1800)
  loop.run(300)
  if(!fc.armed)throw Error('Arming flags '+fc.armingDisableFlags)
  // The pinned SITL build can drive collective beyond the configured RPM
  // target on sustained punch-outs. Bound mean ESC voltage using the
  // motor's back EMF and prop load at 13k, retaining mixer differences.
  const omega=frame.fc.rpmLimit*Math.PI/30
  const kv=params.motorKvRpmPerVolt*Math.PI/30
  const targetVoltage=omega/kv+params.motorResistance*params.cQ*omega*omega*kv
  loop.onSitlTick=()=>{
    const m=fc.motors
    const mean=(m[0]+m[1]+m[2]+m[3])*.25
    const cap=targetVoltage/Math.max(1,body.batteryVterm)
    if(mean<=cap)return
    const span=mean-Math.min(m[0],m[1],m[2],m[3])
    const scale=span>cap?cap/span:1
    for(let i=0;i<4;i++)m[i]=cap+(m[i]-mean)*scale
  }
  const ray=[1,0,0]
  const direction=[1,0,0]
  const cameraUp=[0,0,1]
  const noseAxis=[1,0,0]
  const facing=[1,0,0]
  const upRay=[0,0,-1]
  let trim=0
  function reset(orange=false,heading=0){
    quad.reset(20)
    if(orange){body.quat[0]=0;body.quat[3]=1}
    else if(heading){body.quat[0]=Math.cos(heading/2);body.quat[3]=Math.sin(heading/2)}
    body.motorOmega.fill(Math.sqrt(params.mass*params.gravity/(4*params.cT)))
    trim=0
  }
  reset()
  function advance(p,input,keeper=false,empty=p[13]===0){
    const {roll,pitch,yaw,throttle,radio,tilt,hold}=input
    const load=p[13]
    const pace=1.2*(1+.15*Math.max(0,1-load))
    const horizontal=pace*(empty?1.2:1)
    params.mass=frame.params.mass*(1+.18*load)
    for(let k=0;k<3;k++){
      params.bodyDragCdA[k]=frame.params.bodyDragCdA[k]*(1+.85*load)
      params.rotorDragCoeff[k]=frame.params.rotorDragCoeff[k]*(1+.44*load)
      params.inertia[k]=frame.params.inertia[k]*(1+.07*load)
      body.position[k]=p[k]*(k===2?-1:1)
      body.velocity[k]=p[k+3]*(k===2?-1:1)/(k===2?pace:horizontal)
    }
    if(radio&&!input.assisted){
      loop.setRC(pulse(roll),pulse(pitch),pulse(throttle*2-1),pulse(yaw),1800)
    }else{
      // Keyboard and assisted gamepads use outer attitude and climb-rate loops.
      const [w,x,y,z]=body.quat
      const bank=Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y))
      const nose=Math.asin(clamp(2*(w*y-z*x),-1,1))
      const err=(radio?2*throttle-1:throttle)*7+body.velocity[2]
      trim=clamp(trim+err*.0008,-.26,.26)
      const power=hoverPower+trim+err*.078+.47*(1-Math.cos(nose)*Math.cos(bank))
      loop.setRC(pulse((roll*.6-bank)*1.4),pulse((nose+pitch*.92)*1.55),
        pulse(power*2-1),pulse(yaw*.51),1800)
    }
    // AUX1 remains the simulation arm channel. Game switches use AUX2–4.
    fc.rc[5]=hold?2000:1000
    fc.rc[6]=input.recover?2000:1000
    fc.rc[7]=input.pause?2000:1000
    // Betaflight governs average RPM. Individual motors need headroom
    // above that target for differential roll, pitch and yaw corrections.
    for(let i=0;i<32;i++)loop.stepPhysics()
    // Increase the response to lost lift, leaving the zero-acceleration
    // hover point and the FC's angular dynamics alone. NED is down-positive.
    const lostLift=body.velocity[2]+p[5]/pace
    if(lostLift>0)body.velocity[2]+=lostLift*.22
    for(let k=0;k<3;k++){
      const scale=k===2?pace:horizontal
      p[k]+=(body.position[k]*(k===2?-1:1)-p[k])*scale
      const velocity=body.velocity[k]*(k===2?-1:1)*scale
      p[k+3]+=(velocity-p[k+3])*(keeper?1.25:1)
    }
    ray[0]=Math.cos(tilt)
    ray[2]=-Math.sin(tilt)
    qRotate(direction,body.quat,ray)
    qRotate(facing,body.quat,noseAxis)
    facing[2]*=-1
    upRay[0]=ray[2]
    upRay[2]=-ray[0]
    qRotate(cameraUp,body.quat,upRay)
    cameraUp[2]*=-1
    p[6]=direction[0];p[7]=direction[1];p[8]=-direction[2]
    p[9]=hold?1:0
  }
  return {advance,reset,body,fc,params,cameraUp,facing,config,thrustScale}
}
