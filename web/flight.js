// This host owns one aircraft. Match coordinates are north/east/up,
// FPVsim and Betaflight use north/east/down.
import {Betaflight} from '../.upstream/sim/src/fc/betaflight.ts'
import {SimLoop} from '../.upstream/sim/src/sim/loop.ts'
import {AIRCRAFT_PROFILES,aircraftFcConfigCommands} from '../.upstream/sim/src/physics/aircraft.ts'
import {DAMAGE_PRESETS} from '../.upstream/sim/src/physics/damage-policy.ts'
import {TALL_GRASS_PATCHES} from '../.upstream/sim/src/map/grass.ts'
import {qRotate} from '../.upstream/sim/src/physics/math3d.ts'

const frame=AIRCRAFT_PROFILES['multigp-pro-7']
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const pulse=x=>Math.round(1500+500*clamp(x,-1,1))
export const defaults=[540,340,240]
export async function createFlight(rates=defaults){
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
    commands.push('set '+axis+'_rc_rate = 20','set '+axis+'_expo = '+(i===2?0:10),
      'set '+axis+'_srate = '+Math.round(clamp(rates[i],200,1200)/10))
  }
  for(const cmd of commands){
    const reply=fc.cliCommand(cmd)
    if(/###ERROR|INVALID NAME|INVALID VALUE/i.test(reply))throw Error(cmd+' '+reply)
  }
  fc.cliCommand('save',500)
  const params=structuredClone(frame.params)
  const loop=new SimLoop(fc,params)
  const quad=loop.quad, body=quad.s
  quad.setBatteryMode('lap-two')
  quad.setDamagePolicy(DAMAGE_PRESETS.off)
  loop.setRC(1500,1500,1000,1500,1000)
  loop.run(6500)
  loop.setRC(1500,1500,1000,1500,1800)
  loop.run(300)
  if(!fc.armed)throw Error('Arming flags '+fc.armingDisableFlags)
  const ray=[1,0,0]
  const direction=[1,0,0]
  const maxOmega=frame.fc.rpmLimit*Math.PI/30
  let trim=0
  function reset(){
    quad.reset(20)
    body.motorOmega.fill(Math.sqrt(params.mass*params.gravity/(4*params.cT)))
    trim=0
  }
  reset()
  function advance(p,input){
    const {roll,pitch,yaw,throttle,radio,tilt,hold}=input
    const load=p[13]
    params.mass=frame.params.mass*(1+.12*load)
    for(let k=0;k<3;k++){
      params.bodyDragCdA[k]=frame.params.bodyDragCdA[k]*(1+.2*load)
      params.inertia[k]=frame.params.inertia[k]*(1+.05*load)
      body.position[k]=p[k]*(k===2?-1:1)
      body.velocity[k]=p[k+3]*(k===2?-1:1)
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
      const power=.565+trim+err*.078+.47*(1-Math.cos(nose)*Math.cos(bank))
      loop.setRC(pulse((roll*.6-bank)*1.4),pulse((nose+pitch*.92)*1.55),
        pulse(power*2-1),pulse(yaw*.51),1800)
    }
    // AUX1 remains the simulation arm channel. Game switches use AUX2–4.
    fc.rc[5]=hold?2000:1000
    fc.rc[6]=input.recover?2000:1000
    fc.rc[7]=input.pause?2000:1000
    for(let i=0;i<32;i++){
      loop.stepPhysics()
      // Guard against transient overshoot of the firmware's RPM governor.
      for(let m=0;m<4;m++)body.motorOmega[m]=Math.min(maxOmega,body.motorOmega[m])
    }
    for(let k=0;k<3;k++){
      p[k]=body.position[k]*(k===2?-1:1)
      p[k+3]=body.velocity[k]*(k===2?-1:1)
    }
    ray[0]=Math.cos(tilt)
    ray[2]=-Math.sin(tilt)
    qRotate(direction,body.quat,ray)
    p[6]=direction[0];p[7]=direction[1];p[8]=-direction[2]
    p[9]=hold?1:0
  }
  return {advance,reset,body,fc,params}
}
