import {Calibration,channels,isGamepad,xboxBindings,layout,label,manual,samples,mapped} from './calibration.js'

const $=s=>document.getElementById(s)
const initial={goalTilt:15,autoTilt:true,radio:false,id:'',tilt:19,rates:[540,340,240]}
export const pilot={...initial,...JSON.parse(localStorage.getItem('rotor-profile')||'{}')}
// Upgrade the original hand-mapped profiles without losing switch polarity.
if(pilot.axes&&!pilot.bindings){
  pilot.bindings=pilot.axes.map((a,i)=>manual(/^b/.test(a)?a:'a'+a,pilot.reversed[i])).concat(null,null)
}
const down=new Set()
const blocked='Controller access unavailable. Try this link in desktop Chrome or Edge, or use the keyboard.'
function readDevices(){
  try{return [...navigator.getGamepads()].filter(g=>g&&g.connected!==false)}
  catch{return null}
}
const devices=()=>readDevices()||[]
export function lobbyInput(joined){
  const list=readDevices()
  const source=pilot.radio?(pilot.spring?'Gamepad':'USB radio'):'Keyboard'
  const offline=pilot.radio&&!sticks()
  const setup=!joined&&list?.length===1&&!pilot.radio
  let hint,warning=false
  if(!list){
    hint=blocked
    warning=true
  }else if(offline){
    hint='Reconnect your controller or '+(joined?'leave the lobby to change controls.':'choose Keyboard in Controls.')
    warning=true
  }else if(pilot.radio){
    hint=(pilot.assisted?'Assisted':'Acro')+' · '+pilot.id
  }else if(list.length){
    hint='Controller detected. Keyboard is still active. '+(joined?'Leave the lobby to switch.':'Choose a setup and press Save & use controller.')
    warning=true
  }else{
    hint='WASD to steer · Q/E to yaw · Shift/Ctrl for altitude · Space to throw. For a controller, press a button or move a stick.'
  }
  return {source,offline,hint,warning,setup,xbox:setup&&list[0].axes.length>=4&&isGamepad(list[0])}
}
const profileKey=g=>'rotor-calibration:'+layout(g)
const rows=[]
let draft, wizard, selected, page, signature
const current=()=>devices().find(g=>g.index===selected?.index&&layout(g)===selected?.layout)
const spring=()=>$('kind').value==='pad'
const describe=(el,s)=>{if(el.textContent!==s)el.textContent=s}
function inputName(key){
  if(!spring())return label(key)
  const names=key[0]==='a'?['Left X','Left Y','Right X','Right Y']:
    ['A','B','X','Y','LB','RB','LT','RT','Back','Start','LS','RS','D-pad up','D-pad down','D-pad left','D-pad right']
  const name=names[Number(key.slice(1))]
  return name?name+' · '+label(key):label(key)
}
function source(){
  $('source').textContent=pilot.radio?(pilot.spring?'GAMEPAD':'USB RADIO'):'KEYBOARD'
}
export function saveTuning(config){
  pilot.rates=config.rates.slice()
  pilot.tuning=config
  localStorage.setItem('rotor-profile',JSON.stringify(pilot))
  if(pilot.radio&&pilot.layout)localStorage.setItem('rotor-calibration:'+pilot.layout,JSON.stringify(pilot))
}
function show(next){
  page=next
  const keys=next==='keyboard'
  $('keyboard').hidden=!keys
  $('radio').hidden=keys
  $('options').classList.toggle('controller',!keys)
  $('options').classList.toggle('reviewing',next==='review')
  $('keysTab').classList.toggle('active',keys)
  $('padTab').classList.toggle('active',!keys)
  for(const id of ['plug','setup','guide','review'])$(id).hidden=next!==id
  $('setup').hidden=!['setup','review'].includes(next)
  $('device').disabled=next==='guide'
  $('save').hidden=$('tilt').parentElement.hidden=!keys&&next!=='review'
  $('keeperSettings').hidden=$('save').hidden
  $('save').textContent=keys?'Apply controls':'Save & use controller'
  $('error').textContent=''
  $('options').scrollTop=0
}
function advice(){
  const pad=spring()
  $('assist').disabled=!pad
  $('advice').textContent=pad
    ?($('assist').value==='level'?'Assisted flight levels the drone and holds altitude with centered sticks.':'Acro commands rotation rates. Centered throttle gives half power.')+' The Xbox preset uses left stick for throttle and yaw, right for pitch and roll, RT to throw, Y to recover and Start to pause.'
    :'Acro uses direct stick input. Lower the throttle before calibration. The simulator arms automatically at kickoff.'
}
function setType(){
  $('assist').value=spring()?'level':'acro'
  advice()
  show('setup')
}
function selectDevice(){
  const g=devices().find(d=>String(d.index)===$('device').value)
  selected=g?{index:g.index,layout:layout(g)}:null
  wizard=null
  if(!g){show('plug');return}
  const saved=JSON.parse(localStorage.getItem(profileKey(g))||'null')
  const matches=pilot.id===g.id&&(!pilot.layout||pilot.layout===layout(g))
  draft=structuredClone(saved||(matches?pilot:initial))
  const pad=draft.spring??isGamepad(g)
  $('kind').value=pad?'pad':'radio'
  $('assist').value=(draft.assisted??pad)?'level':'acro'
  for(const [i,k] of ['roll','pitch','yaw'].entries())$(k).value=draft.rates[i]
  $('xbox').hidden=g.axes.length<4
  advice()
  if(draft.bindings)review(draft.bindings,'Saved mapping')
  else show('setup')
}
function discover(force=false){
  const list=devices()
  const id=JSON.stringify(list.map(g=>[layout(g),g.index]))
  if(!force&&signature===id)return
  signature=id
  const active=current()
  const previous=selected
  const pick=active||list.find(g=>layout(g)===pilot.layout)||list.find(g=>g.id===pilot.id)||list[0]
  const selector=$('device')
  selector.replaceChildren(...list.map(g=>new Option((g.index+1)+' · '+g.id,String(g.index))))
  if(!pick)selector.add(new Option('Waiting for USB input…',''))
  else selector.value=String(pick.index)
  if(!active||force){
    selectDevice()
    if(previous&&!active&&!force)$('error').textContent='Device disconnected. Unfinished calibration was discarded.'
  }
}
function openController(){
  $('plug').textContent=readDevices()?'Connect a controller or USB radio and press a button or move a stick.':blocked
  selected=null
  discover(true)
}
function calibrate(quick=true){
  wizard=new Calibration(spring(),quick)
  $('progress').max=wizard.order.length+1
  $('learned').textContent=''
  show('guide')
  displayStep()
}
function displayStep(){
  const {slot,index,key,phase}=wizard
  const rest=index===-1, sw=slot>=4
  const channel=channels[slot]
  const pad=spring()
  const active=slot===0||slot===1?'right':'left'
  const direction=phase==='positive'?(wizard.quick&&[0,3].includes(slot)?'left':channel?.positive):phase==='negative'?(channel.negative||'fully down'):'center'
  const gamepadHint='Use the '+active+' stick. '
  const returning=phase==='return'
  const icon=rest?'•':sw?(returning?'○':pad?['RT','Y','Start'][slot-4]:'●'):({right:'→',left:'←',forward:'↑',back:'↓','fully up':'↑','fully down':'↓',center:'•'})[direction]
  const hint=rest
    ?(pad?'Center both sticks. Release the triggers and buttons.':'Set throttle to minimum. Center roll, pitch and yaw. Leave switches in their resting positions.')+' Then capture neutral.'
    :sw
      ?(returning?'Release the button or return the switch to its original position.':
        'Activate and hold '+(pad?['the right trigger','Y','Start'][slot-4]+' or another control':'a switch or button')+'. '+(slot===4?'Hold to charge and release to throw.':'Skip to keep '+channel.fallback+' on the keyboard.'))
      :returning?(slot===2&&!pad?'Return throttle to minimum.':'Return the stick to center.')
      :gamepadHint+'Move '+channel.name.toLowerCase()+' '+direction+' and hold at the limit.'
  describe($('counter'),(wizard.quick?'MODE 2   /   ':'')+'STEP '+(index+2)+' / '+$('progress').max)
  describe($('destination'),channel?.dest||'START')
  $('progress').value=index+2
  const prompt=['Move right stick left','Move right stick up','Move left stick up','Move left stick left','Activate shooting switch']
  describe($('title'),wizard.quick&&!rest?(returning?(sw?'Release shooting switch':slot===2&&!pad?'Lower throttle fully':'Center '+active+' stick'):prompt[slot]):channel?.name||'Neutral position')
  describe($('instruction'),hint)
  describe($('symbol'),icon)
  const dots=$('diagram').querySelectorAll('i')
  for(const [i,dot] of dots.entries()){
    const highlight=!rest&&!sw&&i===Number(active==='right')
    const offset={right:[28,0],left:[-28,0],forward:[0,-28],back:[0,28],'fully up':[0,-28],'fully down':[0,28]}[direction]||[0,0]
    if(slot===2&&!pad&&returning)offset[1]=28
    dot.style.transform=highlight?'translate('+offset[0]+'px,'+offset[1]+'px)':'none'
    dot.parentElement.classList.toggle('highlight',highlight)
  }
  describe($('learned'),wizard.order.filter(i=>wizard.bindings[i]).map(i=>channels[i].name+' · '+label(wizard.bindings[i].key)).join('   /   '))
  $('back').hidden=$('retry').hidden=rest
  $('skip').hidden=!sw||wizard.quick
  $('neutral').hidden=!rest
  $('guide').dataset.phase=phase
  $('guide').dataset.slot=slot??'neutral'
  describe($('detected'),wizard.warning||(key?inputName(key)+' detected':'Waiting for movement'))
}
function review(bindings,title){
  const g=current()
  if(!g)return
  const raw=samples(g)
  draft.bindings=structuredClone(bindings)
  for(const [i,row] of rows.entries()){
    const b=draft.bindings[i]
    const opts=Object.keys(raw).filter(k=>i>=4||k.startsWith('a')).map(k=>new Option(inputName(k),k))
    const none=i<4?'Choose…':channels[i].fallback+' key'
    row.axis.replaceChildren(new Option(none,''),...opts)
    row.axis.value=b?.key??''
    if(!row.axis.value)draft.bindings[i]=null
    row.reverse.checked=!!b&&b.high<b.low
    row.reverse.disabled=!row.axis.value
  }
  $('status').textContent=title
  $('check').textContent='Test every control. Meters rise for right roll, forward pitch, more throttle and right yaw. Check each switch returns to 1000.'
  $('mappingTip').textContent='AUX1 arms automatically. '+(spring()?'Center throttle reads 1500.':'Low throttle reads 1000.')+' Reassigning an input resets its travel.'
  show('review')
}
function addRow(ch,i){
  const el=document.createElement('div')
  el.className='channel'
  el.innerHTML='<small>'+ch.dest+'</small><span>'+ch.name+'</span><select aria-label="'+ch.name+' input"></select><div class="track"><i></i></div><output></output><label><input type="checkbox" aria-label="Invert '+ch.name+'">Flip</label>'
  $('mapping').append(el)
  const axis=el.querySelector('select'),reverse=el.querySelector('input')
  rows.push({axis,reverse,bar:el.querySelector('i'),out:el.querySelector('output')})
  axis.onchange=()=>{
    reverse.checked=false
    reverse.disabled=!axis.value
    draft.bindings[i]=manual(axis.value)
  }
  reverse.onchange=()=>{
    const b=draft.bindings[i]
    if(b)[b.high,b.low]=[b.low,b.high]
  }
}
export function configure(onSave){
  source()
  channels.forEach(addRow)
  $('device').onchange=selectDevice
  $('keysTab').onclick=()=>show('keyboard')
  $('padTab').onclick=openController
  $('kind').onchange=setType
  $('assist').onchange=advice
  $('calibrate').onclick=$('againQuick').onclick=()=>calibrate()
  $('fullRange').onclick=$('again').onclick=()=>calibrate(false)
  $('cancelCal').onclick=selectDevice
  $('neutral').onclick=()=>{
    const g=current()
    if(g){wizard.begin(samples(g));displayStep()}
  }
  $('retry').onclick=()=>{wizard.goto(wizard.index);displayStep()}
  $('skip').onclick=()=>{wizard.skip();finishStep()}
  $('back').onclick=()=>{
    if(wizard.index===0)calibrate(wizard.quick)
    else{wizard.goto(wizard.index-1);displayStep()}
  }
  $('manual').onclick=()=>review([manual('a0'),manual('a1',true),manual('a2',true),manual('a3'),null,null,null],'Manual mapping')
  $('xbox').onclick=()=>{
    if(!spring()){
      $('kind').value='pad'
      setType()
    }
    review(xboxBindings(),'Xbox 360 · Mode 2')
  }
  $('tilt').oninput=()=>$('angle').value=$('tilt').value+'°'
  function open(controller){
    $('autoTilt').checked=pilot.autoTilt
    $('goalTilt').value=pilot.goalTilt
    $('goalTilt').oninput=()=>$('goalAngle').value=$('goalTilt').value+'°'
    $('goalTilt').oninput()
    $('tilt').value=pilot.tilt
    $('tilt').oninput()
    if(controller)openController()
    else show('keyboard')
    $('options').showModal()
  }
  $('controls').onclick=()=>open(pilot.radio||devices().length>0)
  $('source').onclick=()=>open(true)
  $('inputSetup').onclick=()=>open(true)
  $('useXbox').onclick=()=>{open(true);if(current())$('xbox').click()}
  $('useWizard').onclick=()=>{open(true);if(current())calibrate()}
  $('save').onclick=()=>{
    if(page==='keyboard')pilot.radio=false
    else if(page==='review'){
      const g=current()
      const used=draft.bindings.filter(Boolean).map(b=>b.key)
      draft.rates=['roll','pitch','yaw'].map(k=>Math.round(+$(k).value/10)*10)
      if(!g||draft.bindings.slice(0,4).includes(null)||new Set(used).size!==used.length||!mapped(g,draft.bindings,spring())){
        $('error').textContent='Connect a device and assign four sticks. Use each input only once.'
        return
      }
      if(!draft.rates.every(v=>v>=200&&v<=1200)){
        $('error').textContent='Choose maximum rates between 200 and 1200°/s.'
        return
      }
      if(draft.tuning?.center.some((n,i)=>n>draft.rates[i])){
        $('error').textContent='Max rates must reach your center sensitivity. Adjust center in Test Flight.'
        return
      }
      draft.tuning=draft.tuning??null
      Object.assign(draft,{radio:true,id:g.id,layout:layout(g),index:g.index,spring:spring(),assisted:spring()&&$('assist').value==='level'})
      localStorage.setItem(profileKey(g),JSON.stringify(draft))
      Object.assign(pilot,draft)
    }else return
    pilot.autoTilt=$('autoTilt').checked
    pilot.goalTilt=+$('goalTilt').value
    pilot.tilt=+$('tilt').value
    localStorage.setItem('rotor-profile',JSON.stringify(pilot))
    source()
    $('options').close()
    onSave()
  }
}
function finishStep(){
  if(wizard.done)review(wizard.bindings,wizard.quick?'Mode 2 · Verify':'Verify channels')
  else displayStep()
}
export function refreshMeters(){
  if(page==='keyboard')return
  discover()
  const g=current()
  if(!g)return
  if(page==='guide'){
    const raw=samples(g)
    wizard.update(raw,performance.now())
    finishStep()
    if(wizard.index===-1)describe($('detected'),g.axes.length+' axes  /  '+g.buttons.length+' buttons')
  }else if(page==='review'){
    const values=mapped(g,draft.bindings,spring())
    if(!values)return
    for(const [i,r] of rows.entries()){
      const normalized=i>=4?(values[i]>0?1:-1):values[i]
      r.bar.style.width=50*(normalized+1)+'%'
      describe(r.out,draft.bindings[i]?String(Math.round(1500+500*normalized)):'—')
    }
  }
}
export function sticks(){
  const tilt=pilot.tilt*Math.PI/180
  if(pilot.radio){
    const matches=devices().filter(g=>pilot.layout?layout(g)===pilot.layout:g.id===pilot.id)
    const g=matches.find(g=>g.index===pilot.index)||(matches.length===1?matches[0]:null)
    if(!g)return null
    const values=mapped(g,pilot.bindings,pilot.spring)
    if(!values)return null
    const [roll,pitch,power,yaw,trigger,recover,pause]=values
    return {roll,pitch,yaw,throttle:(power+1)/2,hold:trigger>0||down.has('Space'),recover:recover>0,pause:pause>0,radio:true,assisted:pilot.assisted,tilt}
  }
  const axis=(a,b)=>Number(down.has(a))-Number(down.has(b))
  return {roll:axis('KeyD','KeyA'),pitch:axis('KeyW','KeyS'),yaw:axis('KeyE','KeyQ'),
    throttle:axis('ShiftLeft','ControlLeft'),hold:down.has('Space'),radio:false,tilt}
}
export function key(code,pressed){if(pressed)down.add(code);else down.delete(code)}
export const defaultFov=87
export const getFov=()=>Math.max(50,Math.min(130,Number(localStorage.getItem('rotor-fov'))||defaultFov))
export const setFov=value=>localStorage.setItem('rotor-fov',String(Math.max(50,Math.min(130,value))))
export function adjustTilt(delta){
  pilot.tilt=Math.min(60,Math.max(0,pilot.tilt+delta))
  localStorage.setItem('rotor-profile',JSON.stringify(pilot))
}
export function clearKeys(){down.clear()}
