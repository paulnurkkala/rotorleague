import * as T from 'three'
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
export const flat=color=>new T.MeshBasicMaterial({color})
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
// Showroom model. Nose points toward +Z.
export function racer(parent){
  const drone=group(parent), chassis=group(drone)
  const black=solid(0x10151c,.28),carbon=solid(0x252c35,.45),rubber=solid(0x121315,0)
  const alloy=solid(0x788393,.72,.26),silver=solid(0xc1c9ca,.6,.33),copper=solid(0xd75d21,.5)
  const neon=solid(0xcaff16,.14),lit=flat(0xe7ff71),white=solid(0xe7ebe7),red=solid(0xf43d16)
  const props=[]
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
    cyl(chassis,black,x,.265,z,.205,.106)
    cyl(chassis,neon,x,.255,z,.208,.026)
    cyl(chassis,alloy,x,.327,z,.144,.03)
    for(let s=0;s<12;s++)cyl(chassis,black,x+.183*Math.sin(s*.524),.16,z+.183*Math.cos(s*.524),.018,.126,6)
    cyl(chassis,neon,x,-.118,z,.195,.11)
    cyl(chassis,black,x,-.18,z,.115,.045)
    const hub=group(drone,x,.37,z)
    props.push(hub)
    cyl(hub,black,0,.013,0,.128,.068)
    cyl(hub,silver,0,.074,0,.078,.059,6)
    cyl(hub,black,0,.111,0,.038,.032)
    for(let k=0;k<3;k++){
      const blade=group(hub)
      blade.rotation.y=k*Math.PI*2/3+.25*i+.5*j
      const shape=new T.Shape()
      shape.moveTo(-.06,0);shape.quadraticCurveTo(-.18,.55,-.04,.96)
      shape.lineTo(.078,1.03);shape.quadraticCurveTo(.165,.62,.045,.06)
      shape.closePath()
      const prop=mesh(blade,new T.ExtrudeGeometry(shape,{depth:.018,bevelEnabled:false}),black)
      prop.rotation.order='ZXY';prop.rotation.x=Math.PI/2;prop.rotation.z=i*j*.28
      box(blade,neon,.013,-.01,.913,.145,.025,.053).rotation.z=i*j*.28
    }
    bake(hub)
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
  const cam=group(chassis,0,.313,.846)
  cam.rotation.x=-.23
  box(cam,black,0,0,0,.512,.45,.39,.053)
  for(const [z,r,h,m] of [[.19,.215,.14,alloy],[.26,.207,.12,black],[.322,.19,.018,white],[.336,.177,.032,black],[.355,.143,.02,solid(0x1f3271,.6,.09)],[.369,.11,.01,solid(0x080d1e,.2,.09)]]){
    cyl(cam,m,0,0,z,r,h,48).rotation.x=Math.PI/2
  }
  cyl(cam,flat(0x82cbfe),-.041,.052,.38,.021,.007).rotation.x=Math.PI/2
  bake(chassis)
  return {drone,props}
}
export function rival(scene,col){
  const g=group(scene),m=flat(col),dark=solid(0x171925)
  box(g,dark,0,0,0,.38,.25,.61)
  box(g,m,0,.09,0,.4,.11,.6)
  for(const i of [-1,1]){
    box(g,dark,0,0,0,.095,.086,1.15).rotation.y=i*.785
    box(g,m,0,-.04,0,.096,.052,1.15).rotation.y=i*.785
    for(const j of [-1,1]){
      cyl(g,m,i*.39,.02,j*.39,.093,.16,10)
      cyl(g,dark,i*.39,.117,j*.39,.29,.02,14)
    }
  }
  bake(g)
  glow(g,col,2,0,.1,0)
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
