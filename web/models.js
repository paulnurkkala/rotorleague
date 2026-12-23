import * as T from 'three'
import {spinDirection} from './rotors.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export const blue=0x35caff, orange=0xff6535, lime=0xd2ff32
export function group(parent,x=0,y=0,z=0){
  const g=new T.Group()
  g.position.set(x,y,z)
  parent.add(g)
  return g
}
export function mesh(parent,geometry,material,x=0,y=0,z=0){
  const obj=new T.Mesh(geometry,material)
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
// The same immutable paint can share a draw call across all arena panels.
// Mutable materials (e.g. a bludgeon's band) stay unique.
const paints=new Map()
export function flat(color){
  if(!paints.has(color))paints.set(color,new T.MeshBasicMaterial({color}))
  return paints.get(color)
}
export const solid=(color,metalness=.16,roughness=.55)=>new T.MeshStandardMaterial({color,metalness,roughness})
export function box(g,m,x,y,z,w,h,d,r=0){
  return mesh(g,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z)
}
function cyl(g,m,x,y,z,r,h,n=24){
  return mesh(g,new T.CylinderGeometry(r,r,h,n),m,x,y,z)
}
export function texture(w,h,paint){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'),w,h)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
// Bake static geometry in batches by material to keep draw calls low.
export function bake(root){
  const buckets=new Map()
  root.updateMatrixWorld(true)
  const inv=root.matrixWorld.clone().invert()
  root.traverse(o=>{
    if(!o.isMesh)return
    const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
    if(!buckets.has(o.material))buckets.set(o.material,[])
    buckets.get(o.material).push(geo)
    o.geometry.dispose()
  })
  root.clear()
  for(const [material,geos] of buckets)mesh(root,mergeGeometries(geos),material)
}
export function glow(parent,color,size,x,y,z,opacity=.6){
  const mat=new T.SpriteMaterial({map:halo,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending})
  const s=new T.Sprite(mat)
  s.position.set(x,y,z);s.scale.setScalar(size)
  parent.add(s)
  return s
}
const halo=texture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  for(const [t,a] of [[0,1],[.14,.53],[.4,.15],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,128,128)
})
// A short, tapered wake behind each lime blade tip. All four hubs share
// this geometry, mirrored for the two clockwise props.
function propTrails(){
  const points=[],colors=[],indices=[]
  for(let k=0;k<3;k++){
    for(let s=0;s<=24;s++){
      const t=s/24,a=k*Math.PI*2/3-t,halfWidth=.034-.024*t
      const n=points.length/3
      for(const r of [.913-halfWidth,.913+halfWidth]){
        points.push(r*Math.sin(a),-.01,r*Math.cos(a))
        colors.push(1,1,1,(1-t)**1.3)
      }
      if(s)indices.push(n-2,n-1,n,n,n-1,n+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geometry.setIndex(indices)
  return geometry
}
// Showroom model. Nose points toward +Z.
export function racer(parent){
  const drone=group(parent), chassis=group(drone)
  const black=solid(0x10151c,.28),carbon=solid(0x252c35,.45),rubber=solid(0x121315,0)
  const alloy=solid(0x788393,.72,.26),silver=solid(0xc1c9ca,.6,.33),copper=solid(0xd75d21,.5)
  const neon=solid(0xcaff16,.14),lit=flat(0xe7ff71),white=solid(0xe7ebe7),red=solid(0xf43d16)
  const props=[],trails=propTrails()
  const stripe=texture(256,256,c=>{
    c.fillStyle='#15181d';c.fillRect(0,0,256,256)
    for(let i=0;i<32;i++)for(let j=0;j<32;j++){
      c.fillStyle=(i+j)%4<2?'#373941':'#242832'
      c.fillRect(i*8,j*8,7,8)
    }
  })
  stripe.wrapS=stripe.wrapT=T.RepeatWrapping
  carbon.map=stripe;carbon.color.set(0xbfcad3)
  for(const i of [-1,1])for(const j of [-1,1]){
    const x=1.32*i,z=1.18*j
    const arm=group(chassis,x/2,0,z/2)
    arm.rotation.y=Math.atan2(x,z)
    box(arm,carbon,0,0,0,.31,.115,1.86,.035)
    box(arm,neon,0,-.06,.28,.316,.075,1.28,.028)
    for(const k of [-1,1]){
      box(arm,lit,k*.159,-.058,.29,.014,.032,1)
      box(arm,black,k*.055,.065,.17,.043,.043,1.25,.012)
      box(arm,rubber,0,.047,.25+k*.3,.326,.1,.09,.015)
    }
    cyl(chassis,black,x,0,z,.224,.145)
    cyl(chassis,alloy,x,.09,z,.19,.045)
    cyl(chassis,copper,x,.165,z,.184,.11)
    // Stator and copper stay on the arm. The bell, shaft and prop turn together.
    const hub=group(drone,x,.37,z)
    cyl(hub,black,0,-.105,0,.205,.106)
    cyl(hub,neon,0,-.115,0,.208,.026)
    cyl(hub,alloy,0,-.043,0,.144,.03)
    for(let s=0;s<12;s++){
      const a=s*Math.PI/6
      cyl(hub,black,.183*Math.sin(a),-.21,.183*Math.cos(a),.018,.126,6)
      if(s%2===0)box(hub,alloy,.164*Math.sin(a),-.054,.164*Math.cos(a),.032,.012,.07).rotation.y=a
    }
    box(hub,lit,0,-.098,.206,.055,.075,.01)
    cyl(chassis,neon,x,-.118,z,.195,.11)
    cyl(chassis,black,x,-.18,z,.115,.045)
    hub.userData.spinDirection=spinDirection(x,z)
    hub.rotation.y=hub.userData.spinDirection*.22*props.length
    props.push(hub)
    cyl(hub,black,0,.013,0,.128,.068)
    cyl(hub,silver,0,.074,0,.078,.059,6)
    cyl(hub,black,0,.111,0,.038,.032)
    const phase=.25*i+.5*j
    for(let k=0;k<3;k++){
      const blade=group(hub)
      blade.rotation.y=k*Math.PI*2/3+phase
      // A +Z blade turning around +Y travels toward +X. Raise its leading edge.
      blade.rotation.z=hub.userData.spinDirection*.28
      const shape=new T.Shape()
      shape.moveTo(-.06,0);shape.quadraticCurveTo(-.18,.55,-.04,.96)
      shape.lineTo(.078,1.03);shape.quadraticCurveTo(.165,.62,.045,.06)
      shape.closePath()
      const prop=mesh(blade,new T.ExtrudeGeometry(shape,{depth:.018,bevelEnabled:false}),black)
      prop.rotation.x=Math.PI/2
      box(blade,neon,.013,-.01,.913,.145,.025,.053)
    }
    bake(hub)
    hub.trail=mesh(hub,trails,new T.MeshBasicMaterial({
      color:lime,vertexColors:true,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide
    }))
    hub.trail.rotation.y=phase
    hub.trail.scale.x=hub.userData.spinDirection
    // The tips can be edge-on when banking. Light the same motor bell.
    hub.beacon=glow(hub.trail,lime,1.15,0,-.1,0,0)
  }
  // Stacked carbon plates, spacers, flight controller, VTX and battery.
  for(const y of [-.12,.05,.53])box(chassis,carbon,0,y,0,.78,.07,1.98,.04)
  for(const i of [-1,1]){
    for(const z of [-.83,-.37,.32,.85]){
      cyl(chassis,neon,i*.314,.29,z,.046,.5)
      cyl(chassis,alloy,i*.314,.58,z,.05,.04,6)
      cyl(chassis,black,i*.314,.603,z,.024,.009,6)
    }
    box(chassis,neon,i*.38,.32,.69,.092,.5,.72,.04)
    box(chassis,black,i*.432,.3,.65,.025,.25,.48,.01)
    cyl(chassis,silver,i*.455,.32,.74,.061,.04,6).rotation.z=Math.PI/2
    box(chassis,black,i*.36,.35,-.6,.086,.35,.58,.025)
    for(let k=0;k<6;k++)box(chassis,alloy,i*.408,.35,-.8+k*.08,.018,.245,.028)
    box(chassis,lit,i*.392,-.11,0,.021,.028,1.65)
    const ant=group(chassis,.25*i,.35,-.86)
    ant.rotation.x=-.86;ant.rotation.z=-.53*i
    cyl(ant,rubber,0,.59,0,.031,1.18)
    cyl(ant,neon,0,1.15,0,.11,.24)
    cyl(ant,black,0,1.23,0,.12,.145)
    cyl(ant,lit,0,1.3,0,.08,.018)
  }
  for(let i=0;i<3;i++){
    box(chassis,alloy,0,.16+i*.105,0,.664,.025,.65)
    for(let j=0;j<6;j++)box(chassis,black,.314,.204+i*.105,-.25+j*.102,.07,.05,.071)
  }
  box(chassis,rubber,0,.827,-.13,.665,.522,1.49,.088)
  box(chassis,neon,0,.827,-.13,.676,.432,1.38,.06)
  const label=new T.MeshBasicMaterial({map:texture(512,160,c=>{
    c.fillStyle='#caff16';c.fillRect(0,0,512,160)
    c.fillStyle='#13161c';c.font='italic 900 106px Arial';c.fillText('RL  07',86,117)
    for(let j=0;j<3;j++)c.fillRect(4+j*20,26,12,90)
  })})
  for(const side of [-1,1])mesh(chassis,new T.PlaneGeometry(1.1,.343),label,.341*side,.83,-.13).rotation.y=side*Math.PI/2
  for(const z of [-.7,.44]){
    box(chassis,black,0,.81,z,.724,.605,.154,.042)
    box(chassis,alloy,.352,.858,z,.032,.152,.184,.01)
    box(chassis,rubber,.374,.858,z,.022,.084,.16)
  }
  for(const side of [-1,1]){
    const wire=new T.CatmullRomCurve3([new T.Vector3(side*.08,.9,-.83),new T.Vector3(side*.2,.8,-1.26),new T.Vector3(side*.14,.38,-1.28),new T.Vector3(0,.35,-.8)])
    mesh(chassis,new T.TubeGeometry(wire,20,.037,8),side===1?red:black)
  }
  const cam=group(drone,0,.313,.846)
  box(cam,black,0,0,0,.512,.45,.39,.053)
  for(const [z,r,h,m] of [[.19,.215,.14,alloy],[.26,.207,.12,black],[.322,.19,.018,white],[.336,.177,.032,black],[.355,.143,.02,solid(0x1f3271,.6,.09)],[.369,.11,.01,solid(0x080d1e,.2,.09)]]){
    cyl(cam,m,0,0,z,r,h,48).rotation.x=Math.PI/2
  }
  cyl(cam,flat(0x82cbfe),-.041,.052,.38,.021,.007).rotation.x=Math.PI/2
  bake(chassis)
  bake(cam)
  return {drone,props,cameraMount:cam}
}
export function rival(scene,col){
  const g=group(scene),m=flat(col),dark=solid(0x101624),metal=solid(0x77849b,.6)
  const head=flat(0xfff7df),tail=flat(0xff2042)
  // Nose is +Z. A bright camera bezel and twin red rear lamps tell
  // a passer which side of a teammate can receive the ball.
  box(g,dark,0,.015,0,.36,.23,.69,.035)
  box(g,m,0,.16,-.045,.31,.16,.54,.032)
  box(g,metal,0,-.11,0,.4,.035,.67)
  for(const z of [-.19,.09])box(g,dark,0,.16,z,.33,.18,.057)
  cyl(g,head,0,.025,.355,.116,.06,16).rotation.x=Math.PI/2
  cyl(g,dark,0,.025,.39,.076,.03,16).rotation.x=Math.PI/2
  for(const i of [-1,1]){
    box(g,dark,0,0,0,.11,.095,1.22).rotation.y=i*.785
    box(g,m,0,-.055,0,.114,.055,1.2).rotation.y=i*.785
    box(g,m,i*.185,.034,0,.025,.076,.65)
    box(g,tail,i*.107,.012,-.36,.133,.096,.04)
    const aerial=group(g,i*.12,.1,-.27)
    aerial.rotation.set(-.62,0,-i*.44)
    cyl(aerial,dark,0,.136,0,.016,.27,6)
    cyl(aerial,m,0,.27,0,.046,.09,8)
    for(const j of [-1,1]){
      cyl(g,m,i*.415,.016,j*.415,.1,.17,12)
      cyl(g,metal,i*.415,.101,j*.415,.088,.046,12)
      cyl(g,dark,i*.415,.14,j*.415,.3,.018,18)
      cyl(g,m,i*.415,.16,j*.415,.051,.035,8)
      for(const y of [-.5,.5])box(g,m,i*.415,.15,j*.415,.54,.008,.025).rotation.y=y
    }
  }
  bake(g)
  const beacon=glow(g,col,1.45,0,.05,0,.44)
  const jersey=g.children.find(part=>part.material===m)
  const keeper=flat(col===blue?0xffd840:0xffffff)
  g.setGoalie=active=>{
    jersey.material=active?keeper:m
    beacon.material.color.copy(jersey.material.color)
  }
  glow(g,0xff2939,.65,0,.012,-.395,.7)
  glow(g,0xfff7df,.52,0,.025,.42,.72)
  return g
}
export function orb(parent){
  const g=group(parent)
  mesh(g,new T.IcosahedronGeometry(.8,2),solid(0xffd539,.12,.26))
  const geo=new T.IcosahedronGeometry(.808,1)
  g.add(new T.LineSegments(new T.WireframeGeometry(geo),new T.LineBasicMaterial({color:0xa85912})))
  for(let i=0;i<3;i++){
    const hoop=mesh(g,new T.TorusGeometry(.8,.046,6,64),flat(0xfffee4))
    hoop.rotation.set(i===1?1.57:0,i===2?1.57:0,.4)
  }
  glow(g,0xffab18,4.5,0,0,0,.65)
  return g
}
export function bludgeon(parent){
  const g=group(parent),shell=group(g)
  const light=flat(0xf2cdff)
  mesh(shell,new T.IcosahedronGeometry(.455,1),solid(0x47138c,.47,.21))
  const band=new T.MeshBasicMaterial({color:0xc578ff})
  for(let i=0;i<3;i++){
    const ring=mesh(shell,new T.TorusGeometry(.46,.042,5,32),band)
    ring.rotation.set(i===1?1.57:0,i===2?1.57:0,0)
  }
  for(const s of [-1,1])for(const t of [-1,1])for(const u of [-1,1])
    mesh(shell,new T.OctahedronGeometry(.115),light,.256*s,.256*t,.256*u)
  bake(shell)
  const halo=glow(g,0xad39ff,3.8,0,0,0,.8)
  const tail=group(g)
  for(let j=1;j<=5;j++)glow(tail,0xff386f,2.6-j*.28,0,0,-j*.65,.85-j*.13)
  const v=new T.Vector3()
  function update(s,b,onboard=true,me=0){
    g.visible=!onboard||s[b+6]!==me
    const flying=s[b+7]>0,owner=s[b+6],charge=owner<0?0:s[30+14*owner]
    g.position.set(s[b+1],s[b+2],-s[b])
    shell.rotation.set(s[0]*.012,s[0]*.016,0)
    band.color.setHex(flying?0xff4270:0xc578ff)
    halo.material.color.setHex(flying?0xff174a:0xad39ff)
    halo.scale.setScalar(flying?5:3.8+charge*(2+Math.sin(s[0]*.16)))
    tail.visible=flying
    if(flying)tail.lookAt(v.set(s[b+4],s[b+5],-s[b+3]).add(g.position))
  }
  return {g,update}
}
export function explosion(parent){
  const g=group(parent),lines=[]
  // Expanding fragments are oriented in world space around the impact.
  for(let i=0;i<42;i++){
    const a=i*2.39996,y=(i+.5)/21-1,r=Math.sqrt(1-y*y)
    const v=new T.Vector3(r*Math.cos(a),y,r*Math.sin(a)).multiplyScalar(.56+.43*Math.random())
    lines.push(...v.toArray(),...v.multiplyScalar(.57).toArray())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(lines,3))
  const sparks=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xffdba1,transparent:true}))
  g.add(sparks)
  const fire=glow(g,0xff3a13,10,0,0,0),core=glow(g,0xffeeee,4,0,0,0)
  g.visible=false
  return {g,update(position,age){
    g.visible=age>=0&&age<1
    if(!g.visible)return
    g.position.copy(position)
    sparks.scale.setScalar(.7+5*Math.sqrt(age))
    sparks.material.opacity=1-age
    fire.material.opacity=1.6*(1-age)**2
    core.material.opacity=2*(1-age)**4
  }}
}
