import * as T from 'three'
import {arena} from './arena.js'
import {racer,rival,orb,glow,blue,orange,bludgeon,explosion} from './models.js'
import {weaponCount,weaponOffset,respawn,respawnTicks,heldWeapon,names,pilotStats,statsOffset} from './match.js'
import {shotSound} from './shot-fx.js'
import {configure,sticks,key,clearKeys,refreshMeters,pilot,adjustTilt} from './controls.js'
import {hud} from './hud.js'
import {replayControls} from './replay-controls.js'
import {goalEffects,replayCamera} from './replay-view.js'
import {matchSound} from './match-sound.js'

const $=s=>document.getElementById(s)
const botAim=$('botAim')
const savedAim=localStorage.getItem('rotor-bot-aim')
if(['0','1','2'].includes(savedAim))botAim.value=savedAim
botAim.onchange=()=>localStorage.setItem('rotor-bot-aim',botAim.value)
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.05,750)
const showroom=new T.Scene(),portrait=new T.PerspectiveCamera(38,1,.02,50)
renderer.autoClear=false
const {drone,props}=racer(showroom)
const sun=new T.DirectionalLight(0xffefe1,3.1)
sun.position.set(4,6,6)
const rim=new T.DirectionalLight(0xffad69,5.2)
rim.position.set(4,3,-5)
const fill=new T.DirectionalLight(0x86afff,2)
fill.position.set(-6,1,-1)
showroom.add(new T.HemisphereLight(0xe8edff,0x9b8294,1.65),sun,rim,fill)
const aircraft=Array.from({length:6},(_,i)=>rival(scene,i<3?blue:orange))
const weapons=Array.from({length:weaponCount},()=>bludgeon(scene))
const bursts=aircraft.map(()=>explosion(scene))
const effects=goalEffects(scene)
const ball=orb(scene)
const energy=glow(ball,0xffc83d,6,0,0,0,0)
const worker=new Worker('./worker.js',{type:'module'})
let frame,mode='menu',ready=false,cage
let sound=true,audio,motor,gain,shots,stadium,lastInput=''
let wasRecover=false,wasPause=false
let tiltUntil=0
let award=null,boardUpdate=0
let rematch=false,restartAt=0
const replays=replayControls({
  enter(){
    mode='replay'
    $('pause').close()
    $('hud').hidden=$('board').hidden=true
    shots?.stop()
    clearKeys()
  },
  leave(origin){
    effects.hide()
    $('hud').hidden=false
    mode=origin
    if(origin!=='play'){
      $('pause').showModal()
      wasPause=!!sticks()?.pause
    }else if(frame.world[5]>=0)pause(true)
    else if(!sticks())pause()
    else play()
  },
  burst(team){if(sound)stadium?.goal(team)}
})
function standings(element){
  const rows=names.map((name,i)=>{
    const a=pilotStats(frame.world,i)
    return `<tr class="${i<3?'blue':'orange'}${i===0?' me':''}"><td>${name}</td><td>${a.points}</td>
      <td>${a.goals}</td><td>${a.assists}</td><td>${a.onTarget}/${a.attempts} <small>${a.accuracy}</small></td>
      <td>${a.saves} <small>${a.saveShare}</small></td><td>${a.knockouts}</td></tr>`
  })
  element.innerHTML=`<table class="standings">
    <caption>Shot % shows accuracy. Save % shows how many of the other team's shots on target you stopped.<br>
    Goal +100 · Save +80 · Knockout +40 · Assist +25 · On target +10</caption>
    <thead><tr><th>Pilot</th><th>Pts</th><th>Goals</th><th>Assists</th><th>On target</th><th>Saves</th><th>KOs</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table>`
}
function tone(freq,duration=.18){
  if(!audio||!sound)return
  const osc=audio.createOscillator(),vol=audio.createGain()
  const t=audio.currentTime
  osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(freq*1.45,t+duration)
  vol.gain.setValueAtTime(.09,t);vol.gain.exponentialRampToValueAtTime(.0001,t+duration)
  osc.connect(vol);vol.connect(audio.destination);osc.start();osc.stop(t+duration)
}
function enableAudio(){
  if(!audio){
    audio=new AudioContext()
    shots=shotSound(audio)
    stadium=matchSound(audio)
    motor=audio.createOscillator()
    motor.type='triangle';gain=audio.createGain();gain.gain.value=0
    motor.connect(gain);gain.connect(audio.destination);motor.start()
  }
  audio.resume()
}
function send(type,props={}){worker.postMessage({type,...props})}
function init(){
  ready=false
  award=null
  restartAt=0
  replays.reset()
  $('notice').textContent='Initializing flight controller…'
  $('start').disabled=true
  $('controls').disabled=true
  send('init',{input:sticks()||{tilt:pilot.tilt*Math.PI/180},rates:pilot.rates})
}
function failure(msg){
  $('notice').textContent='Flight controller unavailable. '+msg
  console.error(msg)
}
worker.onerror=e=>failure(e.message)
worker.onmessage=({data})=>{
  if(data.error)return failure(data.error)
  if(data.dimensions){
    cage=arena(scene,data.dimensions)
    init()
  }else if(data.ready){
    ready=true;$('start').disabled=false;$('controls').disabled=false
    $('notice').textContent=''
    if(rematch){rematch=false;play()}
  }else{
    if(mode==='play'&&frame){
      const s=data.world,prev=frame.world,k=statsOffset(0)
      const earned=s[k]-prev[k]
      if(earned>0){
        const event=s[k+1]>prev[k+1]?'GOAL':s[k+4]>prev[k+4]?'SAVE':s[k+6]>prev[k+6]?'ASSIST':
          s[k+5]>prev[k+5]?'KNOCKOUT':'ON TARGET'
        award={text:event+'  +'+earned,until:performance.now()+1450}
      }
      if(sound)shots.update(data.world,frame.world,camera)
      if(sound)stadium.update(s,prev)
      if(data.goal)tone(540,.20)
      else if(frame.world[respawn]&&!data.world[respawn])tone(410,.25)
      else if(heldWeapon(data.world,0)>=0&&heldWeapon(frame.world,0)<0)tone(740,.23)
      else if(data.world[104]&&!frame.world[104])tone(82,.32)
      else if(data.world[3]===0&&frame.world[3]!==0)tone(480)
      else if(data.world[116]&&!frame.world[116])tone(105,.14)
      else if(data.world[3]>0&&frame.world[3]===0)tone(260)
    }
    frame=data
    if(data.goal){
      replays.record(data.goal,mode==='play',sticks())
      if(mode==='play'){
        if(sound)stadium.goal(data.world[6])
        restartAt=performance.now()+1200
      }
    }
    if(frame.world[5]>=0&&(mode==='play'||mode==='pause')){
      // A final snapshot can arrive just after the pilot paused.
      mode='play'
      pause(true)
    }
  }
}
function play(){
  if(!ready)return
  const input=sticks()
  if(!input){
    const msg='Controller disconnected. Reconnect it or select keyboard controls.'
    $(mode==='menu'?'notice':'tip').textContent=msg
    return
  }
  enableAudio()
  restartAt=0
  $('pause').close();$('home').hidden=true;$('hud').hidden=false
  mode='play'
  wasRecover=!!input.recover
  wasPause=!!input.pause
  clearKeys()
  lastInput=''
  send('play',{input,botAim:Number(botAim.value)})
  tone(340)
}
function pause(ended=false){
  if(mode!=='play')return
  mode=ended?'end':'pause';send('pause')
  $('board').hidden=true
  standings($('summary'))
  shots?.stop()
  $('result').textContent=ended?(frame.world[5]?'Orange wins':'Blue wins'):'Paused'
  $('tip').textContent=ended?('Blue '+frame.world[1]+'  /  Orange '+frame.world[2]):'Face gold to catch it. Hold and release '+(pilot.radio?'your throw switch':'Space')+' to fire. Violet shots pierce until they bounce. Dashed lines show charging pilots’ aim. Near your ring, match the blue dot to the incoming gold target. ↑ and ↓ adjust tilt. R recovers your drone.'
  $('resume').textContent=ended?'Rematch':'Resume'
  if(ended&&sound)stadium?.finish(!frame.world[5])
  if(!$('pause').open)$('pause').showModal()
  clearKeys()
}
function home(){
  $('pause').close();$('home').hidden=false;$('hud').hidden=true
  mode='menu';init()
}
$('pause').oncancel=e=>{e.preventDefault();if(mode==='pause')play();else home()}
$('quit').onclick=home
$('resume').onclick=()=>{
  if(mode!=='end'){play();return}
  rematch=true
  home()
}
$('watch').onclick=()=>replays.review(mode,sticks())
$('start').onclick=play
$('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('sound').onclick=()=>{
  sound=!sound
  if(!sound)shots?.stop()
  $('sound').classList.toggle('mute',!sound)
  $('sound').title=sound?'Audio on':'Audio off'
  enableAudio();tone(270)
}
configure(init)
function poll(){
  const input=sticks()
  if(!input){pause();$('tip').textContent='Controller disconnected. Reconnect to resume.';return}
  const pauseEdge=input.pause&&!wasPause
  wasPause=!!input.pause
  if(input.recover&&!wasRecover)send('recover')
  wasRecover=!!input.recover
  if(pauseEdge){pause();return}
  const serial=JSON.stringify(input)
  if(serial!==lastInput){send('input',{input});lastInput=serial}
}
window.addEventListener('keydown',e=>{
  if(mode==='replay'){
    if(['KeyC','KeyP','Space','Enter','Escape'].includes(e.code)){
      e.preventDefault()
      if(!e.repeat)replays.key(e.code)
    }
    return
  }
  if(mode!=='play')return
  e.preventDefault()
  if(e.code==='Tab'){
    $('board').hidden=false
    return
  }
  if(e.code==='ArrowUp'||e.code==='ArrowDown'){
    adjustTilt(e.code==='ArrowUp'?1:-1)
    tiltUntil=performance.now()+1500
    poll()
    return
  }
  if(e.repeat)return
  if(e.code==='Escape'){pause();return}
  if(e.code==='KeyR'){send('recover');return}
  key(e.code,true);poll()
})
window.addEventListener('keyup',e=>{
  if(e.code==='Tab')$('board').hidden=true
  key(e.code,false)
  if(mode==='play')poll()
})
window.addEventListener('blur',()=>mode==='replay'?replays.hold():pause())
function resize(){
  const d=Math.min(devicePixelRatio,1.5)
  renderer.setPixelRatio(d);renderer.setSize(innerWidth,innerHeight,false)
  $('hud').width=innerWidth*d;$('hud').height=innerHeight*d
  portrait.aspect=camera.aspect=innerWidth/innerHeight
  portrait.updateProjectionMatrix()
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize',resize)
const tilt=new T.Quaternion(),right=new T.Vector3(1,0,0)
const noseFlip=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)
function renderFlight(replay=null){
  const data=replay?replay.current:frame
  const {quat:[w,x,y,z],world:s}=data
  const onboard=!replay||replay.view===2
  if(onboard){
    camera.position.set(s[21],s[22],-s[20])
    camera.quaternion.set(y,-z,-x,w).normalize().multiply(tilt.setFromAxisAngle(right,data.tilt))
    camera.fov=87
  }else replayCamera(camera,s,replay.clip,replay.time,replay.view)
  camera.updateProjectionMatrix()
  cage.material.opacity=.13
  for(let i=0;i<6;i++){
    const k=20+i*14,g=aircraft[i]
    g.visible=(!onboard||i!==0)&&!s[respawn+i]
    g.position.set(s[k+1],s[k+2],-s[k])
    bursts[i].update(g.position,(respawnTicks-s[respawn+i])/125)
    if(onboard&&i===0)bursts[i].g.visible=false
    // Raise the silhouette's apparent width at range without touching
    // the match collision hull or altering close-up scale.
    g.scale.setScalar(1.23*Math.min(2.15,Math.max(1,g.position.distanceTo(camera.position)*.031)))
    const stun=s[104+i]/250
    const jolt=s[116+i]/75,axis=122+i*3
    if(i===0)g.quaternion.set(y,-z,-x,w).normalize().multiply(noseFlip)
    else g.rotation.set(-Math.asin(Math.max(-1,Math.min(1,s[axis+2]))),
      Math.atan2(s[axis+1],-s[axis]),stun*Math.PI*2+jolt*Math.sin(jolt*10)*.8,'YXZ')
  }
  for(let i=0;i<weaponCount;i++)weapons[i].update(s,weaponOffset(i),onboard)
  ball.visible=!onboard||s[3]!==0
  ball.position.set(s[9],s[10],-s[8])
  const charge=s[3]<0?0:s[30+14*s[3]]
  const flash=s[141]<0?0:Math.max(0,1-(s[0]-s[140])/90)
  energy.material.opacity=charge*(.48+.3*Math.sin(s[0]*.16))+flash*.8
  energy.scale.setScalar(4+charge*4+flash*7)
  ball.rotation.set(s[0]*.002,s[0]*.003,0)
  if(replay)effects.update(replay.clip,s,replay.time)
  renderer.render(scene,camera)
  if(replay)return
  frame.radio=pilot.radio
  frame.showTilt=performance.now()<tiltUntil
  frame.award=award&&performance.now()<award.until?award.text:null
  if(!$('board').hidden&&performance.now()>boardUpdate){
    standings($('board'))
    boardUpdate=performance.now()+120
  }
  hud($('hud'),camera,frame)
}
function renderHome(t){
  if($('options').open)refreshMeters()
  ball.visible=false
  for(const g of aircraft)g.visible=false
  for(const {g} of weapons)g.visible=false
  for(const {g} of bursts)g.visible=false
  camera.fov=58
  camera.position.set(-21,24,39)
  camera.lookAt(3,14,-22)
  camera.rotation.z=-.075
  camera.updateProjectionMatrix()
  cage.material.opacity=.044
  renderer.render(scene,camera)
  renderer.clearDepth()
  const narrow=portrait.aspect<=1
  const depth=8.8/Math.min(1,portrait.aspect*(narrow?1.64:.72))
  portrait.position.set(0,0,depth)
  const span=depth*Math.tan(19*Math.PI/180)
  drone.position.set((narrow?.07:.39)*span*portrait.aspect,(narrow?.37:-.03)*span+Math.sin(t*1.6)*.045,0)
  drone.rotation.order='ZXY'
  drone.rotation.set(.30+Math.sin(t*.7)*.03,-.59+Math.sin(t*.45)*.078,-.18)
  for(let i=0;i<4;i++)props[i].rotation.y=(i%3?1:-1)*(.18*t+.22*i)
  renderer.render(showroom,portrait)
}
function render(ms){
  requestAnimationFrame(render)
  if(!cage)return
  if(gain){
    gain.gain.setTargetAtTime(mode==='play'&&sound&&!frame?.world[respawn] ? .019 : 0,audio.currentTime,.03)
    if(frame)motor.frequency.setTargetAtTime(65+frame.rpm/42,audio.currentTime,.05)
  }
  if(mode==='play'&&restartAt&&ms>=restartAt)play()
  if(mode==='play')poll()
  renderer.clear()
  if((mode==='pause'||mode==='end')&&pilot.radio){
    const input=sticks()
    if(input){
      if(input.pause&&!wasPause)$('resume').click()
      wasPause=!!input.pause
    }
  }
  if(mode==='replay'){
    const replay=replays.advance(ms,sticks())
    if(replay){renderFlight(replay);return}
  }
  if(mode==='menu')renderHome(ms*.001)
  else if(frame)renderFlight()
}
requestAnimationFrame(render)
