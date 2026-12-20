import * as T from 'three'
import {group,mesh,box,glow,bake,flat,solid,texture,orange,blue} from './models.js'
const tau=Math.PI*2
function fieldMap(){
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
      c.strokeRect(-w/2+22,-h/2+22,w-44,h/2-22)
      c.beginPath();c.arc(0,-1280,420,0,tau);c.stroke()
      c.fillStyle=color+'26';c.fill()
      c.beginPath();c.arc(0,-1280,118,0,tau);c.stroke()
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
function stand(parent,w){
  const dark=flat(0x131828),metal=flat(0x33384b),trim=flat(0x73788a),light=flat(0xfff7ea)
  const seats=new T.MeshBasicMaterial({map:texture(1024,128,c=>{
    c.fillStyle='#111521';c.fillRect(0,0,1024,128)
    for(let i=0;i<7500;i++){
      c.fillStyle=['#4b4660','#343343','#22293e','#777789','#e79362','#ada5a9'][i%6]
      c.fillRect(Math.random()*1024,Math.random()*128,2+Math.random()*3,2)
    }
  })})
  const count=Math.round(w/12)
  const span=w/count
  const ad=new T.MeshBasicMaterial({map:texture(1024,96,c=>{
    c.fillStyle='#171d30';c.fillRect(0,0,1024,96)
    c.fillStyle='#e0e5f2';c.font='italic 900 74px Arial';c.fillText('ROTOR LEAGUE',132,76)
    c.fillStyle='#c9fb28'
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(795+50*i,12);c.lineTo(832+50*i,12);c.lineTo(804+50*i,82);c.lineTo(767+50*i,82);c.fill()
    }
  })})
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
export function arena(scene,dims){
  const [l,w,h,gx,gz,gr]=dims
  scene.fog=new T.FogExp2(0xb48a95,.0067)
  mountains(scene)
  const floor=mesh(scene,new T.PlaneGeometry(w,l),new T.MeshBasicMaterial({map:fieldMap()}))
  floor.rotation.x=-Math.PI/2
  const stadium=group(scene)
  for(const side of [-1,1]){
    const end=group(stadium,0,0,side*(l/2+.08)),wall=group(stadium,side*(w/2+.08),0,0)
    end.rotation.y=side===1?Math.PI:0
    wall.rotation.y=-side*Math.PI/2
    stand(end,w+1);stand(wall,l)
    const ring=group(scene,0,gz,side*gx)
    const color=side===1?blue:orange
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
    const stripe=flat(color)
    for(let k=0;k<2;k++){
      box(stadium,stripe,0,h*k+.05,side*l/2,w,.1,.1)
      for(let a of [-1,1])box(stadium,stripe,a*w/2,h*k+.05,side*l/4,.1,.1,l/2)
    }
    for(let a of [-1,1])box(stadium,stripe,a*w/2,h/2,side*l/2,.14,h,.14)
  }
  bake(stadium)
  const cage=new T.BoxGeometry(w,h,l,w/5,h/5,l/5)
  const lines=new T.LineSegments(new T.WireframeGeometry(cage),new T.LineBasicMaterial({color:0xc4d5fb,transparent:true,opacity:.105,depthWrite:false}))
  lines.position.y=h/2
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
