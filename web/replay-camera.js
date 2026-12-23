import * as T from 'three'
import {mapId,replayTail} from './match.js'

const ball=new T.Vector3(),focus=new T.Vector3(),goal=new T.Vector3(),up=new T.Vector3(0,1,0)
export function replayCamera(camera,s,clip,time,angle){
  const side=clip.team===0?-1:1
  const u=Math.min(1,time/clip.duration),pan=u*u*(3-2*u)
  // The simulation freezes at the crossing. Keep the camera moving
  // around the actual scoring frame while the goal burst plays out.
  const tail=Math.max(0,(time-clip.finish)/replayTail)
  const pull=tail*tail*(3-2*tail)
  goal.set(0,s[18],side*s[17])
  ball.set(s[9],s[10],-s[8])
  focus.copy(ball)
  if(angle===1){
    // Behind the net, looking through the ring toward the shooter.
    camera.fov=74
    camera.position.set(side*pull*2,s[18]+1.5+pull,side*(s[17]+9+pull*2))
    focus.lerp(goal,.93)
  }else{
    const start=clip.samples,wing=start[9]>0?-1:1
    const portrait=camera.aspect<1
    camera.fov=(portrait?83:66)-pan*10
    if(s[mapId]===1){
      // Ride above the outside of the decks, then swing in past the tower
      // in time for the crossing. Keep the path independent of frame rate.
      const startZ=T.MathUtils.clamp(-side*start[8]-8,-42,26)
      const progress=clip.finish?T.MathUtils.smoothstep(time/clip.finish,0,1):1
      const z=T.MathUtils.lerp(startZ,s[17]-11,progress)
      const turn=T.MathUtils.smoothstep(z,16,s[17]-11)
      camera.position.set(wing*(30-14*turn),s[18]+17-12*turn,side*z)
    }else{
      camera.position.set(wing*(20-pan*9),s[18]+12-8*pan,
        side*(s[17]-20)-(1-pan)*side*Math.min(38,Math.max(0,s[17]-side*(-start[8]))))
    }
    camera.position.sub(goal).applyAxisAngle(up,side*wing*.32*pull).add(goal)
    focus.lerp(goal,portrait?.09:.26)
  }
  camera.lookAt(focus)
  return {eye:camera.position,ball,goal,radius:s[19]}
}

// For a finite sight line, find the smallest equal padding on the box
// that would intersect it. The separating axes are the three box axes
// and their cross products with the segment. No history or ray sampling
// is needed, so a paused frame looks the same after scrubbing backwards.
const mid=new T.Vector3(),half=new T.Vector3(),cross=new T.Vector3()
function sightGap(eye,target,center,size){
  half.subVectors(target,eye).multiplyScalar(.5)
  mid.addVectors(eye,half).sub(center)
  cross.crossVectors(mid,half)
  const x=Math.abs(half.x),y=Math.abs(half.y),z=Math.abs(half.z)
  return Math.max(
    Math.abs(mid.x)-x-size.x,Math.abs(mid.y)-y-size.y,Math.abs(mid.z)-z-size.z,
    (Math.abs(cross.x)-size.y*z-size.z*y)/(y+z||1),
    (Math.abs(cross.y)-size.z*x-size.x*z)/(z+x||1),
    (Math.abs(cross.z)-size.x*y-size.y*x)/(x+y||1))
}
export function replayOpacity({eye,ball,goal,radius},center,halfSize){
  // Leave space around gold for the carrier and around the hoop for its rim.
  const clearance=Math.min(sightGap(eye,ball,center,halfSize)-1.6,
    sightGap(eye,goal,center,halfSize)-radius-.4)
  return T.MathUtils.lerp(.035,1,T.MathUtils.smoothstep(clearance,0,3))
}
