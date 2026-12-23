// Showroom Quad X. The nose is +Z, pilot left is +X and up is +Y.
// Positive rotation about +Y is counterclockwise as seen from above.
export const spinDirection=(x,z)=>-Math.sign(x*z)

export function updateRotors(hubs,input,dt){
  const {roll=0,pitch=0,yaw=0,throttle=0,radio=false}=input??{}
  const lift=radio?throttle:(throttle+1)/2
  // Illustrate the mix at visible speeds. Keep even a full-throttle
  // three-blade prop under half a blade spacing per rendered frame.
  const collective=3+11*lift*lift
  const authority=.95/Math.max(1,Math.abs(roll)+Math.abs(pitch)+Math.abs(yaw))
  const response=1-Math.exp(-dt*16)
  for(const hub of hubs){
    const motor=hub.userData,dir=motor.spinDirection
    // Raise the side opposite the tilt. Yaw torque opposes prop rotation.
    const mix=Math.sign(hub.position.x)*roll-Math.sign(hub.position.z)*pitch+dir*yaw
    // Thrust is proportional to squared speed. Equal and opposite thrust
    // changes keep collective lift steady even with combined stick inputs.
    const boost=authority*mix
    const target=collective*Math.sqrt(1+boost)
    motor.speed??=collective
    motor.speed+=(target-motor.speed)*response
    hub.rotation.y+=dir*motor.speed*Math.min(.05,dt)
    // Show which motors spool up even with the throttle stick held low.
    const opacity=Math.min(1,Math.max(0,boost+1.3*Math.max(0,lift-.5)))**.75
    const trail=hub.trail
    trail.material.opacity+=(opacity-trail.material.opacity)*response
    trail.visible=trail.material.opacity>.01
    hub.beacon.material.opacity=.85*trail.material.opacity
  }
}
