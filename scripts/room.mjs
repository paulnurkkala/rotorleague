import {readFile} from 'node:fs/promises'
import {randomInt} from 'node:crypto'
import {WebSocketServer,WebSocket} from 'ws'
import {createFlight} from '../public/flight.js'
import {multiplayerReplayTicks,isGoalie,worldSize,respawn,heldWeapon,countdown} from '../web/match.js'
import {tuning} from '../web/tuning.js'
import {pack} from '../web/snapshot.js'

const neutral=tilt=>({pitch:0,roll:0,yaw:0,throttle:0,tilt,hold:false,radio:false})
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
export function controls(raw){
  if(!raw||!['roll','pitch','yaw','throttle','tilt'].every(k=>Number.isFinite(raw[k])))return null
  const radio=raw.radio===true
  return {roll:clamp(raw.roll,-1,1),pitch:clamp(raw.pitch,-1,1),yaw:clamp(raw.yaw,-1,1),
    throttle:clamp(raw.throttle,radio?0:-1,1),tilt:clamp(raw.tilt,0,Math.PI/3),
    hold:raw.hold===true,radio,assisted:raw.assisted===true}
}
function reset(seat){
  seat.flight.reset(seat.slot>=3)
  seat.tap=false
}
export function room(core,gameSpeed=1){
  const world=new Float32Array(core.memory.buffer,core.arena_reset(0),worldSize)
  const seats=Array(6).fill(null),order=[]
  let phase='lobby',finishAt=0,clock=0,teamSize=3,mapId=0
  const inform=(seat,message)=>seat.ws.send(JSON.stringify(message))
  function roster(){
    const pilots=seats.map(s=>s?.name??null)
    const sources=seats.map(s=>s?.offline?'Disconnected':s?.source??null)
    for(const s of order)inform(s,{type:'room',phase,teamSize,mapId,pilots,sources,me:s.slot,captain:order[0].slot})
  }
  function publish(){
    const packet=pack(core,world,seats)
    for(const s of order){
      if(s.ws.bufferedAmount<packet.byteLength*4||phase==='results')s.ws.send(packet)
    }
  }
  function join(ws,name,flight,tilt,requestedSize,source,requestedMap){
    if(!order.length)mapId=requestedMap===1?1:0
    if(!order.length)teamSize=requestedSize===2?2:3
    if(order.length>=teamSize*2||phase==='results')return null
    const blue=seats.slice(0,3).filter(Boolean).length
    const orange=order.length-blue
    const side=blue<=orange?0:3
    const slot=seats.indexOf(null,side)
    if(!['Keyboard','Gamepad','USB radio'].includes(source))source='Unknown'
    const seat={ws,name,flight,slot,source,offline:false,input:neutral(tilt),last:performance.now(),recoverAt:0}
    seats[slot]=seat
    order.push(seat)
    reset(seat)
    if(phase==='live')core.arena_join(slot)
    roster()
    if(phase==='live')publish()
    return seat
  }
  function leave(s){
    if(seats[s.slot]!==s)return
    seats[s.slot]=null
    order.splice(order.indexOf(s),1)
    core.arena_set_external(s.slot,0)
    if(!order.length)phase='lobby'
    roster()
  }
  function message(s,data,now){
    if(data.type==='connection'&&phase==='lobby'&&typeof data.offline==='boolean'&&s.offline!==data.offline){
      s.offline=data.offline
      roster()
      return
    }
    if(s===order[0]&&data.type==='map'&&phase==='lobby'&&[0,1].includes(data.mapId)){
      mapId=data.mapId
      roster()
      return
    }
    if(s===order[0]&&data.type==='size'&&phase==='lobby'){
      if([2,3].includes(data.teamSize)&&order.length<=data.teamSize*2){
        teamSize=data.teamSize
        // Rebalance by join order if a departed player left a hole.
        if(order.some(q=>q.slot%3>=teamSize)){
          seats.fill(null)
          order.forEach((q,i)=>{
            q.slot=(i%2)*3+Math.floor(i/2)
            seats[q.slot]=q
          })
        }
      }
      roster()
      return
    }
    if(s===order[0]&&data.type==='start'&&phase==='lobby'){
      const mask=order.reduce((bits,q)=>bits|(1<<q.slot),0)
      core.arena_reset_teams(mask,randomInt(0x100000000),teamSize)
      core.arena_set_map(mapId)
      core.arena_set_bot_aim([0,1,2].includes(data.botAim)?data.botAim:1)
      for(const q of order){reset(q);q.input=neutral(q.input.tilt)}
      clock=now*gameSpeed
      phase='live'
      roster()
      publish()
      return
    }
    if(phase!=='live')return
    const i=s.slot
    if(data.type==='input'){
      const input=controls(data.input)
      if(!input)return
      if(input.hold&&!s.input.hold&&(world[3]===i||heldWeapon(world,i)>=0))s.tap=true
      s.input=input
      s.last=now
    }
    if(data.type==='recover'&&now>=s.recoverAt&&!world[4]&&!world[countdown]&&!world[104+i]&&!world[116+i]&&!world[respawn+i]){
      core.arena_recover(i)
      reset(s)
      s.recoverAt=now+1000
    }
  }
  function step(now){
    if(phase==='results'&&now>=finishAt){
      phase='lobby'
      roster()
    }
    if(phase!=='live')return
    // Bound catch-up after host sleep. A goal freezes all clients for
    // the shared instant replay. Nobody can pause somebody else's clock.
    // Scale only simulation time. Input freshness and socket deadlines
    // continue to use the wall clock, even in a faster playtest.
    const simNow=now*gameSpeed
    clock=Math.max(clock,simNow-80*gameSpeed)
    const tick=world[0],before=world[countdown]
    while(simNow-clock>=4){
      clock+=4
      const frozen=world[4]||world[countdown]
      for(const s of order){
        const i=s.slot
        if(frozen||world[respawn+i]||world[104+i]||world[116+i]){s.tap=false;continue}
        if(now-s.last>650){s.input=neutral(s.input.tilt);s.last=now}
        const p=world.subarray(20+i*14,34+i*14)
        s.flight.advance(p,s.input,isGoalie(world,i),world[3]!==i&&heldWeapon(world,i)<0)
        world.set(s.flight.facing,122+3*i)
        core.arena_set_up(i,...s.flight.cameraUp)
        if(s.tap){p[9]=1;s.tap=false}
      }
      for(const s of order)if(world[respawn+s.slot]===1)reset(s)
      core.arena_step()
      if(!frozen&&world[4])world[4]=multiplayerReplayTicks
      if(world[countdown]===750)for(const s of order)reset(s)
      if(world[5]>=0){
        phase='results'
        finishAt=now+9000+(world[4]?multiplayerReplayTicks*4/gameSpeed:0)
        publish()
        roster()
        return
      }
    }
    if(world[0]!==tick||world[4]||world[countdown]!==before)publish()
  }
  return {step,join,leave,message,seats,world,get phase(){return phase},get capacity(){return teamSize*2}}
}

export async function createLobby(gameSpeed=1){
  const {instance:{exports:core}}=await WebAssembly.instantiate(await readFile('public/arena.wasm'))
  const match=room(core,gameSpeed)
  const wss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false})
  const timer=setInterval(()=>match.step(performance.now()),12)
  const reserved=new Set()
  const heartbeat=setInterval(()=>{
    for(const ws of wss.clients){
      if(!ws.alive){ws.terminate();continue}
      ws.alive=false
      ws.ping()
    }
  },5000)
  wss.on('close',()=>{clearInterval(timer);clearInterval(heartbeat)})
  wss.on('connection',ws=>{
    let seat,key,count=0,windowStart=0
    ws.alive=true
    const joinDeadline=setTimeout(()=>{if(!seat)ws.terminate()},15000)
    ws.on('error',()=>ws.terminate())
    ws.on('pong',()=>{ws.alive=true})
    ws.on('close',()=>{
      clearTimeout(joinDeadline)
      if(seat)match.leave(seat)
      if(key)reserved.delete(key)
    })
    const reject=reason=>ws.close(4000,reason)
    ws.on('message',async(bytes,binary)=>{
      const now=performance.now()
      if(now-windowStart>1000){count=0;windowStart=now}
      if(binary||++count>500)return reject('Invalid controller stream.')
      let data
      try{data=JSON.parse(bytes)}catch{return reject('Invalid message.')}
      if(!data||typeof data.type!=='string')return
      if(seat){match.message(seat,data,now);return}
      if(key||data.type!=='join')return
      const name=typeof data.name==='string'?data.name.trim():''
      if(!/^[\p{L}\p{N} ._-]{1,16}$/u.test(name))return reject('Use 1–16 letters, numbers, spaces, dots, dashes or underscores.')
      if(reserved.has(name.toLowerCase()))return reject('That pilot name is taken. Try another.')
      if(reserved.size>=match.capacity)return reject('All '+match.capacity+' seats are in use. Try again when a pilot leaves.')
      if(match.phase==='results')return reject('Match just ended. Try again in a few seconds.')
      const rates=data.rates
      if(!Array.isArray(rates))return reject('Invalid flight rates.')
      let config
      try{config=tuning(rates,data.tuning)}catch(err){return reject(err.message)}
      key=name.toLowerCase()
      reserved.add(key)
      try{
        const flight=await createFlight(rates,config)
        if(ws.readyState!==WebSocket.OPEN)return
        const tilt=Number.isFinite(data.tilt)?clamp(data.tilt,0,Math.PI/3):.33
        seat=match.join(ws,name,flight,tilt,data.teamSize,data.source,data.mapId)
        clearTimeout(joinDeadline)
        if(!seat)reject('Lobby changed. Join again in a moment.')
      }catch(err){console.error(err);reject('Could not initialize aircraft. Try joining again.')}
    })
  })
  return wss
}
