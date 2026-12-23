import * as T from 'three'
import {shotGraphics} from './shot-fx.js'
import {isGoalie,heldWeapon,weaponCount,weaponOffset,respawn,respawnTicks,killer,knockoutCount,latestKnockout,
  names,statsOffset,lane,kickoffAge,scorer,assister,countdown,overtime} from './match.js'
const team=['#55ddff','#ff865c']
const yellow='#ffdf46'
const v=new T.Vector3()
const tau=2*Math.PI
const num=x=>String(x).padStart(2,'0')
// Clip at a plane just in front of the pilot. A keeper can see the
// intercept even when the goal itself is behind the FPV camera.
function drawAim(c,camera,w,h,aim,me){
  const {start,end,gold,path,crossing,i}=aim
  const color=gold?'#ffdf46':'#eb96ff'
  const ally=(i<3)===(me<3)
  const local=(p,k=0)=>new T.Vector3(p[k+1],p[k+2],-p[k]).applyMatrix4(camera.matrixWorldInverse)
  const pixels=p=>{
    const projected=p.clone().applyMatrix4(camera.projectionMatrix)
    return [(1+projected.x)*w/2,(1-projected.y)*h/2]
  }
  const points=[local(start)]
  if(path)for(let k=0;k<path.length;k+=3)points.push(local(path,k))
  points.push(local(crossing||end))
  c.save()
  c.globalAlpha=ally ? .58 : 1
  c.shadowBlur=0
  function stroke(width,ink){
    c.strokeStyle='#100e21bd';c.lineWidth=width+2.5;c.stroke()
    c.strokeStyle=ink;c.lineWidth=width;c.stroke()
  }
  c.setLineDash(gold?[7,5]:[3,5])
  let target=null
  c.beginPath()
  for(let j=1;j<points.length;j++){
    let a=points[j-1],b=points[j]
    if(a.z>-3&&b.z>-3)continue
    if(a.z>-3)a=a.clone().lerp(b,(-3-a.z)/(b.z-a.z))
    if(b.z>-3)b=b.clone().lerp(a,(-3-b.z)/(a.z-b.z))
    c.moveTo(...pixels(a))
    target=pixels(b)
    c.lineTo(...target)
  }
  stroke(crossing?2.6:1.9,color);c.setLineDash([])
  if(target){
    const [X,Y]=target
    const r=crossing?14:9
    c.translate(X,Y)
    c.beginPath();c.arc(0,0,r,0,tau);stroke(2.5,ally?team[+(me>=3)]:'#ff634d')
    c.beginPath()
    for(let k=0;k<4;k++){
      c.moveTo(r*.55,0);c.lineTo(r+4,0)
      c.rotate(Math.PI/2)
    }
    stroke(2,color)
    if(crossing){
      c.fillStyle=color
      c.beginPath();c.arc(0,0,3,0,tau);c.fill()
    }
  }
  c.restore()
}
// The camera moves to spawn immediately. Let the edges catch the
// impact while keeping the center, countdown and incoming play readable.
function impact(c,w,h,age){
  if(age<0||age>.54)return
  const x=w/2,y=h/2,t=age/.54
  c.save()
  c.translate(x,y)
  c.globalAlpha=(1-t)**2
  const glare=c.createRadialGradient(0,0,0,0,0,Math.hypot(x,y))
  glare.addColorStop(0,'#ffebad08')
  glare.addColorStop(.58,'#ff813153')
  glare.addColorStop(1,'#ff3516fa')
  c.fillStyle=glare
  c.fillRect(-x,-y,w,h)
  c.scale(x,y)
  for(let i=0;i<44;i++){
    const a=i*2.39996,r=.32+(i*13%19)*.024+1.45*t
    c.rotate(a)
    c.fillStyle=i%3?'#ffe09b':'#ff6827'
    c.beginPath()
    c.moveTo(r,0);c.lineTo(r+.11+i%5*.064,-.006);c.lineTo(r+.12,.007)
    c.fill()
    c.rotate(-a)
  }
  c.restore()
}

export function hud(canvas,camera,data){
  const me=data.me??0,side=me<3?1:-1,myTeam=+(me>=3)
  const state=data.world,p=state.subarray(20+me*14,34+me*14),owner=state[3]
  const armed=heldWeapon(state,me)>=0
  const w=innerWidth,h=innerHeight,x=w/2,y=h/2
  const c=canvas.getContext('2d')
  c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
  c.clearRect(0,0,w,h)
  if(state[respawn+me]>0){
    const age=(respawnTicks-state[respawn+me])/250+Math.max(data.rest||0,data.goalAge||0)
    impact(c,w,h,age)
  }
  c.textAlign='center';c.textBaseline='middle'
  c.shadowColor='#020612';c.shadowBlur=data.fast?0:4
  function text(str,X,Y,col='white',font='bold 15px Cond'){
    c.fillStyle=col;c.font=font;c.fillText(str,X,Y)
  }
  function dot(X,Y,r,col,stroke=false){
    c.beginPath();c.arc(X,Y,r,0,tau)
    if(stroke){c.lineWidth=2;c.strokeStyle=col;c.stroke()}else{c.fillStyle=col;c.fill()}
  }
  if(isGoalie(state,me)){
    const tip=data.goalieHint?'GOALIE  /  TILT '+data.goalieHint+'  ·  G TO TOGGLE':'GOALIE  /  2× CATCH'
    text(tip,x,h*.74,'#d0ff33','bold 19px Cond')
  }
  if(data.practice){
    c.fillStyle='#091120df'
    c.fillRect(x-150,19,300,51)
    text('TEST FLIGHT',x,35,'#d0ff33','italic 900 23px Race')
    text('ESC  /  FLIGHT CONTROLLER',x,56,'#e2eaff','500 12px Mono')
    const speed=Math.round(Math.hypot(p[3],p[4],p[5])*3.6)
    if(owner!==me&&!armed)text(speed+' KM/H    '+p[2].toFixed(1)+' M    '+Math.round(data.rpm)+' RPM',x,h-44,'white','500 15px Mono')
    if(owner!==me&&!armed)text('R  /  RECOVER',x,h-21,'#d0ff33','500 11px Mono')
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
  const labels=[[x,30,122],[x,58,122]]
  function marker(coords,label,col,ball=false){
    const pilot=!ball
    const [edgeX,edgeY,edge,outside,fullX,fullY]=project(...coords)
    const off=ball?outside:edge
    const X=ball&&!outside?fullX:edgeX
    const Y=off&&Math.abs(X-x)<118?Math.max(78,edgeY):ball&&!outside?fullY:edgeY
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
      const labelY=Y-(off?14:Math.max(13,Math.min(74,h*.26/dist))+6)
      if(labelY<12||labels.some(([a,b,r])=>Math.abs(a-X)<r+18&&Math.abs(b-labelY)<16))return
      labels.push([X,labelY,18])
      text(off?Math.round(dist)+'m':label,X,labelY,col,'bold '+size+'px Cond')
      return
    }
    if(ball&&off){
      let labelY=Y<90?Y+21:Y-16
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
  let crossing=data.drill?.crossing
  if(!state[4]&&!state[respawn+me])for(const aim of data.aims||[]){
    drawAim(c,camera,w,h,aim,me)
    if((aim.i<3)!==(me<3)&&aim.crossing)crossing=aim.crossing
  }
  // Practice keeps the release prediction visible while gold is in flight.
  // Viewed from the goal looking downfield, independent of pilot bank.
  if(crossing&&Math.hypot(p[0]+side*state[17],p[1])<16){
    c.save()
    const R=Math.min(51,h*.074),scale=R/state[19]
    c.translate(R+30,h-R-80)
    dot(0,0,R+7,'#0b1221e6')
    dot(0,0,R,team[myTeam],true)
    const dx=side*p[1]*scale,dy=(state[18]-p[2])*scale
    const k=Math.max(1,Math.hypot(dx,dy)/R)
    const tx=side*crossing[1]*scale,ty=(state[18]-crossing[2])*scale
    dot(tx,ty,scale*1.35,yellow,true)
    dot(tx,ty,3,yellow)
    dot(dx/k,dy/k,5,team[myTeam])
    c.restore()
  }
  if(owner!==me&&!state[4])marker(state.slice(8,11),'BALL',yellow,true)
  for(let i=0;i<weaponCount;i++){
    const b=weaponOffset(i)
    if(state[b+6]!==-1)continue
    const [,,,off,X,Y]=project(state[b],state[b+1],state[b+2])
    if(off)continue
    const d=Math.hypot(state[b]-p[0],state[b+1]-p[1],state[b+2]-p[2])
    const fired=state[b+7]>0
    const r=Math.max(7,Math.min(58,h*.38/d))
    c.strokeStyle=fired?'#ff4167':'#e1a4ff'
    c.lineWidth=fired?2.5:1.8
    for(let j=0;j<4;j++){
      c.beginPath();c.arc(X,Y,r,j*tau/4+.28,j*tau/4+1.29);c.stroke()
    }
  }
  for(let i=0;i<6;i++){
    if(i===me||state[respawn+i])continue
    const b=state.subarray(20+i*14,34+i*14)
    const col=team[+(i>=3)]
    if(state[104+i]){
      const [X,Y,off]=project(...b.slice(0,3))
      if(!off)text('×',X,Y-14,'white','bold 20px Cond')
      continue
    }else if((i<3)===(me<3)){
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
    if(i!==owner||isGoalie(state,i))marker(b.slice(0,3),(isGoalie(state,i)?'GK · ':'')+names[i],col)
  }
  const longShot=owner===me&&p[0]*side<0
  if(longShot&&data.sight?.clear)text('ICING  /  CROSS MIDFIELD TO SCORE',x,y-80,'#86ddff','bold 18px Cond')
  const pathColor=data.sight?.clear?(longShot?'#86ddff':'#86ff73'):yellow
  for(let i=0;i<data.preview.length;i+=3){
    const [X,Y,off]=project(data.preview[i],data.preview[i+1],data.preview[i+2])
    if(!off)dot(X,Y,data.sight?.clear?3.4:2.4,pathColor)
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
      c.lineWidth=2.5;c.strokeStyle=pathColor
      c.strokeRect(-6,-6,12,12);c.restore()
    }
  }
  if(data.showFov)text('FOV '+camera.fov+'°',x,y-50,'#d0ff33','bold 20px Cond')
  else if(data.showTilt)text('TILT '+Math.round(data.tilt*180/Math.PI)+'°',x,y-50,'white','500 14px Mono')
  if(state[116+me]){
    const border=c.createRadialGradient(x,y,h*.32,x,y,Math.hypot(x,y))
    border.addColorStop(0,'transparent')
    border.addColorStop(1,'rgba(255,125,56,'+state[116+me]/108+')')
    c.fillStyle=border;c.fillRect(0,0,w,h)
  }
  // Keep the victim, points and clock warning on separate lines on short screens.
  const ko=latestKnockout(state,me),awardTop=Math.max(108,Math.round(h*.14))
  if(ko>=0&&!state[4]){
    const count=state[knockoutCount+ko]
    const flash=1-(respawnTicks-state[respawn+ko])/95
    if(flash>0){
      c.save();c.translate(x,y);c.rotate(Math.PI/4)
      c.globalAlpha=flash;c.fillStyle='#fff3ce'
      for(let i=0;i<4;i++){
        c.fillRect(17+(1-flash)*20,-1.5,5+12*flash,3)
        c.rotate(Math.PI/2)
      }
      c.restore()
    }
    if(count>1)text('COLLATERAL KILL   ×'+count,x,85,'#f6c6ff','italic 900 27px Race')
    else text('KNOCKOUT   /   '+names[ko],x,85,'#f6c6ff','bold 21px Cond')
  }
  if(state[104+me])text('DISABLED  '+(state[104+me]/250).toFixed(1)+'s',x,y+54,'#ffad8b','bold 22px Cond')
  else if(state.subarray(104,110).some((ticks,j)=>ticks>100&&state[110+j]===me))text('BASH',x,y+54,yellow,'bold 20px Cond')
  if(owner===me||armed){
    const t=p[12],bob=Math.sin(t*24)*Math.exp(-6*t)*(25+18*p[11])
    const r=Math.min(w*.36,h*.52)*(armed ? .68 : 1),base=h+r-h*(armed ? .13 : .15)+bob
    const gradient=c.createRadialGradient(x-.26*r,base-r,3,x,base,r*1.3)
    gradient.addColorStop(0,armed?'#f9ecff':'#fffde5');gradient.addColorStop(.28,armed?'#d590ff':'#ffce33');gradient.addColorStop(1,armed?'#510e96':'#bb4c04')
    dot(x,base,r,gradient)
    c.lineWidth=5;c.strokeStyle=armed?'#ffe8ff':'#fff8b1';c.stroke()
    c.save();c.clip()
    for(const side of [-1,1])dot(x+r*side,base,r*.96,armed?'#f5caff':'#fff5ad',true)
    c.restore()
    const status=p[10]>=1?'FULL POWER':p[10]?'CHARGING':'POSSESSION'
    text(armed?'BLUDGEON'+(p[10]?'  /  '+status:''):status,x,h*(armed ? .92 : .9),armed?'#280743':'#3b2900','bold 18px Cond')
    c.fillStyle='#121728bb';c.fillRect(x-65,y+41,130,7)
    c.fillStyle=armed?'#db95ff':yellow;c.fillRect(x-65,y+41,130*p[10],7)
  }
  shotGraphics(c,state,project,w,h,me)
  if(data.award){
    c.save()
    c.font='italic 900 '+Math.min(30,Math.round(w/28))+'px Race'
    const width=Math.min(w-36,c.measureText(data.award).width+48),top=state[4]?h-99:awardTop
    const ink=data.award.startsWith('ICING')?'#89e2ff':'#d0ff33'
    c.fillStyle='#091325f2';c.fillRect(x-width/2,top,width,46)
    c.fillStyle=ink;c.fillRect(x-width/2,top,5,46)
    c.fillText(data.award,x,top+23,width-20)
    c.restore()
  }
  if(data.drill){
    const d=data.drill
    const width=Math.min(420,w-24),top=14
    c.save()
    c.fillStyle='#091325ec'
    c.fillRect(x-width/2,top,width,61)
    const shooting=d.kind==='shooting'
    if(shooting){
      const urgent=!d.released&&d.remaining<=2
      const color=urgent?'#ff845e':'#d0ff33'
      const left=x-width/2+15,right=x+width/2-15
      c.shadowBlur=0
      c.textAlign='left'
      text('0'+d.level+'   /   '+d.name.toUpperCase(),left,top+18,'#d0ff33','bold 19px Cond')
      const record=d.attempts?d.goals+' / '+d.attempts+' SCORED   ·   '+d.streak+' STREAK':(d.made===d.quota?'ALL LEVELS CLEAR':d.made+' / '+d.quota+' LEVEL GOALS')
      text(record,left,top+42,'#dce6fa','500 '+(w<440?10:12)+'px Mono')
      c.textAlign='right'
      text(d.result?'':d.released?'IN FLIGHT':d.remaining.toFixed(1)+'s',right,top+18,color,'bold 19px Cond')
      for(let i=0;i<d.quota;i++){
        c.fillStyle=i<d.made?'#ffcf52':'#43506b'
        c.fillRect(right-(d.quota-i)*20+2,top+38,16,7)
      }
      c.textAlign='center'
      if(!d.result&&!d.released){
        c.fillStyle=color
        c.fillRect(x-width/2,top+60,width*d.remaining/d.limit,3)
        const threat=d.threat&&state[weaponOffset(0)+6]===5&&state[100]>0
        const chase=d.chase&&Math.hypot(state[76]-p[0],state[77]-p[1],state[78]-p[2])<14
        if(threat||chase)text(threat?'BLUDGEON INBOUND':'DEFENDER CLOSING',x,top+83,threat?'#ffb0ff':'#ffbb86','bold 19px Cond')
      }
    }else{
      text('LV '+d.level+'   /   '+d.name.toUpperCase()+'   /   PLAY '+d.round,x,top+18,'#d0ff33','bold 19px Cond')
      text(d.stops+' STOP'+(d.stops===1?'':'S')+'    '+d.goals+' GOAL'+(d.goals===1?'':'S')+'    '+d.knockouts+' KO    '+d.streak+' STREAK',x,top+42,'#ecf2ff','500 '+(w<460?11:13)+'px Mono')
    }
    if(d.result==='GOAL'&&data.rest<.2){c.restore();return}
    if(d.result){
      const win=shooting?d.result==='GOAL':d.result==='SAVE'||d.result==='INTERCEPTION'
      const color=win?'#d0ff33':d.result==='KNOCKOUT'?'#ed97ff':'#ff805b'
      const y=d.result==='GOAL'?h*.73:h*.38
      c.fillStyle='#091325ed';c.fillRect(x-width/2,y-40,width,84)
      text(d.result,x,y-9,color,'italic 900 '+Math.min(36,w*.07)+'px Race')
      const next=d.promote?(d.next?'UP NEXT   /   '+d.next.toUpperCase():'ALL LEVELS CLEAR   /   KEEP GOING'):'NEXT PLAY    /    T TO RETRY'
      text(next,x,y+22,'white','500 13px Mono')
      c.fillStyle=color;c.fillRect(x-width/2,y+41,width*d.rest/340,3)
    }else if(!shooting){
      if(d.threat&&state[weaponOffset(0)+6]===5)text('BLUDGEON INBOUND',x,95,'#ffb0ff','bold 20px Cond')
      if(owner!==me&&!armed){
        c.fillStyle='#091325db';c.fillRect(x-147,h-49,294,34)
        text('R RECENTER   ·   T RETRY   ·   ESC PAUSE',x,h-32,'#e0e7f7','500 11px Mono')
      }
    }
    c.restore()
    return
  }
  if(data.practice)return
  if(state[respawn+me]){
    c.fillStyle='#100624ad';c.fillRect(x-165,h*.69-24,330,86)
    text('SPAWN VIEW',x,h*.69,'#ff876d','italic 900 25px Race')
    text('BLUDGEON   /   '+names[state[killer+me]],x,h*.69+23,'#f5caff','bold 21px Cond')
    text('RESPAWN  '+(state[respawn+me]/250).toFixed(1)+'s',x,h*.69+45,'white','500 16px Mono')
  }
  const sec=Math.ceil(state[7])
  c.fillStyle='#0b1221df';c.fillRect(x-105,18,210,44)
  for(let k=0;k<2;k++){
    const X=x+(k?79:-79)
    c.fillStyle=team[k];c.fillRect(X-26,18,52,44)
    text(state[k+1],X,40,'#10182a','bold 27px Cond')
  }
  text(state[overtime]?'OT':Math.floor(sec/60)+':'+num(sec%60),x,40,sec>10?'white':sec?'#ff8d62':'#d0ff33','bold 25px Cond')
  const warningY=Math.max(h*.23,data.award?awardTop+72:ko>=0?126:87)
  if(!state[4]&&!state[countdown]&&sec>0&&(sec===60||sec===59||sec===30||sec===29||sec<=10)){
    text(sec>30?'1 MINUTE LEFT':sec>10?'30 SECONDS LEFT':sec,x,warningY,'#ffbd74','italic 900 38px Race')
  }
  if(!sec&&state[5]<0&&!state[4]&&!state[overtime]){
    text('LAST PLAY',x,data.award||ko>=0?warningY:82,'#d0ff33','italic 900 23px Race')
  }
  if(!state[4]&&(state[countdown]||state[kickoffAge]<105)){
    const n=Math.ceil(state[countdown]/250)
    const cy=h*.32
    c.save()
    c.globalAlpha=n?1:1-state[kickoffAge]/105
    if(n){
      dot(x,cy,47,'#091424d9')
      c.beginPath();c.arc(x,cy,47,-tau/4,-tau/4+tau*((state[countdown]-1)%250+1)/250)
      c.lineWidth=4;c.strokeStyle='#d0ff33';c.stroke()
      text(state[overtime]?'SUDDEN DEATH':'KICKOFF',x,cy-64,'white','bold 19px Cond')
    }
    text(n||'GO!',x,cy,n?'white':'#d0ff33','italic 900 68px Race')
    c.restore()
  }
  if(state[4]&&(data.goalAge<0||data.goalAge>.2)){
    const line=Math.max(103,h*.21)
    text(state[6]?'ORANGE SCORES':'BLUE SCORES',x,line,'white','italic 900 '+Math.min(52,w*.115)+'px Race')
    if(state[scorer]>=0)text(names[state[scorer]]+(state[assister]>=0?'   /   ASSIST  '+names[state[assister]]:''),x,line+37,team[state[6]],'bold 23px Cond')
  }
  c.save();c.textAlign='left'
  c.fillStyle='#0b1221d9';c.fillRect(19,18,110,42)
  text(state[statsOffset(me)]+' PTS',32,39,'#d0ff33','bold 22px Cond')
  if(data.me!=null)text(myTeam?'ORANGE':'BLUE',22,66,team[myTeam],'bold 15px Cond')
  c.restore()
  const speed=Math.hypot(...p.slice(3,6))
  text(Math.round(speed*3.6)+' KM/H',68,h-39,'white','500 15px Mono')
  text('ALT '+p[2].toFixed(1)+' M',w-76,h-39,'white','500 15px Mono')
  if(state[kickoffAge]<=750&&owner!==me&&!armed&&!state[respawn+me]&&w>760){
    c.fillStyle='#0b1221c9';c.fillRect(x-223,h-55,446,32)
    const role=state[lane+me]===0?'CENTER   /   RACE FOR GOLD':(state[lane+me]<0?'LEFT':'RIGHT')+' WING   /   CORNER PICKUP'
    text(state[countdown]?role:'BUMP ONLY  /  CATCH IN '+((750-state[kickoffAge])/250).toFixed(1)+'s',x,h-39,'white','500 12px Mono')
  }
}
