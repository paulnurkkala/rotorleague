import * as T from 'three'
import {arena} from './arena.js'
import {racer,rival,orb,blue,orange} from './models.js'
import {configure,sticks,key,clearKeys,refreshMeters,pilot,adjustTilt} from './controls.js'
import {hud} from './hud.js'

const $=s=>document.getElementById(s)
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
const others=Array.from({length:5},(_,i)=>rival(scene,i<2?blue:orange))
const ball=orb(scene)
const worker=new Worker('./worker.js',{type:'module'})
let frame,mode='menu',ready=false,cage
let sound=true,audio,motor,gain,lastInput=''
let wasRecover=false,wasPause=false
let tiltUntil=0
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
    motor=audio.createOscillator()
    motor.type='triangle';gain=audio.createGain();gain.gain.value=0
    motor.connect(gain);gain.connect(audio.destination);motor.start()
  }
  audio.resume()
}
function send(type,props={}){worker.postMessage({type,...props})}
function init(){
  ready=false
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
  }else{
    if(mode==='play'&&frame){
      if(data.world[4]&&!frame.world[4])tone(660,.6)
      else if(data.world[104]&&!frame.world[104])tone(82,.32)
      else if(data.world[3]===0&&frame.world[3]!==0)tone(480)
      else if(data.world[3]!==0&&frame.world[3]===0)tone(260)
    }
    frame=data
    if(frame.world[5]>=0&&mode==='play')pause(true)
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
  $('pause').close();$('home').hidden=true;$('hud').hidden=false
  mode='play'
  wasRecover=!!input.recover
  wasPause=!!input.pause
  clearKeys()
  lastInput=''
  send('play',{input})
  tone(340)
}
function pause(ended=false){
  if(mode!=='play')return
  mode=ended?'end':'pause';send('pause')
  $('result').textContent=ended?(frame.world[5]?'Orange wins':'Blue wins'):'Paused'
  $('tip').textContent=ended?('Blue '+frame.world[1]+'  /  Orange '+frame.world[2]):'Hold and release '+(pilot.radio?'your throw switch':'Space')+' to shoot. The yellow diamond predicts your shot at the ring. Green means it fits. Bank to curve the ball. ↑ and ↓ adjust tilt. Ram an opponent at speed to disable them for a second. R recovers your drone.'
  $('resume').hidden=ended
  $('pause').showModal()
  clearKeys()
}
function home(){
  $('pause').close();$('home').hidden=false;$('hud').hidden=true
  mode='menu';init()
}
$('pause').oncancel=e=>{e.preventDefault();if(mode==='pause')play();else home()}
$('quit').onclick=home
$('resume').onclick=play
$('start').onclick=play
$('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('sound').onclick=()=>{
  sound=!sound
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
  if(mode!=='play')return
  e.preventDefault()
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
  key(e.code,false)
  if(mode==='play')poll()
})
window.addEventListener('blur',()=>pause())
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
function renderFlight(){
  const {quat:[w,x,y,z],world:s}=frame
  camera.position.set(s[21],s[22],-s[20])
  camera.quaternion.set(y,-z,-x,w).multiply(tilt.setFromAxisAngle(right,frame.tilt))
  camera.fov=87
  camera.updateProjectionMatrix()
  cage.material.opacity=.13
  for(let i=0;i<5;i++){
    const k=34+i*14,g=others[i]
    g.visible=true
    g.position.set(s[k+1],s[k+2],-s[k])
    // Raise the silhouette's apparent width at range without touching
    // the match collision hull or altering close-up scale.
    g.scale.setScalar(Math.min(2.15,Math.max(1,g.position.distanceTo(camera.position)*.031)))
    const stun=s[105+i]/250
    g.rotation.set(-Math.atan2(s[k+5],28),Math.atan2(-s[k+4],s[k+3]),stun*Math.PI*2)
  }
  ball.visible=s[3]!==0
  ball.position.set(s[9],s[10],-s[8])
  ball.rotation.set(s[0]*.002,s[0]*.003,0)
  renderer.render(scene,camera)
  frame.radio=pilot.radio
  frame.showTilt=performance.now()<tiltUntil
  hud($('hud'),camera,frame)
}
function renderHome(t){
  if($('options').open)refreshMeters()
  ball.visible=false
  for(const g of others)g.visible=false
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
    gain.gain.setTargetAtTime(mode==='play'&&sound?.019:0,audio.currentTime,.03)
    if(frame)motor.frequency.setTargetAtTime(65+frame.rpm/42,audio.currentTime,.05)
  }
  if(mode==='play')poll()
  renderer.clear()
  if(mode==='pause'&&pilot.radio){
    const input=sticks()
    if(input){
      if(input.pause&&!wasPause)play()
      wasPause=!!input.pause
    }
  }
  if(mode==='menu')renderHome(ms*.001)
  else if(frame)renderFlight()
}
requestAnimationFrame(render)
