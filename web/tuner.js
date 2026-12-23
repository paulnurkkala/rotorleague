import {axes,fields,tuning} from './tuning.js'
import {getFov,setFov,defaultFov,pilot,saveTuning,sticks} from './controls.js'

const $=id=>document.getElementById(id)
export function tuner({apply,resume,exit}){
  const grid=$('axesTable'),dialog=$('tuner'),form=$('tuneForm')
  function cell(tag,text){
    const el=document.createElement(tag)
    el.textContent=text
    grid.append(el)
    return el
  }
  cell('span','AXIS')
  for(const [,label] of fields)cell('span',label)
  for(const [i,axis] of axes.entries()){
    cell('strong',axis)
    for(const [key,label,min,max,step] of fields){
      const el=cell('input','')
      Object.assign(el,{type:'number',required:true,min,max,step,id:key+i})
      el.setAttribute('aria-label',axis+' '+label)
    }
  }
  function message(text,error=false){
    $('tuneStatus').textContent=text
    $('tuneStatus').classList.toggle('error',error)
  }
  $('fov').oninput=()=>$('fovValue').value=$('fov').value+'°'
  function fill(config,fov=getFov()){
    $('fov').value=fov
    $('fov').oninput()
    for(const [key] of fields)config[key].forEach((v,i)=>$(key+i).value=v)
    $('mid').value=config.mid
    $('throttleExpo').value=config.throttleExpo
  }
  function resumeFlight(){
    if($('tuneFields').disabled)return
    if(!sticks())return message('Reconnect the controller or choose Main menu to change inputs.',true)
    dialog.close()
    resume()
  }
  dialog.oncancel=e=>{e.preventDefault();resumeFlight()}
  $('cancelTune').onclick=resumeFlight
  $('exitFlight').onclick=()=>{dialog.close();exit()}
  $('resetTune').onclick=()=>{
    fill(tuning(),defaultFov)
    message('Defaults loaded. Choose Save & fly to apply them.')
  }
  form.onsubmit=e=>{
    e.preventDefault()
    if($('tuneFields').disabled)return
    const draft={mid:$('mid').valueAsNumber,throttleExpo:$('throttleExpo').valueAsNumber}
    for(const [key] of fields)draft[key]=axes.map((_,i)=>$(key+i).valueAsNumber)
    try{
      const config=tuning(draft.rates,draft)
      $('tuneFields').disabled=true
      message('Applying settings to Betaflight…')
      apply(config)
    }catch(err){$('tuneFields').disabled=false;message(err.message,true)}
  }
  return {
    open(){
      fill(tuning(pilot.rates,pilot.tuning))
      $('tuneMode').textContent=pilot.radio&&!pilot.assisted?'Acro':'Assisted'
      message(sticks()?'Save & fly restarts your drone and saves these settings for solo and LAN. Resume discards edits.':'Reconnect the controller or choose Main menu to change inputs.')
      dialog.showModal()
    },
    resume:resumeFlight,
    finish(config,error){
      $('tuneFields').disabled=false
      if(error)return message('Could not apply this tune. '+error,true)
      setFov($('fov').valueAsNumber)
      saveTuning(config)
      resumeFlight()
    }
  }
}
