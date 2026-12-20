const $=s=>document.getElementById(s)
const initial={radio:false,id:'',axes:[0,1,2,3,'b0'],reversed:[false,true,true,false,false],tilt:19,rates:[540,340,240]}
export const pilot=JSON.parse(localStorage.getItem('rotor-profile')||'null')||initial
const down=new Set()
const devices=()=>[...(navigator.getGamepads?.()||[])].filter(Boolean)
const radio=()=>devices().find(g=>g.id===pilot.id)
const labels=['Roll','Pitch','Throttle','Yaw','Throw']
let draft
const channels=[]
function read(g,binding,rev){
  const v=String(binding).startsWith('b')?(g?.buttons[+binding.slice(1)]?.value??0)*2-1:g?.axes[binding]??0
  return rev?-v:v
}
function source(){
  $('source').textContent=pilot.radio?'USB RADIO':'KEYBOARD'
}
function discover(){
  const list=devices()
  const selected=$('device').value||draft.id
  $('device').replaceChildren(...list.map(g=>new Option(g.id,g.id)))
  if(!list.length)$('device').add(new Option('Connect USB radio and move a stick',''))
  else if(list.some(g=>g.id===selected))$('device').value=selected
  for(const [k,{axis}] of channels.entries()){
    const value=axis.value||String(draft.axes[k])
    const pad=list.find(g=>g.id===$('device').value)
    axis.replaceChildren()
    for(let j=0;j<(pad?.axes.length??8);j++)axis.add(new Option('Axis '+(j+1),String(j)))
    if(k===4)for(let j=0;j<(pad?.buttons.length??8);j++)axis.add(new Option('Button '+(j+1),'b'+j))
    if([...axis.options].some(o=>o.value===value))axis.value=value
    else if(k===4)axis.value='4'
  }
}
function tab(isRadio){
  $('radio').hidden=!isRadio
  $('keyboard').hidden=isRadio
  $('keysTab').classList.toggle('active',!isRadio)
  $('padTab').classList.toggle('active',isRadio)
  $('error').textContent=''
  if(isRadio)discover()
}
export function configure(onSave){
  source()
  for(const name of labels){
    const row=document.createElement('div')
    row.className='map'
    row.innerHTML='<span>'+name+'</span><select aria-label="'+name+' input"></select><meter min="-1" max="1"></meter><label><input type="checkbox">Invert</label>'
    $('mapping').append(row)
    channels.push({axis:row.querySelector('select'),rev:row.querySelector('input'),meter:row.querySelector('meter')})
  }
  $('device').onchange=discover
  for(const evt of ['gamepadconnected','gamepaddisconnected'])window.addEventListener(evt,()=>{if($('options').open)discover()})
  $('keysTab').onclick=()=>tab(false)
  $('padTab').onclick=()=>tab(true)
  $('tilt').oninput=()=>$('angle').value=$('tilt').value+'°'
  $('controls').onclick=()=>{
    draft=structuredClone(pilot)
    $('tilt').value=draft.tilt
    $('tilt').oninput()
    for(const [i,k] of ['roll','pitch','yaw'].entries())$(k).value=draft.rates[i]
    $('device').replaceChildren()
    for(const [k,b] of channels.entries()){
      b.axis.replaceChildren()
      b.rev.checked=draft.reversed[k]
    }
    discover()
    tab(draft.radio)
    $('options').showModal()
  }
  $('save').onclick=()=>{
    draft.radio=!$('radio').hidden
    draft.tilt=+$('tilt').value
    if(draft.radio){
      draft.id=$('device').value
      draft.axes=channels.map(b=>b.axis.value)
      draft.reversed=channels.map(b=>b.rev.checked)
      draft.rates=['roll','pitch','yaw'].map(k=>Math.round(+$(k).value/10)*10)
      if(!draft.id||draft.axes.includes('')||new Set(draft.axes).size!==5){
        $('error').textContent='Choose a connected device and five distinct channels.'
        return
      }
      if(!draft.rates.every(v=>v>=200&&v<=1200)){
        $('error').textContent='Choose maximum rates between 200 and 1200°/s.'
        return
      }
    }
    Object.assign(pilot,draft)
    localStorage.setItem('rotor-profile',JSON.stringify(pilot))
    source()
    $('options').close()
    onSave()
  }
}
export function refreshMeters(){
  const pad=devices().find(g=>g.id===$('device').value)
  for(const b of channels)b.meter.value=read(pad,b.axis.value,b.rev.checked)
}
export function sticks(){
  const tilt=pilot.tilt*Math.PI/180
  if(pilot.radio){
    const g=radio()
    if(!g)return null
    const [roll,pitch,power,yaw,trigger]=pilot.axes.map((a,i)=>read(g,a,pilot.reversed[i]))
    return {roll,pitch,yaw,throttle:(power+1)/2,hold:trigger>.5,radio:true,tilt}
  }
  const axis=(a,b)=>Number(down.has(a))-Number(down.has(b))
  return {roll:axis('KeyD','KeyA'),pitch:axis('KeyW','KeyS'),yaw:axis('KeyE','KeyQ'),
    throttle:axis('ShiftLeft','ControlLeft'),hold:down.has('Space'),radio:false,tilt}
}
export function key(code,pressed){if(pressed)down.add(code);else down.delete(code)}
export function clearKeys(){down.clear()}
