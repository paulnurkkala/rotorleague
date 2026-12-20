import * as T from 'three'
const names=['YOU','NOVA','GHOST','VIPER','BLAZE','ECHO']
const team=['#55ddff','#ff865c']
const yellow='#ffdf46'
const v=new T.Vector3()
const tau=2*Math.PI
const num=x=>String(x).padStart(2,'0')
export function hud(canvas,camera,data){
  const state=data.world,p=state.subarray(20,34),owner=state[3]
  const w=innerWidth,h=innerHeight,x=w/2,y=h/2
  const c=canvas.getContext('2d')
  c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
  c.clearRect(0,0,w,h)
  c.textAlign='center';c.textBaseline='middle'
  c.shadowColor='#020612';c.shadowBlur=4
  function text(str,X,Y,col='white',font='bold 15px Cond'){
    c.fillStyle=col;c.font=font;c.fillText(str,X,Y)
  }
  function dot(X,Y,r,col,stroke=false){
    c.beginPath();c.arc(X,Y,r,0,tau)
    if(stroke){c.lineWidth=2;c.strokeStyle=col;c.stroke()}else{c.fillStyle=col;c.fill()}
  }
  function project(n,e,a){
    v.set(e,a,-n).applyMatrix4(camera.matrixWorldInverse)
    const behind=v.z>=-.001
    if(behind&&Math.abs(v.x)+Math.abs(v.y)<.001)v.y=-1
    v.z=Math.min(v.z,-.001)
    v.applyMatrix4(camera.projectionMatrix)
    const k=Math.max(1,Math.abs(v.x)/.9,Math.abs(v.y)/.78)
    const outside=behind||Math.abs(v.x)>1||Math.abs(v.y)>1
    return [x+x*v.x/k,y-y*v.y/k,k>1||behind,outside,x+x*v.x,y-y*v.y]
  }
  const labels=[[x,42,122]]
  function marker(coords,label,col,ball=false){
    const pilot=!ball
    const [edgeX,edgeY,edge,outside,fullX,fullY]=project(...coords)
    const off=ball?outside:edge
    const X=ball&&!outside?fullX:edgeX,Y=ball&&!outside?fullY:edgeY
    const dist=Math.hypot(coords[0]-p[0],coords[1]-p[1],coords[2]-p[2])
    if(off){
      c.save();c.translate(X,Y);c.rotate(Math.atan2(Y-y,X-x))
      if(pilot)c.scale(.75,.75)
      c.fillStyle=col;c.beginPath();c.moveTo(10,0);c.lineTo(-6,-7);c.lineTo(-3,0);c.lineTo(-6,7);c.fill();c.restore()
    }else if(ball)dot(X,Y,Math.max(13,Math.min(90,h*.68/dist)),col,true)
    if(pilot){
      // Keep each name clear of its aircraft. Distant pilots get only
      // their team lights, and nearby off-screen threats get range.
      if(dist>38||(off&&dist>=16))return
      const size=Math.round(Math.max(9,Math.min(12,13-dist*.11)))
      const labelY=Y-(off?14:Math.max(11,Math.min(64,h*.19/dist))+6)
      if(labelY<12||labels.some(([a,b,r])=>Math.abs(a-X)<r+18&&Math.abs(b-labelY)<16))return
      labels.push([X,labelY,18])
      text(off?Math.round(dist)+'m':label,X,labelY,col,'bold '+size+'px Cond')
      return
    }
    if(ball&&off){
      let labelY=Y-16
      const labelX=Math.max(48,Math.min(w-48,X))
      for(let attempt=0;attempt<7;attempt++){
        if(labelY<18)labelY=Y+22
        if(!labels.some(([a,b,r])=>Math.abs(a-labelX)<r+40&&Math.abs(b-labelY)<20))break
        labelY+=labelY>Y?21:-21
      }
      labels.push([labelX,labelY,40])
      text(label+' '+Math.round(dist)+'m',labelX,labelY,col)
    }
  }
  if(owner!==0)marker(state.slice(8,11),'BALL',yellow,true)
  for(let i=1;i<6;i++){
    const b=state.subarray(20+i*14,34+i*14)
    const col=team[+(i>=3)]
    if(state[104+i]){
      const [X,Y,off]=project(...b.slice(0,3))
      if(!off)text('×',X,Y-14,'white','bold 20px Cond')
      continue
    }else if(i<3){
      for(let n=1;n<=9;n++){
        const t=n*.12
        const [X,Y,off]=project(b[0]+b[3]*t,b[1]+b[4]*t,b[2]+b[5]*t)
        if(!off){c.globalAlpha=.83-n*.055;dot(X,Y,n===9?3.5:1.5,col,n===9)}
      }
      c.globalAlpha=1
    }else{
      const delta=[b[0]-p[0],b[1]-p[1],b[2]-p[2]]
      const d=Math.hypot(...delta)
      const closing=-delta.reduce((sum,a,k)=>sum+a*(b[3+k]-p[3+k]),0)/d
      if(d<7||d<closing*1.3){
        const [X,Y]=project(...b.slice(0,3))
        const a=Math.atan2(Y-y,X-x)
        c.beginPath();c.arc(x,y,70,a-.25,a+.25)
        c.lineWidth=5;c.strokeStyle='#ff552e';c.stroke()
      }
    }
    if(i!==owner)marker(b.slice(0,3),names[i],col)
  }
  for(let i=0;i<data.preview.length;i+=3){
    const [X,Y,off]=project(...data.preview.slice(i,i+3))
    if(!off)dot(X,Y,2,yellow)
  }
  dot(x,y,2.5,'white')
  c.lineWidth=2;c.strokeStyle='white'
  for(let i=0;i<4;i++){
    c.beginPath();c.arc(x,y,11,i*Math.PI/2-.41,i*Math.PI/2+.41);c.stroke()
  }
  if(data.sight){
    const [,, ,outside,X,Y]=project(...data.sight.pos)
    if(!outside){
      c.save();c.translate(X,Y);c.rotate(Math.PI/4)
      c.lineWidth=2.5;c.strokeStyle=data.sight.clear?'#86ff73':yellow
      c.strokeRect(-6,-6,12,12);c.restore()
    }
  }
  if(data.showTilt)text('TILT '+Math.round(data.tilt*180/Math.PI)+'°',x,y-50,'white','500 14px Mono')
  if(state[104])text('DISABLED  '+(state[104]/250).toFixed(1)+'s',x,y+54,'#ffad8b','bold 22px Cond')
  else if(state.slice(107,110).some((ticks,j)=>ticks>100&&state[113+j]===0))text('BASH',x,y+54,yellow,'bold 20px Cond')
  if(owner===0){
    const t=p[12],bob=Math.sin(t*24)*Math.exp(-6*t)*(25+18*p[11])
    const r=Math.min(w*.36,h*.52),base=h+r-h*.15+bob
    const gradient=c.createRadialGradient(x-.26*r,base-r,3,x,base,r*1.3)
    gradient.addColorStop(0,'#fffde5');gradient.addColorStop(.28,'#ffce33');gradient.addColorStop(1,'#bb4c04')
    dot(x,base,r,gradient)
    c.lineWidth=5;c.strokeStyle='#fff8b1';c.stroke()
    c.save();c.clip()
    for(const side of [-1,1])dot(x+r*side,base,r*.96,'#fff5ad',true)
    c.restore()
    text('POSSESSION',x,h*.9,'#3b2900','bold 18px Cond')
    c.fillStyle='#121728bb';c.fillRect(x-65,y+41,130,7)
    c.fillStyle=yellow;c.fillRect(x-65,y+41,130*p[10],7)
  }
  const sec=Math.ceil(state[7])
  c.fillStyle='#0b1221df';c.fillRect(x-105,18,210,44)
  for(let k=0;k<2;k++){
    const X=x+(k?79:-79)
    c.fillStyle=team[k];c.fillRect(X-26,18,52,44)
    text(state[k+1],X,40,'#10182a','bold 27px Cond')
  }
  text(sec?Math.floor(sec/60)+':'+num(sec%60):'OT',x,40,'white','bold 25px Cond')
  if(state[4])text(state[6]?'ORANGE SCORES':'BLUE SCORES',x,h*.33,'white','italic 900 56px Race')
  const speed=Math.hypot(...p.slice(3,6))
  text(Math.round(speed*3.6)+' KM/H',68,h-39,'white','500 15px Mono')
  text('ALT '+p[2].toFixed(1)+' M',w-76,h-39,'white','500 15px Mono')
  if(state[0]<1450&&owner!==0&&w>760)text('FLY INTO THE BALL   /   HOLD & RELEASE '+(data.radio?'THROW':'SPACE')+'   /   ESC PAUSE',x,h-39,'white','500 12px Mono')
}
