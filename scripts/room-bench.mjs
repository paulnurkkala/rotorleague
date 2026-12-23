// Drive the real room with a synthetic clock. Excludes network, TLS and database costs.
import {readFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {room} from './room.mjs'
import {createFlight} from '../public/flight.js'
import {packetSize} from '../web/snapshot.js'
const wasm=new WebAssembly.Module(readFileSync('public/arena.wasm'))
console.log(cpus()[0]?.model,process.version,packetSize*4,'bytes per snapshot')
for(const count of [1,4,6]){
  const match=room(new WebAssembly.Instance(wasm).exports),seats=[]
  let bytes=0
  const peer={bufferedAmount:0,send(data){if(typeof data!=='string')bytes+=data.byteLength}}
  for(let i=0;i<count;i++)seats.push(match.join(peer,String(i),await createFlight(),.33))
  match.message(seats[0],{type:'start'},0)
  const step=t=>{
    if(t%4===0)for(const seat of seats)match.message(seat,{type:'input',input:{
      roll:0,pitch:.25*Math.sin(t/50),yaw:.3,throttle:0,tilt:.33}},12*t)
    match.step(12*t)
  }
  for(let i=1;i<=500;i++)step(i)
  bytes=0
  const times=[],cpu=process.cpuUsage(),tick=match.world[0]
  for(let i=501;i<=1500;i++){
    const start=performance.now()
    step(i)
    times.push(performance.now()-start)
  }
  const {user,system}=process.cpuUsage(cpu)
  times.sort((a,b)=>a-b)
  console.log({count,ticks:match.world[0]-tick,corePercent:(user+system)/120000,p99ms:times[989],Mbps:bytes*8/12e6,rssMB:process.memoryUsage.rss()/1e6})
}
