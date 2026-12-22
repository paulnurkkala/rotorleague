import { createFlight } from './flight.js'
import {worldSize,respawn,corner,knockoutCount,heldWeapon} from './match.js'
import {sights} from './snapshot.js'
import {GoalRecorder} from './replay.js'

const {instance:{exports:core}}=await WebAssembly.instantiateStreaming(fetch('./arena.wasm'))
const world=new Float32Array(core.memory.buffer,core.arena_reset(1),worldSize)
const player=world.subarray(20,34)
let flight, rates, input, running=false, last=0, accumulator=0, lastPublish=0
let queuedTap=false
const recorder=new GoalRecorder()
function send(goal=null){
  const targets=sights(world,0,
    i=>new Float32Array(core.memory.buffer,core.arena_shot(i),95),
    i=>new Float32Array(core.memory.buffer,core.arena_aim(i),3).slice())
  postMessage({world,...targets,goal,quat:flight.body.quat,tilt:input.tilt,
    rpm:Math.max(...flight.body.motorOmega)*30/Math.PI},goal?[goal.buffer]:[])
}
function update(){
  if(!running)return
  const now=performance.now()
  accumulator+=Math.min(60,now-last)
  last=now
  while(accumulator>=4){
    const dead=world[respawn]
    if(!dead&&!world[104]&&!world[116]){
      flight.advance(player,input)
      world.set(flight.facing,122)
      core.arena_set_up(0,...flight.cameraUp)
      if(queuedTap){player[9]=1;queuedTap=false}
    }else queuedTap=false
    core.arena_step()
    if(dead===1)flight.reset()
    recorder.record(world,flight.body.quat,input.tilt)
    if(world[4]){
      running=false
      send(recorder.finish())
      return
    }
    accumulator-=4
    if(world[5]>=0){running=false;break}
  }
  if(now-lastPublish>=6||!running){send();lastPublish=now}
}
onmessage=async({data})=>{
  try{
    switch(data.type){
      case 'init':
        running=false
        if(!flight||String(rates)!==String(data.rates)){
          flight=await createFlight(data.rates)
          rates=data.rates
        }
        core.arena_reset_teams(1,Math.floor(Math.random()*4294967296),data.teamSize)
        flight.reset()
        input=data.input
        queuedTap=false
        recorder.reset()
        recorder.record(world,flight.body.quat,input.tilt)
        send()
        postMessage({ready:true})
        break
      case 'play':
        if(world[5]>=0)break
        core.arena_set_bot_aim(data.botAim??1)
        input=data.input
        if(world[4]){
          // The client has finished showing or skipping the goal. Drain
          // only the frozen restart ticks, never any live match time.
          while(world[4])core.arena_step()
          flight.reset()
          queuedTap=false
          recorder.reset()
          recorder.record(world,flight.body.quat,input.tilt)
          send()
        }
        last=performance.now()
        accumulator=0
        running=true
        break
      case 'pause':running=false;queuedTap=false;break
      case 'recover':
        if(running&&!world[4]&&!world[respawn]&&!world[104]&&!world[116]){
          core.arena_recover(0)
          flight.reset()
        }
        break
      case 'input':
        if(running&&data.input.hold&&!input.hold&&(world[3]===0||heldWeapon(world,0)>=0))queuedTap=true
        input=data.input
        break
    }
  }catch(err){running=false;postMessage({error:String(err)})}
}
setInterval(update,2)
postMessage({dimensions:[...world.slice(14,20),...world.slice(corner,knockoutCount)]})
