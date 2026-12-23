import { createFlight } from './flight.js'
import {isGoalie,worldSize,respawn,corner,knockoutCount,heldWeapon,countdown} from './match.js'
import {tuning} from './tuning.js'
import {sights} from './snapshot.js'
import {goaliePractice} from './goalie-practice.js'
import {shootingPractice} from './shooting-practice.js'
import {GoalRecorder} from './replay.js'

const {module:arenaModule,instance:{exports:core}}=await WebAssembly.instantiateStreaming(fetch('./arena.wasm'))
const world=new Float32Array(core.memory.buffer,core.arena_reset(1),worldSize)
const player=world.subarray(20,34)
let selectedMap=0,drill=null
let flight, input, running=false, practice=false, last=0, accumulator=0, lastPublish=0
let queuedTap=false
const recorder=new GoalRecorder()
function send(goal=null){
  const targets=sights(world,0,
    i=>new Float32Array(core.memory.buffer,core.arena_shot(i),95),
    i=>new Float32Array(core.memory.buffer,core.arena_aim(i),3).slice())
  postMessage({world,...targets,goal,practice,drill:drill?.status(),quat:flight.body.quat,tilt:input.tilt,
    rpm:Math.max(...flight.body.motorOmega)*30/Math.PI},goal?[goal.buffer]:[])
}
function fly(){
  flight.advance(player,input,isGoalie(world,0),world[3]!==0&&heldWeapon(world,0)<0)
  world.set(flight.facing,122)
  core.arena_set_up(0,...flight.cameraUp)
  if(queuedTap){player[9]=1;queuedTap=false}
}
function update(){
  if(!running)return
  const now=performance.now()
  accumulator+=Math.min(60,now-last)
  last=now
  while(accumulator>=4){
    accumulator-=4
    if(drill){drill.step(fly);continue}
    if(world[countdown]){
      core.arena_step()
      continue
    }
    const dead=world[respawn]
    if(!dead&&!world[104]&&!world[116])fly()
    else queuedTap=false
    core.arena_step()
    if(practice)continue
    if(world[countdown]){
      // Tied final play ended on the floor. Overtime starts fresh.
      flight.reset()
      queuedTap=false
      recorder.reset()
    }
    if(dead===1)flight.reset()
    recorder.record(world,flight.body.quat,input.tilt)
    if(world[4]){
      running=false
      send(recorder.finish())
      return
    }
    if(world[5]>=0){running=false;break}
  }
  if(now-lastPublish>=6||!running){send();lastPublish=now}
}
onmessage=async({data})=>{
  try{
    switch(data.type){
      case 'init':{
        running=false
        drill=null
        practice=false
        const config=tuning(data.rates,data.tuning)
        core.arena_set_thrust(data.thrustScale??1)
        const thrustScale=core.arena_thrust()
        if(flight?.thrustScale!==thrustScale||JSON.stringify(flight.config)!==JSON.stringify(config)){
          flight=await createFlight(data.rates,config,thrustScale)
        }
        selectedMap=data.mapId
        core.arena_reset_teams(1,Math.floor(Math.random()*4294967296),data.teamSize)
        core.arena_set_map(selectedMap)
        flight.reset()
        input=data.input
        queuedTap=false
        recorder.reset()
        recorder.record(world,flight.body.quat,input.tilt)
        send()
        postMessage({ready:true})
        break
      }
      case 'tune':
        if(!practice||running)break
        try{
          const next=await createFlight(data.tuning.rates,data.tuning,core.arena_thrust())
          flight=next
          core.arena_test_flight()
          core.arena_set_map(selectedMap)
          queuedTap=false
          send()
          postMessage({tuned:flight.config})
        }catch(err){postMessage({tuneError:String(err)})}
        break
      case 'repeat':
        if(drill){drill.repeat();send()}
        break
      case 'play':
        if(data.drillLevel&&!drill){
          input=data.input
          const reset=heading=>{flight.reset(false,heading);queuedTap=false}
          drill=data.drillType==='shooting'
            ?shootingPractice(core,world,reset,data.drillLevel,data.progress)
            :goaliePractice(core,world,reset,data.drillLevel)
          send()
        }
        if(data.practice&&!practice){
          practice=true
          core.arena_test_flight()
          core.arena_set_map(selectedMap)
          flight.reset()
          queuedTap=false
          input=data.input
          send()
        }
        if(world[5]>=0)break
        core.arena_set_bot_aim(data.botAim??1)
        input=data.input
        if(!drill&&world[4]){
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
        if(running&&drill?.status().kind==='shooting'){drill.repeat();send();break}
        if(running&&!drill?.status().result&&!world[4]&&!world[countdown]&&!world[respawn]&&!world[104]&&!world[116]){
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
const blocks=new Float32Array(core.memory.buffer,core.arena_obstacles(),6*core.arena_obstacle_count()).slice()
postMessage({arenaModule,blocks,dimensions:[...world.slice(14,20),...world.slice(corner,knockoutCount)]})
