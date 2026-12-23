import * as T from 'three'
import {glow,blue,orange} from './models.js'
import {worldSize,replayTail} from './match.js'

// The match stops at the crossing tick. Let the rendered ball carry on
// into a short-lived net pinned to the ring, without changing any scores,
// positions in the replay buffer or the next kickoff.
function goalNet(scene){
  const root=new T.Group()
  scene.add(root)
  root.visible=false
  const bands=10,spokes=32,tau=2*Math.PI
  const grid=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array((bands+1)*spokes*3),3)
  const links=[]
  for(let j=1;j<=bands;j++)for(let i=0;i<spokes;i++){
    const n=j*spokes+i,adj=j*spokes+(i+1)%spokes
    links.push(n,n-spokes,adj,n-spokes)
  }
  grid.setIndex(links)
  grid.setAttribute('position',points)
  const net=new T.LineSegments(grid,new T.LineBasicMaterial({transparent:true,depthWrite:false}))
  net.frustumCulled=false
  const pulse=new T.Mesh(new T.RingGeometry(.965,1,96),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide}))
  root.add(net,pulse)
  const strike=glow(root,0xffbe28,6,0,0,0)
  return {
    hide(){root.visible=false},
    update(s,age,ball){
      root.visible=age>=0&&age<1.15
      if(age<0)return
      const side=s[6]?1:-1,r=s[19],team=s[6]?orange:blue
      root.position.set(0,s[18],side*s[17])
      // Follow the incoming vector, then let the elastic pocket rebound.
      const t=1-Math.exp(-age*7)
      const travel=t*(.10+.075*Math.sin(7*age)*Math.exp(-age*2))
      const depth=Math.min(5,Math.abs(s[11])*travel)+Math.abs(s[8])-s[17]
      const x=s[9]+s[12]*travel,y=s[10]-s[18]+s[13]*travel
      const scale=Math.min(1,(r-.35)/Math.max(.01,Math.hypot(x,y)))
      const fade=Math.min(1,(1.15-age)*2.6)
      ball.position.set(x*scale,s[18]+y*scale,side*(s[17]+depth))
      if(!root.visible)return
      strike.position.set(x*scale,y*scale,side*depth)
      strike.material.opacity=.8*Math.exp(-4*age)
      for(let j=0;j<=bands;j++){
        const u=j/bands
        const ripple=age-u*.29
        const dz=ripple>0?.85*Math.sin(23*ripple)*Math.exp(-5*ripple)*Math.sin(Math.PI*u):0
        for(let i=0;i<spokes;i++){
          const a=(i-j*.5)*tau/spokes
          points.setXYZ(j*spokes+i,x*scale*(1-u)+r*u*Math.cos(a),y*scale*(1-u)+r*u*Math.sin(a),
            side*((depth+.72)*(1-u*u)+dz))
        }
      }
      points.needsUpdate=true
      net.material.color.setHex(team).lerp(white,.68*Math.exp(-age*3))
      net.material.opacity=.83*fade
      pulse.scale.setScalar(r*(1+1.5*t*t))
      pulse.material.color.setHex(team).lerp(white,.4)
      pulse.material.opacity=.92*Math.max(0,1-age*1.55)**2
    }
  }
}
const white=new T.Color(0xffffff)

// Drive the trail and fragments from replay time so they also run
// backwards when scrubbing. None of this writes to the match state.
export function goalEffects(scene){
  const net=goalNet(scene)
  const root=new T.Group(),burst=new T.Group()
  root.visible=false
  scene.add(root);root.add(burst)
  const flash=glow(burst,0xffde83,19,0,0,0,1)
  const wave=new T.Mesh(new T.RingGeometry(.96,1,96),
    new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false}))
  burst.add(wave)
  const trail=new T.InstancedMesh(new T.SphereGeometry(1,8,6),
    new T.MeshBasicMaterial({color:0xffed77,transparent:true,opacity:.74}),32)
  const sparks=new T.InstancedMesh(new T.BoxGeometry(1,1,1),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false}),144)
  trail.frustumCulled=sparks.frustumCulled=false
  root.add(trail);burst.add(sparks)
  const obj=new T.Object3D(),col=new T.Color()
  function update(clip,s,time){
    root.visible=true
    const age=time-clip.finish
    const samples=clip.samples,stride=worldSize+5
    let n=0
    for(let k=clip.last;k>=0&&n<32;k-=stride){
      const elapsed=(s[0]-samples[k])/250+Math.max(0,age)
      if(elapsed<0)continue
      if(elapsed>.5||samples[k+3]>=0)break
      obj.position.set(samples[k+9],samples[k+10],-samples[k+8])
      obj.scale.setScalar(.26*(1-elapsed*2))
      obj.updateMatrix()
      trail.setMatrixAt(n++,obj.matrix)
    }
    trail.count=n
    trail.instanceMatrix.needsUpdate=true
    burst.visible=age>=0
    if(!burst.visible)return
    const fade=age/replayTail
    const team=clip.team?orange:blue
    burst.position.set(0,s[18],clip.team?s[17]:-s[17])
    wave.material.color.setHex(team)
    wave.scale.setScalar(s[19]+age*11)
    wave.material.opacity=Math.max(0,1-fade*1.6)
    flash.material.opacity=1.5*Math.exp(-6*age)
    for(let i=0;i<sparks.count;i++){
      const a=i*2.399963,radial=3+(i*31%97)*.08,r=s[19]+radial*age
      obj.position.set(Math.cos(a)*r,Math.sin(a)*r-5*age*age,(i%13-6)*age*1.5)
      obj.rotation.set(i*.36+age*3,age*(i%8),a+age*4)
      obj.scale.set(.56,.10,.07)
      obj.updateMatrix()
      sparks.setMatrixAt(i,obj.matrix)
      sparks.setColorAt(i,col.setHex(i%4?team:0xfff1b5))
    }
    sparks.instanceColor.needsUpdate=sparks.instanceMatrix.needsUpdate=true
    sparks.material.opacity=Math.max(0,1-fade*fade)
  }
  return {update,net,hide(){root.visible=false;net.hide()}}
}
