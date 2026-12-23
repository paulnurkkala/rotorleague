import * as T from 'three'
import {updateRotors} from './rotors.js'
import {multiplayer,online,thrustScale} from './lan.js'
import {tuner} from './tuner.js'
import {arena,foundry} from './arena.js'
import {racer,rival,orb,glow,blue,orange,bludgeon} from './models.js'
import {explosion} from './explosion.js'
import {goalHoldTicks,multiplayerGoalTicks,worldSize,knockoutAward,icePilot,iceTick,mapId,spawnOffset,isGoalie,weaponCount,weaponOffset,respawn,respawnTicks,heldWeapon,names,pilotStats,statsOffset} from './match.js'
import {shotSound} from './shot-fx.js'
import {getFov,setFov,configure,sticks,key,clearKeys,refreshMeters,pilot,adjustTilt} from './controls.js'
import {hud} from './hud.js'
import {NetworkReplay} from './replay.js'
import {shootingLevels,quota,unlocked} from './shooting-practice.js'
import {replayControls} from './replay-controls.js'
import {goalEffects} from './replay-view.js'
import {replayCamera} from './replay-camera.js'
import {matchSound} from './match-sound.js'

const $=s=>document.getElementById(s)
const botAim=$('botAim')
const map=$('map')
if(localStorage.getItem('rotor-map')==='1')map.value='1'
map.onchange=()=>{
  localStorage.setItem('rotor-map',map.value)
  if(ready)init()
}
let showFoundry,exhibition
const teamSize=$('teamSize')
if(localStorage.getItem('rotor-team-size')==='2')teamSize.value='2'
teamSize.onchange=()=>{
  localStorage.setItem('rotor-team-size',teamSize.value)
  if(ready)init()
}
const savedAim=localStorage.getItem('rotor-bot-aim')
if(['0','1','2'].includes(savedAim))botAim.value=savedAim
botAim.onchange=()=>localStorage.setItem('rotor-bot-aim',botAim.value)
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.05,750)
const showroom=new T.Scene(),portrait=new T.PerspectiveCamera(38,1,.02,50)
renderer.autoClear=false
const {drone,props,cameraMount}=racer(showroom)
const sun=new T.DirectionalLight(0xffefe1,3.1)
sun.position.set(4,6,6)
const rim=new T.DirectionalLight(0xffad69,5.2)
rim.position.set(4,3,-5)
const fill=new T.DirectionalLight(0x86afff,2)
fill.position.set(-6,1,-1)
showroom.add(new T.HemisphereLight(0xe8edff,0x9b8294,1.65),sun,rim,fill)
const aircraft=Array.from({length:6},(_,i)=>rival(scene,i<3?blue:orange))
const weapons=Array.from({length:weaponCount},()=>bludgeon(scene))
const bursts=aircraft.map((_,i)=>explosion(scene,i))
const effects=goalEffects(scene)
const ball=orb(scene)
const energy=glow(ball,0xffc83d,6,0,0,0,0)
const worker=new Worker('./worker.js',{type:'module'})
let frame,soloFrame,mode='menu',ready=false,cage
let sound=true,audio,motor,gain,shots,stadium,lastInput=''
let wasRecover=false,wasPause=false,lastSent=0
const progressKey='rotor-shooting'
function readProgress(){
  const n=Number(localStorage.getItem(progressKey))
  return Number.isInteger(n)&&n>=0&&n<=quota*shootingLevels.length?n:0
}
let practice=false,drillLevel=0,drillType='',progress=readProgress()
const editor=tuner({apply:tuning=>send('tune',{tuning}),resume:play,exit:home})
const netReplay=new NetworkReplay()
const lan=multiplayer({
  audio:enableAudio,
  receive(data,first){
    if(first){
      netReplay.reset()
      frame=null
      award=null
      replays.reset()
      begin(sticks()||{})
    }
    receive(data,netReplay.push(data))
    if(mode==='replay')replays.sync(data.world[4])
  },
  waiting:restoreMenu,
  quit:restoreMenu
})
function restoreMenu(){
  netReplay.reset()
  replays.reset()
  effects.hide()
  record('end')
  mode='menu'
  $('pause').close()
  $('home').hidden=false
  $('board').hidden=$('hud').hidden=true
  $('resume').disabled=false
  document.querySelector('.replay-options').hidden=false
  shots?.stop()
  clearKeys()
  frame=soloFrame
  pendingReplay=null
  award=null
}
let tiltUntil=0,fovUntil=0
let award=null,boardUpdate=0
let playWhenReady=false,goalAt=0,pendingReplay=null
const replays=replayControls({
  enter(){
    hotkeys.close()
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
  burst(){if(sound)stadium?.cheer()}
})
function standings(element){
  const rows=names.map((name,i)=>{
    if(frame.world[respawn+i]<0)return ''
    const a=pilotStats(frame.world,i)
    return `<tr data-slot="${i}" class="${i<3?'blue':'orange'}${i===(frame.me??0)?' me':''}"><td></td><td>${a.points}</td>
      <td>${a.goals}</td><td>${a.assists}</td><td>${a.onTarget}/${a.attempts} <small>${a.accuracy}</small></td>
      <td>${a.saves} <small>${a.saveShare}</small></td><td>${a.knockouts}</td></tr>`
  })
  element.innerHTML=`<table class="standings">
    <caption>Shot % shows accuracy. Save % shows how many of the other team's shots on target you stopped.<br>
    Goal +100 · Save +80 · KO +40 · Carrier bonus +20 · Assist +25 · On target or icing +10<br>
    Goalie KO bonus +40 when gold is within ${frame.world[14]/4} m of the defended goal.</caption>
    <thead><tr><th>Pilot</th><th>Pts</th><th>Goals</th><th>Assists</th><th>On target</th><th>Saves</th><th>KOs</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table>`
  element.querySelectorAll('tbody tr').forEach(row=>row.cells[0].textContent=names[row.dataset.slot])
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
function send(type,props={}){
  if(lan.playing){
    if(type==='pause')lan.send({type:'input',input:{roll:0,pitch:0,yaw:0,throttle:0,tilt:pilot.tilt*Math.PI/180}})
    else if(type==='input'||type==='recover')lan.send({type,...props})
  }else worker.postMessage({type,...props})
}
function init(){
  ready=false
  award=null
  pendingReplay=null
  effects.hide()
  replays.reset()
  $('notice').textContent='Initializing flight controller…'
  $('training').disabled=$('testFlight').disabled=$('lan').disabled=$('start').disabled=true
  $('controls').disabled=true
  $('homeMap').textContent=map.selectedOptions[0].text.toUpperCase()
  map.disabled=teamSize.disabled=true
  send('init',{thrustScale,input:sticks()||{tilt:pilot.tilt*Math.PI/180},rates:pilot.rates,tuning:pilot.tuning,mapId:Number(map.value),teamSize:Number(teamSize.value)})
}
function failure(msg){
  $('notice').textContent='Flight controller unavailable. '+msg
  console.error(msg)
}
worker.onerror=e=>failure(e.message)
worker.onmessage=({data})=>{
  if(data.tuned||data.tuneError)return editor.finish(data.tuned,data.tuneError)
  if(data.error)return failure(data.error)
  if(data.dimensions){
    exhibition=createExhibition(data.arenaModule)
    cage=arena(scene,data.dimensions)
    showFoundry=foundry(scene,data.blocks)
    init()
  }else if(data.ready){
    $('training').disabled=$('testFlight').disabled=map.disabled=teamSize.disabled=false
    ready=true;$('lan').disabled=$('start').disabled=false;$('controls').disabled=false
    $('notice').textContent=''
    if(playWhenReady){playWhenReady=false;play()}
  }else if(!lan.active){
    soloFrame=data
    receive(data)
  }
}
function receive(data,sharedClip=null){
    if(data.drill){
      const shooting=data.drill.kind==='shooting'
      if(shooting&&data.drill.progress>progress){
        progress=Math.max(readProgress(),data.drill.progress)
        localStorage.setItem(progressKey,String(progress))
      }
      if(mode==='play'&&sound){
        if(data.drill.result){
          if(!frame?.drill?.result){
            shots.stop()
            const win=shooting?data.drill.result==='GOAL':['SAVE','INTERCEPTION'].includes(data.drill.result)
            if(data.drill.result==='GOAL')stadium.goal()
            else if(data.drill.result==='KNOCKOUT')shots.knockouts(data.world,frame.world,camera)
            else tone(win?760:105,.28)
          }
        }else if(frame?.drill&&data.world[0]>=frame.world[0])shots.update(data.world,frame.world,camera,0)
        else tone(350,.15)
      }
      frame=data
      return
    }
    if(mode==='play'&&frame&&data.world[iceTick]>0&&data.world[iceTick]!==frame.world[iceTick]){
      const who=data.world[icePilot]
      award={text:who===(data.me??0)?'ICING  +10  ·  NO GOAL':'ICING  ·  '+names[who]+'  ·  PLAY ON',until:performance.now()+2400}
      if(sound)tone(320,.25)
    }
    if(mode==='play'&&frame&&data.practice&&frame.practice&&sound)shots.update(data.world,frame.world,camera,0)
    if(mode==='play'&&frame&&!data.practice){
      const me=data.me??0
      const s=data.world,prev=frame.world,k=statsOffset(me)
      if((s[4]&&!prev[4])||s[0]<prev[0]||(s[respawn+me]>0&&!prev[respawn+me]))award=null
      const earned=s[k]-prev[k]
      if(earned>0&&s[iceTick]===prev[iceTick]){
        const event=knockoutAward(s,prev,me)||(s[k+1]>prev[k+1]?'GOAL':s[k+4]>prev[k+4]?'SAVE':s[k+6]>prev[k+6]?'ASSIST':
          s[k+5]>prev[k+5]?'KNOCKOUT':'ON TARGET')
        award={text:event+'  +'+earned,until:performance.now()+2200}
      }
      if(sound)shots.update(s,prev,camera,me)
      if(sound)stadium.update(s,prev,me)
      if(prev[respawn+me]&&!s[respawn+me])tone(410,.25)
      else if(heldWeapon(s,me)>=0&&heldWeapon(prev,me)<0)tone(740,.23)
      else if(s[104+me]&&!prev[104+me])tone(82,.32)
      else if(s[3]===me&&prev[3]!==me)tone(480)
      else if(s[116+me]&&!prev[116+me])tone(105,.14)
      else if(s[3]>=0&&s[3]!==me&&prev[3]===me)tone(260)
    }
    const scored=data.goal||sharedClip
    frame=data
    if(scored){
      const clip=data.goal?replays.record(data.goal):sharedClip
      if(mode==='play'){
        // Hold the actual scoring view. A late network packet has already
        // used part of the shared hold, including on a match-winning goal.
        const elapsed=sharedClip?Math.max(0,multiplayerGoalTicks-data.world[4])*4:0
        goalAt=performance.now()-elapsed
        pendingReplay=clip
        mode='goal'
        hotkeys.close()
        $('board').hidden=true
        shots.stop()
        if(sound)stadium.goal()
      }
    }
    if(frame.world[5]>=0&&(mode==='play'||mode==='pause')){
      // A final snapshot can arrive just after the pilot paused.
      mode='play'
      pause(true)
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
  begin(input)
  send('play',{input,practice,drillLevel,drillType,progress,botAim:Number(botAim.value)})
}
let session
function record(kind){
  if(!session)return
  const s=frame?.world,k=statsOffset(frame?.me??0)
  const data={...session,kind,tick:s?.[0]??0,blue:s?.[1]??0,orange:s?.[2]??0,
    stats:s?Array.from(s.slice(k,k+7)):Array(7).fill(0)}
  if(session.mode==='goalie'||session.mode==='shooting'){
    const d=frame?.drill
    data.tick=d?.ticks??0
    const shooting=session.mode==='shooting'
    data.blue=(shooting?d?.goals:d?.stops)??0
    data.orange=(shooting?d?.saves:d?.goals)??0
    data.stats=d?[shooting?d.attempts:d.round,d.level,data.blue,data.orange,d.knockouts,d.streak,d.best]:Array(7).fill(0)
  }
  fetch('/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true}).catch(()=>{})
  if(kind==='end')session=null
}
if(online){
  setInterval(()=>{if(mode==='play'&&!document.hidden)record('sample')},15000)
  window.addEventListener('pagehide',()=>record('end'))
}
function begin(input){
  if(online&&!session){
    session={run:crypto.randomUUID(),mode:lan.playing?'online':drillLevel?drillType:practice?'practice':'solo'}
    record('start')
  }
  enableAudio()
  pendingReplay=null
  hotkeys.close()
  $('pause').close();$('home').hidden=true;$('hud').hidden=false
  mode='play'
  wasRecover=!!input.recover
  wasPause=!!input.pause
  clearKeys()
  lastInput=''
  tone(340)
}
function pause(ended=false){
  if(mode!=='play')return
  hotkeys.close()
  if(ended)record('end')
  mode=ended?'end':'pause';send('pause')
  $('board').hidden=true
  if(practice){
    mode='tuning'
    clearKeys()
    editor.open()
    return
  }
  if(drillLevel){
    const d=frame?.drill
    shots?.stop()
    const shooting=drillType==='shooting'
    $('result').textContent=shooting?'Shooting practice':'Goalie practice'
    const summary=!d?'':shooting?d.goals+' / '+d.attempts+' scored · '+d.saves+' saved':
      d.stops+' stops · '+d.goals+' goals · '+d.knockouts+' knockouts'
    $('summary').textContent=d?'Level '+d.level+' · '+d.name+'   /   '+summary+' · Best streak '+d.best:'Preparing drill…'
    $('tip').textContent=shooting?'Score three goals to advance. Hold and release '+(pilot.radio?'your throw switch':'Space')+' to shoot. T restarts the attempt.':
      'Face gold to catch it. Dodge violet, then get back in front of the shot. Press T to retry this play or R to recenter.'
    $('resume').textContent='Resume'
    $('repeatDrill').hidden=false
    document.querySelector('.replay-options').hidden=true
    $('pause').showModal()
    clearKeys()
    return
  }
  standings($('summary'))
  shots?.stop()
  $('result').textContent=ended?(frame.world[5]?'Orange wins':'Blue wins'):'Paused'
  $('tip').textContent=ended?('Blue '+frame.world[1]+'  /  Orange '+frame.world[2]):'Face gold to catch it. Hold and release '+(pilot.radio?'your throw switch':'Space')+' to fire. Violet shots pierce until they bounce. Dashed lines show charging pilots’ aim. Near your ring, match the blue dot to the incoming gold target. ↑ and ↓ adjust tilt. R recovers your drone.'
  $('resume').textContent=ended?'Rematch':'Resume'
  if(lan.playing){
    document.querySelector('.replay-options').hidden=true
    if(!ended)$('result').textContent='Match live'
    $('tip').textContent=ended?'Returning to the lobby in a few seconds…':'Play continues while this menu is open. Resume to take control or leave to hand your drone to a bot.'
    $('resume').disabled=ended
    if(ended)$('resume').textContent='Returning to lobby'
  }
  if(ended&&sound)stadium?.finish(frame.world[5]===+((frame.me??0)>=3))
  if(!$('pause').open)$('pause').showModal()
  clearKeys()
}
function home(){
  record('end')
  if(lan.active){lan.close();return}
  practice=false
  drillLevel=0
  drillType=''
  $('repeatDrill').hidden=true
  document.querySelector('.replay-options').hidden=false
  $('pause').close();$('home').hidden=false;$('hud').hidden=true
  mode='menu';init()
}
$('pause').oncancel=e=>{e.preventDefault();if(mode==='pause')play();else home()}
$('quit').onclick=home
$('resume').onclick=()=>{
  if(mode!=='end'){play();return}
  playWhenReady=true
  home()
}
$('watch').onclick=()=>replays.review(mode,sticks())
const solo=$('solo'),soloForm=$('soloForm')
const soloArenas=soloForm.elements.namedItem('arena')
$('start').onclick=()=>{
  soloArenas.value=map.value
  solo.showModal()
  solo.querySelector(':checked').focus()
}
$('soloBack').onclick=()=>solo.close()
soloForm.onsubmit=e=>{
  e.preventDefault()
  if(!ready)return
  solo.close()
  if(map.value===soloArenas.value)return play()
  // Wait for the worker to reset on the new map before starting the countdown.
  enableAudio()
  playWhenReady=true
  map.value=soloArenas.value
  map.onchange()
}
const training=$('trainingMenu'),setup=$('drillSetup')
let practiceChoice='goalie'
$('training').onclick=()=>{
  progress=readProgress()
  const level=unlocked(progress)
  $('shootingRecord').textContent=progress===quota*shootingLevels.length?'All levels cleared':
    progress?'Level 0'+level+' · '+(progress%quota)+'/'+quota+' goals':'Start 1v1'
  training.showModal()
}
$('trainingBack').onclick=()=>training.close()
function choosePractice(shoot){
  practiceChoice=shoot?'shooting':'goalie'
  $('drillTitleRole').textContent=shoot?'Shooting':'Goalie'
  for(const name of ['Info','Rules','Levels']){
    $('shoot'+name).hidden=!shoot
    $('keeper'+name).hidden=shoot
  }
  $('keeperLevels').disabled=shoot
  $('shootLevels').disabled=!shoot
  if(shoot){
    $('shotKey').textContent=pilot.radio?'your throw switch':'Space'
    const choices=$('shootLevels')
    choices.replaceChildren(choices.querySelector('legend'))
    shootingLevels.forEach(({name,detail,seconds},i)=>{
      const level=i+1,row=document.createElement('label')
      const input=document.createElement('input'),title=document.createElement('b'),desc=document.createElement('span')
      input.type='radio'
      input.name='shotLevel'
      input.value=level
      input.disabled=level>unlocked(progress)
      input.checked=level===unlocked(progress)
      title.textContent='0'+level+'  '+name
      desc.textContent=detail+(input.disabled?'':' · '+seconds+'s')
      if(input.checked)desc.textContent+=' · '+Math.min(quota,progress-i*quota)+'/'+quota
      row.append(input,title,desc)
      choices.append(row)
    })
  }
  training.close()
  setup.showModal()
  setup.querySelector('input:checked:enabled').focus()
}
$('shootingPractice').onclick=()=>choosePractice(true)
$('goaliePractice').onclick=()=>choosePractice(false)
$('drillBack').onclick=()=>{
  setup.close()
  $('training').click()
  $(practiceChoice+'Practice').focus()
}
setup.oncancel=e=>{e.preventDefault();$('drillBack').click()}
$('drillForm').onsubmit=e=>{
  e.preventDefault()
  setup.close()
  drillType=practiceChoice
  drillLevel=Number(new FormData(e.currentTarget).get(drillType==='shooting'?'shotLevel':'level'))
  play()
  if(mode!=='play'){drillLevel=0;drillType=''}
}
$('repeatDrill').onclick=()=>{send('repeat');play()}
$('testFlight').onclick=()=>{
  practice=true
  play()
  if(mode!=='play')practice=false
}
$('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('sound').onclick=()=>{
  sound=!sound
  if(!sound)shots?.stop()
  $('sound').classList.toggle('mute',!sound)
  $('sound').title=sound?'Audio on':'Audio off'
  enableAudio();tone(270)
}
configure(init)
$('changes').onclick=()=>{$('history').showModal();$('history').scrollTop=0}
let reportContext
for(const button of document.querySelectorAll('.report'))button.onclick=()=>{
  const modeName=mode==='menu'?'Menu':drillType==='shooting'?'Shooting':drillLevel?'Goalie':practice?'Practice':lan.playing?(online?'Online':'LAN'):'Solo'
  reportContext={mode:modeName,tick:modeName==='Menu'?0:frame?.world[0]??0}
  $('sent').textContent=''
  $('feedback').showModal()
}
$('reportForm').onsubmit=async e=>{
  e.preventDefault()
  const comment=$('comment').value.trim()
  if(!comment)return $('sent').textContent='Enter a comment first.'
  $('submitReport').disabled=true
  try{
    const response=await fetch('/feedback',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...reportContext,comment,name:$('author').value,category:$('category').value})})
    if(!response.ok)throw Error()
    $('comment').value=''
    $('sent').textContent='Feedback saved by the host. Thank you!'
  }catch{$('sent').textContent='Could not send. Wait a few seconds and retry.'}
  finally{$('submitReport').disabled=false}
}
let goalieNotice=0
const keeping=()=>frame&&isGoalie(frame.world,frame.me??0)
function poll(){
  const input=sticks()
  if(!input){pause();$('tip').textContent='Controller disconnected. Reconnect to resume.';return}
  if(keeping()){
    if(!localStorage.getItem('goalie-seen')){
      goalieNotice=performance.now()+8000
      localStorage.setItem('goalie-seen','yes')
    }
    if(pilot.autoTilt)input.tilt=pilot.goalTilt*Math.PI/180
  }
  const pauseEdge=input.pause&&!wasPause
  wasPause=!!input.pause
  if(input.recover&&!wasRecover)send('recover')
  wasRecover=!!input.recover
  if(pauseEdge){pause();return}
  const serial=JSON.stringify(input)
  const now=performance.now()
  if(serial!==lastInput||(lan.playing&&now-lastSent>=160)){
    send('input',{input});lastInput=serial;lastSent=now
  }
}
const hotkeys=$('hotkeys')
$('showKeys').onclick=()=>hotkeys.showModal()
window.addEventListener('keydown',e=>{
  if($('feedback').open)return
  if(e.key==='?'&&!e.target.matches('input,textarea,[contenteditable]')){
    e.preventDefault()
    if(!e.repeat){
      if(hotkeys.open)hotkeys.close()
      else if(mode==='play'||mode==='replay')hotkeys.show()
      else hotkeys.showModal()
    }
    return
  }
  if(hotkeys.open&&e.code==='Escape'){
    e.preventDefault()
    hotkeys.close()
    return
  }
  if(mode==='replay'){
    if(['KeyC','KeyP','Space','Enter','Escape'].includes(e.code)){
      e.preventDefault()
      if(!e.repeat)replays.key(e.code)
    }
    return
  }
  if(mode==='menu'&&!document.querySelector('dialog[open]')&&!e.target.matches('input,textarea,select,[contenteditable]')){
    if(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ShiftLeft','ControlLeft'].includes(e.code))key(e.code,true)
    return
  }
  if(mode!=='play')return
  e.preventDefault()
  if(e.code==='Tab'){
    if(practice||drillLevel)return
    $('board').hidden=false
    return
  }
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
    setFov(getFov()+(e.code==='ArrowRight'?1:-1))
    fovUntil=performance.now()+1500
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
  if(e.code==='KeyG'&&keeping()){
    pilot.autoTilt=!pilot.autoTilt
    localStorage.setItem('rotor-profile',JSON.stringify(pilot))
    goalieNotice=performance.now()+3000
    poll()
    return
  }
  if(e.code==='KeyT'&&drillLevel){send('repeat');return}
  if(e.code==='KeyR'){send('recover');return}
  key(e.code,true);poll()
})
window.addEventListener('keyup',e=>{
  if(e.code==='Tab')$('board').hidden=true
  key(e.code,false)
  if(mode==='play')poll()
})
window.addEventListener('blur',()=>{
  clearKeys()
  if(lan.playing){clearKeys();if(mode==='play')send('pause');lastInput='';return}
  if(mode==='replay')replays.hold()
  else pause()
})
const quality=$('quality')
const preference=localStorage.getItem('rotor-graphics')
if(['auto','high','fast'].includes(preference))quality.value=preference
let scale=1,sampleAt=0,samples=0,fastWindows=0,lastHome=-Infinity
quality.onchange=()=>{
  localStorage.setItem('rotor-graphics',quality.value)
  scale=1
  sampleAt=fastWindows=0
  resize()
}
function resize(){
  const high=Math.min(devicePixelRatio,1.5)
  const budget=Math.sqrt(2304000/(innerWidth*innerHeight))
  const d=quality.value==='high'?high:Math.min(high,budget)*(quality.value==='fast'?.72:scale)
  renderer.setDrawingBufferSize(innerWidth,innerHeight,d)
  // Keep text and the optical reticle sharp even when the 3D pass scales down.
  const ui=Math.min(high,1.25)
  $('hud').width=innerWidth*ui;$('hud').height=innerHeight*ui
  portrait.aspect=camera.aspect=innerWidth/innerHeight
  portrait.updateProjectionMatrix()
  camera.updateProjectionMatrix()
}
function adapt(ms){
  if(quality.value!=='auto'||mode!=='play'||document.hidden){sampleAt=0;return}
  if(!sampleAt){sampleAt=ms;samples=0;return}
  samples++
  if(ms-sampleAt<1500)return
  const fps=samples*1000/(ms-sampleAt)
  fastWindows=fps>57?fastWindows+1:0
  const next=fps<48?Math.max(.6,scale-.12):fastWindows>=3?Math.min(1,scale+.08):scale
  if(next!==scale){scale=next;fastWindows=0;resize()}
  sampleAt=ms
  samples=0
}
resize()
window.addEventListener('resize',resize)
const tilt=new T.Quaternion(),right=new T.Vector3(1,0,0)
const noseFlip=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)
function renderFlight(replay=null){
  const data=replay?replay.current:frame
  const {quat:[w,x,y,z],world:s}=data
  const me=data.me??0,local=20+14*me
  const onboard=!replay||replay.view===2
  let sight
  if(onboard){
    camera.position.set(s[local+1],s[local+2],-s[local])
    camera.quaternion.set(y,-z,-x,w).normalize().multiply(tilt.setFromAxisAngle(right,data.tilt))
    if(s[respawn+me]>0){
      const k=spawnOffset(me)
      camera.position.set(s[k+1],s[k+2],-s[k])
      camera.rotation.set(data.tilt,me<3?0:Math.PI,0,'YXZ')
    }
    camera.fov=getFov()
  }else sight=replayCamera(camera,s,replay.clip,replay.time,replay.view)
  camera.updateProjectionMatrix()
  const rest=data.drill?.result?(340-data.drill.rest)/250:0
  const age=replay?replay.time-replay.clip.finish:mode==='goal'?Math.max(0,(performance.now()-goalAt)/1000):
    data.drill?.result==='GOAL'?rest:-1
  drawWorld(data,me,onboard,sight,Math.max(rest,age,0))
  effects.net.update(s,age,ball)
  if(replay)effects.update(replay.clip,s,replay.time)
  renderer.render(scene,camera)
  if(replay)return
  frame.goalAge=age
  frame.rest=rest
  drawHud()
}
function drawWorld(data,me,onboard,sight,frozen=0){
  const {world:s,quat:[w,x,y,z]}=data
  showFoundry(s[mapId]===1,sight)
  cage.material.opacity=me<0?.044:.13
  for(let i=0;i<6;i++){
    const k=20+i*14,g=aircraft[i]
    g.visible=!practice&&(!onboard||i!==me)&&!s[respawn+i]
    g.position.set(s[k+1],s[k+2],-s[k])
    const age=(respawnTicks-s[respawn+i])/250+frozen
    const atSpawn=onboard&&i===me&&s[respawn+i]>0&&g.position.distanceTo(camera.position)<5
    bursts[i].update(g.position,atSpawn?-1:age,camera)
    // Raise the silhouette's apparent width at range without touching
    // the match collision hull or altering close-up scale.
    g.setGoalie(isGoalie(s,i))
    g.scale.setScalar(1.23*Math.min(2.15,Math.max(1,g.position.distanceTo(camera.position)*.031)))
    const stun=s[104+i]/250
    const jolt=s[116+i]/75,axis=122+i*3
    const q=data.quats?.[i]
    if(i===me)g.quaternion.set(y,-z,-x,w).normalize().multiply(noseFlip)
    else if(q&&q.some(Boolean))g.quaternion.set(q[2],-q[3],-q[1],q[0]).normalize().multiply(noseFlip)
    else g.rotation.set(-Math.asin(Math.max(-1,Math.min(1,s[axis+2]))),
      Math.atan2(s[axis+1],-s[axis]),stun*Math.PI*2+jolt*Math.sin(jolt*10)*.8,'YXZ')
    if(data.drill&&i>=3){
      // Lean the visible frame through the turn independently of the shot sight.
      const yaw=g.rotation.y
      g.rotation.z=-.04*(s[k+4]*Math.cos(yaw)+s[k+3]*Math.sin(yaw))
      g.rotation.x+=.025*(s[k+4]*Math.sin(yaw)-s[k+3]*Math.cos(yaw))
    }
  }
  for(let i=0;i<weaponCount;i++){
    if(s[weaponOffset(i)+6]===-2)weapons[i].g.visible=false
    else weapons[i].update(s,weaponOffset(i),onboard,me)
  }
  ball.visible=(!onboard||s[3]!==me)
  ball.position.set(s[9],s[10],-s[8])
  const charge=s[3]<0?0:s[30+14*s[3]]
  const flash=s[141]<0?0:Math.max(0,1-(s[0]-s[140])/90)
  energy.material.opacity=charge*(.48+.3*Math.sin(s[0]*.16))+flash*.8
  energy.scale.setScalar(4+charge*4+flash*7)
  ball.rotation.set(s[0]*.002,s[0]*.003,0)
}
function drawHud(){
  frame.fast=quality.value==='fast'||(quality.value==='auto'&&scale<.85)
  frame.radio=pilot.radio
  frame.goalieHint=performance.now()<goalieNotice?(pilot.autoTilt?pilot.goalTilt+'°':'OFF'):null
  frame.showTilt=performance.now()<tiltUntil
  frame.showFov=performance.now()<fovUntil
  frame.award=award&&performance.now()<award.until?award.text:null
  if(!$('board').hidden&&performance.now()>boardUpdate){
    standings($('board'))
    boardUpdate=performance.now()+120
  }
  hud($('hud'),camera,frame)
}
// A separate instance keeps exhibition goals out of live games and player stats.
function createExhibition(module){
  const sim=new WebAssembly.Instance(module).exports
  sim.arena_set_thrust(thrustScale)
  const world=new Float32Array(sim.memory.buffer,sim.arena_reset(0),worldSize)
  const data={world,quat:[1,0,0,0]}
  let selection='',debt=0,finished=0
  return dt=>{
    const id=map.value+'/'+teamSize.value
    if(selection!==id||finished>4){
      selection=id
      sim.arena_reset_teams(0,Math.floor(Math.random()*4294967296),Number(teamSize.value))
      sim.arena_set_map(Number(map.value))
      // Start with the opening race already underway.
      for(let i=0;i<1060;i++)sim.arena_step()
      finished=debt=0
    }
    if(world[5]>=0)finished+=dt
    debt+=dt*250
    while(debt>=1){sim.arena_step();debt--}
    const secs=Math.ceil(world[7])
    const clock=world[5]>=0?'FT':world[4]?'GOAL':secs?Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'):'OT'
    if($('demoClock').textContent!==clock)$('demoClock').textContent=clock
    for(const [i,key] of ['demoBlue','demoOrange'].entries()){
      if($(key).textContent!==String(world[i+1]))$(key).textContent=world[i+1]
    }
    return data
  }
}
const homeFocus=new T.Vector3(3,14,-22),homeTarget=new T.Vector3()
const pose={roll:0,pitch:0,yaw:0,lift:0,last:0}
// Capture both arenas once from the same angle, using the existing WebGL context.
let previewsReady=false
function previewArenas(){
  const view=renderer.domElement
  const width=Math.min(640,view.width,Math.floor(view.height*16/9)),height=Math.floor(width*9/16)
  const preview=new T.PerspectiveCamera(56,16/9,.05,750)
  preview.position.set(-23,27,47)
  preview.lookAt(2,11,-16)
  const viewport=renderer.getViewport(new T.Vector4())
  const ratio=renderer.getPixelRatio()
  renderer.setViewport(0,0,width/ratio,height/ratio)
  for(const choice of soloArenas){
    showFoundry(choice.value==='1')
    renderer.clear()
    renderer.render(scene,preview)
    const image=choice.nextElementSibling
    image.getContext('2d').drawImage(view,0,view.height-height,width,height,0,0,image.width,image.height)
  }
  renderer.setViewport(viewport)
  renderer.clear()
  previewsReady=true
}
function renderHome(t){
  const dt=Math.min(.1,t-pose.last)
  pose.last=t
  const data=exhibition(dt),s=data.world
  camera.fov=58
  camera.position.set(-21,24,39)
  homeTarget.set(3+s[9]*.19,14+(s[10]-16)*.17,-22-s[8]*.12)
  homeFocus.lerp(homeTarget,1-Math.exp(-dt*1.6))
  camera.lookAt(homeFocus)
  camera.rotation.z=-.075
  camera.updateProjectionMatrix()
  if(solo.open&&!previewsReady)previewArenas()
  drawWorld(data,-1,false)
  renderer.render(scene,camera)
  renderer.clearDepth()
  const narrow=portrait.aspect<=1
  const depth=8.8/Math.min(1,portrait.aspect*(narrow?1.64:.72))
  portrait.position.set(0,0,depth)
  const span=depth*Math.tan(19*Math.PI/180)
  const input=document.querySelector('dialog[open]')?null:sticks()
  const lift=input?.radio?(pilot.spring?2*input.throttle-1:input.throttle):input?.throttle??0
  const ease=1-Math.exp(-dt*8)
  for(const axis of ['roll','pitch','yaw','lift']){
    const value=axis==='lift'?lift:input?.[axis]??0
    pose[axis]+=(value-pose[axis])*ease
  }
  cameraMount.rotation.x=-pilot.tilt*Math.PI/180
  updateRotors(props,input,dt)
  drone.position.set((narrow?.07:.39)*span*portrait.aspect-.18*pose.roll,
    (narrow?.37:-.03)*span+Math.sin(t*1.6)*.045+pose.lift*span*.17,.24*pose.pitch)
  drone.rotation.set(.30+Math.sin(t*.7)*.03+pose.pitch*.54,
    -.59+Math.sin(t*.45)*.078-pose.yaw*1.1,-.18+pose.roll*.66,'YXZ')
  renderer.render(showroom,portrait)
}
function render(ms){
  requestAnimationFrame(render)
  if(!cage)return
  adapt(ms)
  if(mode==='menu'){
    if($('options').open)refreshMeters()
    if(ms-lastHome<32)return
    lastHome=ms
  }
  if(gain){
    gain.gain.setTargetAtTime(mode==='play'&&sound&&!frame?.world[respawn+(frame?.me??0)] ? .019 : 0,audio.currentTime,.03)
    if(frame)motor.frequency.setTargetAtTime(65+frame.rpm/42,audio.currentTime,.05)
  }
  if(mode==='goal'&&(ms-goalAt>=goalHoldTicks*4||(lan.playing&&!frame.world[4]))){
    const clip=pendingReplay
    pendingReplay=null
    effects.hide()
    if(clip&&(!lan.playing||frame.world[4])){
      replays.start(clip,sticks())
      if(lan.playing)replays.sync(frame.world[4])
    }else{
      mode='play'
      if(frame.world[5]>=0)pause(true)
      else if(!sticks())pause()
      else play()
    }
  }
  if(mode==='play')poll()
  renderer.clear()
  if(!$('feedback').open&&(mode==='pause'||mode==='end'||mode==='tuning')&&pilot.radio){
    const input=sticks()
    if(input){
      if(input.pause&&!wasPause){
        if(mode==='tuning')editor.resume()
        else $('resume').click()
      }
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
