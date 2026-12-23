import {goalClip,replayFrame} from './replay.js'
import {multiplayerReplayTicks,names,worldSize} from './match.js'

const $=id=>document.getElementById(id)
const views=['Sideline','Goal cam','FPV']
const clock=s=>s>0?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'OT'
export function replayControls({enter,leave,burst,gameSpeed=1}){
  const clips=[],output=new Float32Array(worldSize+5)
  const current={world:output.subarray(0,worldSize),quat:output.subarray(worldSize,worldSize+4)}
  const seek=$('seek'),instant=$('autoReplay')
  instant.checked=localStorage.getItem('rotor-replays')!=='off'
  instant.onchange=()=>localStorage.setItem('rotor-replays',instant.checked?'on':'off')
  let clip,origin,playing,t,last,view,oldInput,radio,shared,elapsed
  function toggle(active){
    playing=active
    $('replayToggle').textContent=(playing?'Pause':'Play')+(radio?'':' · P')
    last=performance.now()
  }
  function changeView(){
    view=(view+1)%views.length
    $('camera').textContent=views[view]+(radio?' · Recover':' · C')
  }
  function show(selected,source,input){
    clip=selected;origin=source;t=0;view=-1
    current.me=clip.me??0
    shared=clip.me!=null
    elapsed=0
    $('replayToggle').hidden=seek.disabled=shared
    $('replay').querySelector('strong').textContent=shared?'Match replay':'Goal replay'
    oldInput=input
    radio=!!input?.radio
    changeView()
    const section=$('replay')
    section.hidden=false
    section.style.setProperty('--club',clip.team?'#ff935c':'#5ad9ff')
    $('replayName').textContent=names[clip.scorer]||(clip.team?'Orange':'Blue')
    $('replayInfo').textContent=(clip.assist>=0?'ASSIST  '+names[clip.assist]+'    /    ':'')+clip.speed+' KM/H  ·  AT THE RING'
    $('replayScore').textContent=clip.blue+' – '+clip.orange+'   /   '+clock(Math.ceil(clip.remaining))
    $('leaveReplay').textContent=(source==='play'?'Skip':'Back')+(radio?' · Throw':' · Space')
    seek.value=0
    toggle(true)
    enter()
  }
  function close(){
    if(!clip)return
    clip=null
    $('replay').hidden=true
    leave(origin)
  }
  $('replayToggle').onclick=()=>toggle(!playing)
  $('camera').onclick=changeView
  $('leaveReplay').onclick=close
  seek.oninput=()=>{
    toggle(false)
    t=Number(seek.value)*clip.duration/1000
  }
  return {
    network(selected,remaining,input){
      if(selected)show(selected,'play',input)
      if(!shared||!clip)return
      if(!remaining){close();return}
      elapsed=(multiplayerReplayTicks-remaining)/250
    },
    reset(){
      clip=null
      $('replay').hidden=true
      clips.length=0
      $('clips').replaceChildren()
      $('archive').hidden=true
    },
    record(samples,live,input){
      const recorded=goalClip(samples)
      clips.push(recorded)
      const score=recorded.blue+' – '+recorded.orange
      const title=names[recorded.scorer]||(recorded.team?'Orange':'Blue')
      $('clips').add(new Option(score+'  /  '+title+'  /  '+clock(Math.ceil(recorded.remaining)),clips.length-1))
      $('clips').selectedIndex=clips.length-1
      $('archive').hidden=false
      if(live&&instant.checked)show(recorded,'play',input)
    },
    review(source,input){show(clips[$('clips').selectedIndex],source,input)},
    hold(){if(!shared)toggle(false)},
    key(code){
      if(code==='KeyC')changeView()
      if(!shared&&code==='KeyP')toggle(!playing)
      if(['Escape','Space','Enter'].includes(code))close()
    },
    advance(ms,input){
      if(input&&oldInput){
        if(input.hold&&!oldInput.hold){close();return}
        if(input.recover&&!oldInput.recover)changeView()
        if(!shared&&input.pause&&!oldInput.pause)toggle(!playing)
      }
      oldInput=input
      const previous=t
      const dt=Math.max(0,ms-last)
      if(shared)t=Math.max(elapsed,t+dt*.001*gameSpeed)
      else if(playing)t+=Math.min(100,dt)*.001*gameSpeed
      last=ms
      if(previous<clip.finish&&t>=clip.finish)burst(clip.team)
      if(playing&&t>=clip.duration){close();return}
      seek.value=Math.round(t/clip.duration*1000)
      replayFrame(clip,t,output)
      current.tilt=output[worldSize+4]
      return {clip,time:t,view,current}
    }
  }
}
