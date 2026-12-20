import * as T from 'three'
import {glow,blue,orange} from './models.js'
import {worldSize} from './match.js'

const focus=new T.Vector3(),goal=new T.Vector3()
export function replayCamera(camera,s,clip,time,angle){
  const side=clip.team===0?-1:1
  const u=Math.min(1,time/clip.duration),pan=u*u*(3-2*u)
  goal.set(0,s[18],side*s[17])
  focus.set(s[9],s[10],-s[8])
  if(angle===1){
    // Behind the net, looking through the ring toward the shooter.
    camera.fov=74
    camera.position.set(0,s[18]+1.5,side*(s[17]+9))
    focus.lerp(goal,.93)
  }else{
    const start=clip.samples,wing=start[9]>0?-1:1
    const portrait=camera.aspect<1
    camera.fov=(portrait?83:66)-pan*10
    camera.position.set(wing*(20-pan*9),s[18]+12-8*pan,
      side*(s[17]-20)-(1-pan)*side*Math.min(38,Math.max(0,s[17]-side*(-start[8]))))
    focus.lerp(goal,portrait?.09:.26)
  }
  camera.lookAt(focus)
}

// Drive the trail and fragments from replay time so they also run
// backwards when scrubbing. None of this writes to the match state.
export function goalEffects(scene){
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
    const team=clip.team?orange:blue
    burst.position.set(0,s[18],clip.team?s[17]:-s[17])
    wave.material.color.setHex(team)
    wave.scale.setScalar(s[19]+age*11)
    wave.material.opacity=Math.max(0,1-age*1.4)
    flash.material.opacity=1.5*Math.exp(-6*age)
    for(let i=0;i<sparks.count;i++){
      const a=i*2.399963,radial=4+(i*31%97)*.13,r=s[19]+radial*age
      obj.position.set(Math.cos(a)*r,Math.sin(a)*r-5*age*age,(i%13-6)*age*1.5)
      obj.rotation.set(i*.36+age*3,age*(i%8),a+age*4)
      obj.scale.set(.56,.10,.07)
      obj.updateMatrix()
      sparks.setMatrixAt(i,obj.matrix)
      sparks.setColorAt(i,col.setHex(i%4?team:0xfff1b5))
    }
    sparks.instanceColor.needsUpdate=sparks.instanceMatrix.needsUpdate=true
    sparks.material.opacity=Math.max(0,1-age*age)
  }
  return {update,hide(){root.visible=false}}
}
