import * as T from 'three'
import {replayOpacity} from './replay-camera.js'
import {group,mesh,box,glow,bake,flat,solid,texture,orange,blue} from './models.js'
const tau=Math.PI*2
function fieldMap(outline,wMetres,lMetres,gx,creaseRadius){
  return texture(1792,3072,(c,w,h)=>{
    c.fillStyle='#1c2534';c.fillRect(0,0,w,h)
    for(let i=0;i<2;i++){
      c.save()
      c.translate(w/2,h/2)
      if(i)c.rotate(Math.PI)
      const color=i?'#37c6ff':'#ff6542'
      const g=c.createLinearGradient(0,0,0,-h/2)
      g.addColorStop(0,'#202737');g.addColorStop(1,i?'#154668':'#633338')
      c.fillStyle=g;c.fillRect(-w/2,-h/2,w,h/2)
      c.strokeStyle=color;c.lineWidth=10
      c.save()
      c.beginPath();c.rect(-w/2,-h/2,w,h/2);c.clip()
      c.beginPath()
      for(const [x,z] of outline)c.lineTo(x*(w-44)/wMetres,z*(h-44)/lMetres)
      c.closePath();c.stroke()
      c.restore()
      c.fillRect(-w/2,-4,w,8)
      const goal=-gx*h/lMetres
      c.beginPath();c.arc(0,goal,creaseRadius*h/lMetres,0,tau);c.stroke()
      c.fillStyle=color+'26';c.fill()
      c.beginPath();c.arc(0,goal,118,0,tau);c.stroke()
      c.lineWidth=4
      c.strokeRect(-710,-1320,1420,1320)
      c.strokeStyle='#9cacbf';c.beginPath();c.arc(0,0,302,Math.PI,tau);c.stroke()
      c.fillStyle=color
      for(const dir of [-1,1]){
        for(let k=0;k<18;k++){
          c.fillRect(dir*753,-80*k-65,dir*(k%3?33:77),5)
        }
        for(let k=0;k<4;k++){
          c.beginPath()
          c.moveTo(dir*465,-650-k*51);c.lineTo(dir*520,-696-k*51);c.lineTo(dir*575,-650-k*51)
          c.strokeStyle=color;c.lineWidth=14;c.stroke()
        }
      }
      c.restore()
    }
    c.strokeStyle='#8894ad40';c.lineWidth=2
    for(let x=0;x<=w;x+=128)for(let y=0;y<h;y+=128)c.strokeRect(x+2,y+2,124,124)
    c.fillStyle='#edf1fb';c.textAlign='center';c.font='italic 900 112px Arial';c.fillText('RL',w/2,h/2+115)
  })
}
function mountains(scene){
  let seed=311
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const sky=mesh(scene,new T.SphereGeometry(550,48,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
    void main(){
      vec3 d=normalize(dir);
      float a=clamp(d.y+.03,0.,1.);
      vec3 sky=mix(vec3(1.,.68,.44),vec3(.83,.55,.59),smoothstep(.0,.21,a));
      sky=mix(sky,vec3(.29,.38,.6),smoothstep(.13,.52,a));
      sky=mix(sky,vec3(.065,.11,.27),smoothstep(.44,.94,a));
      float r=length(d-normalize(vec3(.36,.144,-1.)));
      sky+=vec3(1.,.66,.27)*(.44*exp(-r*4.)+.85*exp(-r*20.)+1.-smoothstep(.046,.05,r));
      gl_FragColor=vec4(sky,1.);
    }`
  }))
  sky.renderOrder=-10
  for(let layer=0;layer<3;layer++){
    const vertices=[]
    let last
    for(let k=0;k<=256;k++){
      const a=tau*k/256, r=310-layer*70
      const h=26+9*(2-layer)+12*Math.sin(7*a+layer)+9*Math.sin(a*12)+7*Math.sin(a*19+layer)+rand()*10
      const row=[[r*Math.sin(a),h,r*Math.cos(a)],[(r-36)*Math.sin(a),-2,(r-36)*Math.cos(a)]]
      if(last)vertices.push(...last[0],...last[1],...row[0],...row[0],...last[1],...row[1])
      last=row
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    mesh(scene,geo,new T.MeshBasicMaterial({color:[0xb7858b,0x906f81,0x635d78][layer],side:T.DoubleSide,fog:false}))
  }
  const city=group(scene),m=flat(0x393955),windows=flat(0xffca9e)
  for(let i=0;i<140;i++){
    const x=(rand()-.5)*340,z=(rand()-.5)*320
    if(Math.abs(x)<68&&Math.abs(z)<100)continue
    const h=rand()**3*43+10,w=rand()*10+3
    box(city,m,x,h/2,z,w,h,w)
    if(i%2===0){
      box(city,m,x,h,z,.28,14,.28)
      box(city,windows,x,h+7,z,.44,.46,.44)
    }
    for(let j=0;j<5;j++)box(city,windows,x,h-j*.93-.8,z,w+.03,.125,w+.03)
  }
  bake(city)
}
function standMaterials(){
  const seats=new T.MeshBasicMaterial({map:texture(1024,128,c=>{
    c.fillStyle='#111521';c.fillRect(0,0,1024,128)
    for(let i=0;i<7500;i++){
      c.fillStyle=['#4b4660','#343343','#22293e','#777789','#e79362','#ada5a9'][i%6]
      c.fillRect(Math.random()*1024,Math.random()*128,2+Math.random()*3,2)
    }
  })})
  const ad=new T.MeshBasicMaterial({map:texture(1024,96,c=>{
    c.fillStyle='#171d30';c.fillRect(0,0,1024,96)
    c.fillStyle='#e0e5f2';c.font='italic 900 74px Arial';c.fillText('ROTOR LEAGUE',132,76)
    c.fillStyle='#c9fb28'
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(795+50*i,12);c.lineTo(832+50*i,12);c.lineTo(804+50*i,82);c.lineTo(767+50*i,82);c.fill()
    }
  })})
  return {seats,ad}
}
function stand(parent,w,{seats,ad}){
  const dark=flat(0x131828),metal=flat(0x33384b),trim=flat(0x73788a),light=flat(0xfff7ea)
  const count=Math.max(1,Math.round(w/12))
  const span=w/count
  box(parent,dark,0,1,-2,w,2,4)
  for(let k=0;k<count;k++){
    const x=(k+.5)*span-w/2
    const col=flat((parent.position.z||-x)>0?blue:orange)
    box(parent,col,x,1.87,0,span-.06,.13,.08)
    box(parent,metal,x-span/2,8,-3,.48,16,4)
    for(let j=0;j<2;j++){
      mesh(parent,new T.PlaneGeometry(span-.35,6.5),seats,x,4.6+j*6,-3-j*3).rotation.x=-.55
      mesh(parent,new T.PlaneGeometry(span-.1,1.24),ad,x,2.65+j*6,-.35-j*3)
      box(parent,metal,x,2.45+j*6,-1.22-j*3,span,1.9,1.6)
      box(parent,col,x,3.32+j*6,-.37-j*3,span,.09,.05)
    }
    box(parent,dark,x,14.2,-6,span-.12,.71,9).rotation.x=.13
    box(parent,trim,x,13.63,-1.55,span-.14,.45,.34)
    box(parent,light,x,13.47,-1.32,span*.8,.13,.18)
    if(k%3===1){
      box(parent,dark,x,17,-7,.65,16,.65)
      box(parent,metal,x,24,-7,7,2.2,.44)
      for(let j=-4;j<=4;j++)for(let i=0;i<2;i++)box(parent,light,x+j*.73,23.59+i*.81,-6.71,.61,.61,.16)
    }
  }
}
// Intersections of successive tangent planes. Each corner has four
// vertices bounding three planar banks, matching the core's normals.
export function perimeter(l,w,r){
  const out=[]
  for(let j=0;j<4;j++){
    const cx=(j===0||j===3?1:-1)*(w/2-r),cz=(j<2?1:-1)*(l/2-r)
    for(let i=0;i<4;i++){
      const a=(8*j+2*i+1)*Math.PI/16,rad=r/Math.cos(Math.PI/16)
      out.push([cx+rad*Math.cos(a),cz+rad*Math.sin(a)])
    }
  }
  return out
}
export function arena(scene,dims){
  const [l,w,h,gx,gz,gr,r,inset,offset,bw,bh]=dims
  scene.fog=new T.FogExp2(0xb48a95,.0067)
  mountains(scene)
  const outline=perimeter(l,w,r)
  const creaseRadius=gr*3
  const ground=new T.ShapeGeometry(new T.Shape(outline.map(([x,z])=>new T.Vector2(x,-z))))
  const {position,uv}=ground.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/w+.5,position.getY(i)/l+.5)
  const floor=mesh(scene,ground,new T.MeshBasicMaterial({map:fieldMap(outline,w,l,gx,creaseRadius)}))
  floor.rotation.x=-Math.PI/2
  const stadium=group(scene),stands=standMaterials()
  const grid=[]
  const levels=Math.round(h/5)
  for(let i=0;i<outline.length;i++){
    const [x,z]=outline[i],[xx,zz]=outline[(i+1)%outline.length]
    const dx=xx-x,dz=zz-z,length=Math.hypot(dx,dz)
    const wall=group(stadium,(x+xx)/2,0,(z+zz)/2)
    wall.rotation.y=Math.atan2(-dz,dx)
    stand(wall,length,stands)
    const panels=Math.round(length/5)
    for(let j=0;j<panels;j++){
      const u=x+dx*j/panels,v=z+dz*j/panels
      grid.push(u,0,v,u,h,v)
      const col=flat(v+dz*.5/panels>0?blue:orange)
      for(const y of [.07,h])box(wall,col,length*((j+.5)/panels-.5),y,0,length/panels,.11,.11)
    }
    for(let j=1;j<levels;j++)grid.push(x,h*j/levels,z,xx,h*j/levels,zz)
    if(i%4===0||i%4===3)box(stadium,flat(z>0?blue:orange),x,h/2,z,.15,h,.15)
  }
  // Clip the roof mesh at the same facets as the walls.
  for(const flip of [false,true]){
    const extent=(flip?w:l)/2
    for(let n=5-extent;n<extent;n+=5){
      const ends=[]
      for(let i=0;i<outline.length;i++){
        const [x,z]=outline[i],[xx,zz]=outline[(i+1)%outline.length]
        const t=flip?(n-x)/(xx-x):(n-z)/(zz-z)
        if(t>=0&&t<1)ends.push(x+t*(xx-x),h,z+t*(zz-z))
      }
      if(ends.length===6)grid.push(...ends)
    }
  }
  for(const side of [-1,1]){
    const ring=group(scene,0,gz,side*gx)
    const color=side===1?blue:orange
    // Stop the tube and its rim at the back wall so they don't tint the stands.
    const start=Math.acos(Math.min(1,(l/2-gx)/creaseRadius)),arc=tau-2*start
    const field=mesh(scene,new T.CylinderGeometry(creaseRadius,creaseRadius,h,96,1,true,start,arc),
      new T.MeshBasicMaterial({color,transparent:true,opacity:.065,side:T.DoubleSide,depthWrite:false}),0,h/2,side*gx)
    if(side<0)field.rotation.y=Math.PI
    const edge=new T.TorusGeometry(creaseRadius,.055,6,96,arc)
    const line=new T.MeshBasicMaterial({color,transparent:true,opacity:.65,depthWrite:false})
    for(const y of [.06,h-.06])mesh(field,edge,line,0,y-h/2,0).rotation.set(Math.PI/2,0,Math.PI/2+start)
    const frame=solid(0x202737),trim=flat(color),stripe=flat(0xfff5dc)
    const face=new T.MeshBasicMaterial({color,transparent:true,opacity:.28,depthWrite:false})
    for(let i=0;i<4;i++){
      if(i===2)continue // leave the floor approach open
      const pivot=group(stadium,0,gz,side*(gx-inset))
      pivot.rotation.z=i*Math.PI/2
      const board=group(pivot,0,offset,0)
      board.rotation.x=-side*Math.PI/4
      box(board,face,0,0,0,bw,bh,.08)
      for(const d of [-1,1]){
        box(board,frame,0,d*bh/2,0,bw+.2,.22,.18)
        box(board,frame,d*bw/2,0,0,.22,bh,.18)
        box(board,trim,0,d*(bh/2-.17),0,bw,.14,.14)
        box(board,trim,d*(bw/2-.17),0,0,.14,bh-.25,.14)
        for(let k=-1;k<=1;k++){
          box(board,trim,d*1.62,k*1.12,0,3.5,.08,.1).rotation.z=d*.33
          box(board,stripe,d*.53,k*1.12-.39,0,1.12,.095,.12).rotation.z=d*.33
        }
      }
    }
    mesh(ring,new T.TorusGeometry(gr,.24,10,96),solid(0x252932))
    mesh(ring,new T.TorusGeometry(gr-.14,.122,10,96),flat(color))
    for(let i=0;i<12;i++){
      const angle=tau*i/12
      const m=mesh(ring,new T.TorusGeometry(gr,.25,8,18,tau/12-.052),flat(color))
      m.rotation.z=angle+.026
      box(ring,flat(0xffffff),Math.cos(angle)*gr,Math.sin(angle)*gr,0,.4,.08,.56).rotation.z=angle
      glow(ring,color,2.8,Math.cos(angle)*gr,Math.sin(angle)*gr,0,.48)
    }
    bakeRing(ring)
  }
  bake(stadium)
  const cage=new T.BufferGeometry()
  cage.setAttribute('position',new T.Float32BufferAttribute(grid,3))
  const lines=new T.LineSegments(cage,new T.LineBasicMaterial({color:0xc4d5fb,transparent:true,opacity:.105,depthWrite:false}))
  scene.add(lines)
  const sun=new T.DirectionalLight(0xffdfa7,3.5)
  sun.position.set(4,8,-6)
  scene.add(sun,new T.HemisphereLight(0xf7f4ff,0x9da7bb,1.85))
  return lines
}
function bakeRing(ring){
  const solidParts=group(ring)
  for(const child of [...ring.children])if(child.isMesh)solidParts.add(child)
  bake(solidParts)
}

// Match the engine's north/east/up obstacle boxes exactly. All trim is paint
// or shallow relief so gaps in the concrete can be flown at full speed.
export function foundry(scene,blocks){
  const live=group(scene),replay=group(scene),steel=solid(0x273342),rust=solid(0x9d5744)
  const concrete=texture(512,512,(c,w,h)=>{
    c.fillStyle='#877f7f';c.fillRect(0,0,w,h)
    for(let y=0;y<512;y+=128)for(let x=0;x<512;x+=128){
      c.fillStyle='rgba(32,31,39,'+Math.random()*.3+')'
      c.fillRect(x,y,128,128)
      c.strokeStyle='#34333d';c.lineWidth=1;c.strokeRect(x,y,128,128)
      for(const a of [10,118])for(const b of [10,118]){
        c.fillStyle='#36343d';c.fillRect(x+a,y+b,3,3)
      }
    }
    for(let i=0;i<12000;i++){
      c.fillStyle=i%2?'#15171f1e':'#ffeadd21'
      c.fillRect(Math.random()*w,Math.random()*h,Math.random()*4,i%36?2:Math.random()*85)
    }
  })
  concrete.wrapS=concrete.wrapT=T.RepeatWrapping
  const stone=new T.MeshStandardMaterial({map:concrete,roughness:.95})
  const signs=[blue,orange].map((color,i)=>new T.MeshBasicMaterial({map:texture(768,384,c=>{
    c.fillStyle='#151c25';c.fillRect(0,0,768,384)
    c.fillStyle='#'+color.toString(16).padStart(6,'0')
    c.textAlign='center';c.font='italic 900 175px sans-serif'
    c.fillText(i?'02':'01',384,225)
    c.font='bold 43px monospace';c.fillStyle='#e7e3d8';c.fillText('F O U N D R Y',384,303)
    for(const side of [-1,1])for(let j=0;j<2;j++){
      const x=384+side*(244+55*j)
      c.lineWidth=22;c.strokeStyle='#d0ff33';c.beginPath();c.moveTo(x,125)
      c.lineTo(x+side*32,192);c.lineTo(x,259);c.stroke()
    }
  })}))
  for(let k=0;k<blocks.length;k+=6){
    const site=group(replay)
    const [north,x,y,depth,w,h]=blocks.subarray(k,k+6)
    const z=-north,light=flat(north<0?blue:north>0?orange:0xd0ff33)
    const meshBox=box(site,stone,x,y,z,2*w,2*h,2*depth)
    const uv=meshBox.geometry.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*(j<8?depth:w)/4,uv.getY(j)*(j>=8&&j<16?depth:h)/4)
    if(h<1){
      box(site,steel,x,y-.34,z,2*w+.04,.32,2*depth+.04)
      box(site,light,x,y+.36,z,2*w+.06,.12,2*depth+.06)
      continue
    }
    for(const u of [-1,1])for(const v of [-1,1]){
      box(site,rust,x+u*(w-.09),y,z+v*(depth-.09),.25,h*2,.25)
      box(site,light,x+u*w,y,z+v*depth,.1,h*2,.1)
    }
    for(let dh=-h+3;dh<h;dh+=6)box(site,steel,x,y+dh,z,2*w+.06,.32,2*depth+.06)
    if(w===8){
      for(const dir of [-1,1]){
        mesh(site,new T.PlaneGeometry(13,6.5),signs[+(north>0)],x,16,z+dir*(depth+.06)).rotation.y=dir<0?Math.PI:0
        for(const level of [4,23])for(let j=-3;j<=3;j++){
          box(site,steel,x+j*2,level,z+dir*(depth+.05),1.7,2.5,.1)
          box(site,light,x+j*2,level-1.22,z+dir*(depth+.12),1.7,.08,.06)
        }
      }
    }
  }
  // Keep the live map batched by material. Only external replay cameras
  // need separate slabs, including their signs, trim and painted edges.
  const parts=replay.children.map(site=>{
    bake(site)
    const bounds=new T.Box3().setFromObject(site)
    const center=bounds.getCenter(new T.Vector3())
    const halfSize=bounds.getSize(new T.Vector3()).multiplyScalar(.5)
    const surfaces=site.children.map(piece=>{
      const paint=piece.material
      mesh(live,piece.geometry.clone(),paint)
      const faded=paint.clone()
      faded.transparent=true
      faded.depthWrite=false
      return {piece,paint,faded}
    })
    return {center,halfSize,surfaces}
  })
  bake(live)
  live.visible=replay.visible=false
  return function showFoundry(active,sight){
    live.visible=active&&!sight
    replay.visible=active&&!!sight
    if(!replay.visible)return
    for(const part of parts){
      const alpha=replayOpacity(sight,part.center,part.halfSize)
      for(const {piece,paint,faded} of part.surfaces){
        faded.opacity=alpha
        piece.material=alpha===1?paint:faded
      }
    }
  }
}
