import * as T from 'three'
import {glow,group,blue,orange} from './models.js'

// One pool per pilot so a piercing bludgeon can set off a chain. Positions
// depend only on impact age, including when scrubbing a replay backwards.
const puff=new T.IcosahedronGeometry(1,3),shard=new T.BoxGeometry(1,1,1)
const front=new T.RingGeometry(.98,1,96)
const up=new T.Vector3(0,1,0)
const body=new T.Object3D(),col=new T.Color(),dir=new T.Vector3()
const clear={transparent:true,depthWrite:false}
const flame=new T.ShaderMaterial({
  ...clear,
  uniforms:{age:{value:0}},
  vertexShader:`
    uniform float age;
    varying float heat;
    varying float light;
    void main(){
      vec3 p=position;
      vec3 drift=instanceMatrix[3].xyz;
      vec3 phase=p*5.+drift*3.+age*vec3(2.,-7.,3.);
      float roll=sin(phase.x+cos(phase.z))*sin(phase.y)*cos(phase.z);
      float grain=dot(sin(phase*2.8),vec3(.333));
      p*=1.+.22*roll+.12*grain;
      vec3 offset=(instanceMatrix*vec4(p,1.)).xyz;
      heat=1.52-age*2.25-length(offset)*.29+.24*roll+.16*grain;
      light=.5+.5*dot(normal,normalize(vec3(.4,.8,.25)));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(offset,1.);
    }`,
  fragmentShader:`
    uniform float age;
    varying float heat;
    varying float light;
    void main(){
      vec3 smoke=mix(vec3(.016,.011,.03),vec3(.13,.10,.14),light);
      vec3 c=mix(smoke,vec3(1.,.058,.003),smoothstep(.0,.28,heat));
      c=mix(c,vec3(1.,.49,.015),smoothstep(.22,.57,heat));
      c=mix(c,vec3(1.,.97,.7),smoothstep(.55,.87,heat));
      gl_FragColor=vec4(c,(.88+.12*light)*(1.-smoothstep(.3,.97,age)));
      #include <colorspace_fragment>
    }`
})
function scatter(i,count,seed){
  const y=(i+.5)*2/count-1,r=Math.sqrt(1-y*y),a=i*2.39996+seed
  return dir.set(r*Math.cos(a),y,r*Math.sin(a))
}
export function explosion(parent,slot){
  const g=group(parent),team=slot<3?blue:orange
  g.visible=false
  const glowBall=glow(g,0xff5010,12,0,0,0)
  const flare=glow(g,0xfff4cf,9,0,0,0)
  const shock=new T.Mesh(front,new T.MeshBasicMaterial({...clear,color:0xffd6a1,side:T.DoubleSide}))
  const clouds=new T.InstancedMesh(puff,flame.clone(),19)
  const pieces=new T.InstancedMesh(shard,new T.MeshBasicMaterial({...clear}),100)
  clouds.frustumCulled=pieces.frustumCulled=false
  clouds.renderOrder=1
  glowBall.renderOrder=flare.renderOrder=2
  shock.renderOrder=pieces.renderOrder=3
  g.add(shock,clouds,pieces)
  for(let i=0;i<pieces.count;i++){
    const color=i<16?(i%3?team:0x282335):i%5===0?0xff5511:i%3?0xffbe42:0xfff5bc
    pieces.setColorAt(i,col.setHex(color))
  }
  return {g,update(position,age,camera){
    g.visible=age>=0&&age<1.15
    if(!g.visible)return
    g.position.copy(position)
    const t=age,spread=1-Math.exp(-7*t)
    // A short pressure wave leaves the central fireball behind.
    shock.quaternion.copy(camera.quaternion)
    shock.scale.setScalar(.4+7.8*(1-Math.exp(-4.8*t)))
    shock.material.opacity=.95*Math.max(0,1-t/.44)**2
    glowBall.scale.setScalar(7+11*spread)
    glowBall.material.opacity=1.35*Math.exp(-4.8*t)
    flare.scale.set(17,2.1,1).multiplyScalar(1+spread)
    flare.material.opacity=1.9*Math.exp(-15*t)
    clouds.visible=t<.97
    if(clouds.visible){
      clouds.material.uniforms.age.value=t
      for(let i=0;i<clouds.count;i++){
        const v=scatter(i,clouds.count,slot)
        body.position.copy(v).multiplyScalar((1.15+(i*7%13)*.087)*spread)
        body.position.y+=t*t*2.3
        body.rotation.set(i*.9,t*2.8+i,v.y*2)
        body.scale.setScalar((.33+.94*spread)*(.68+.062*(i%9)))
        body.updateMatrix()
        clouds.setMatrixAt(i,body.matrix)
      }
      clouds.instanceMatrix.needsUpdate=true
    }
    // Tumbling airframe fragments and faster incandescent trails. Drag
    // slows the light sparks first and gravity bends their paths down.
    const drag=Math.exp(-3.4*t)
    for(let i=0;i<pieces.count;i++){
      const fragment=i<16
      const v=scatter(fragment?i:i-16,fragment?16:pieces.count-16,slot+i*.13)
      const speed=fragment?4+(i*7%8):13+(i*17%27)
      const distance=fragment?speed*t:speed*(1-drag)/3.4
      body.position.copy(v).multiplyScalar(.3+distance)
      body.position.y+=t*(1.4-5*t)
      if(fragment){
        body.rotation.set(i+11*t,i*.65-9*t,5*t+i*4)
        body.scale.set(.095,.23+i%4*.08,.13)
      }else{
        v.multiplyScalar(speed*drag)
        v.y+=1.4-10*t
        body.quaternion.setFromUnitVectors(up,v.normalize())
        body.scale.set(.046,.09+speed*.053*drag,.046)
      }
      body.scale.multiplyScalar(Math.min(1,(1.15-t)*3))
      body.updateMatrix()
      pieces.setMatrixAt(i,body.matrix)
    }
    pieces.instanceMatrix.needsUpdate=true
    pieces.material.opacity=Math.min(1,(1.15-t)*1.9)
  }}
}
