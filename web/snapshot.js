import {worldSize,heldWeapon} from './match.js'

// The first worldSize floats are the unmodified arena ABI. One sight per slot,
// one trajectory for the single gold ball, and six aircraft records.
const aimBase=worldSize,shotBase=aimBase+18,flightBase=shotBase+95
export const packetSize=flightBase+6*6
const flightOffset=i=>flightBase+i*6

export function pack(core,world,seats){
  const packet=new Float32Array(packetSize)
  packet.set(world)
  const memory=core.memory.buffer
  if(world[3]>=0)packet.set(new Float32Array(memory,core.arena_shot(world[3]),95),shotBase)
  for(let i=0;i<6;i++){
    if(world[30+i*14])packet.set(new Float32Array(memory,core.arena_aim(i),3),aimBase+3*i)
    const seat=seats[i]
    if(!seat)continue
    const k=flightOffset(i),body=seat.flight.body
    packet.set(body.quat,k)
    packet[k+4]=seat.input.tilt
    packet[k+5]=Math.max(...body.motorOmega)*30/Math.PI
  }
  return packet
}

export function unpack(buffer,me){
  const packet=new Float32Array(buffer)
  if(packet.length!==packetSize)throw Error('Incompatible match version. Reload the game.')
  const world=packet.subarray(0,worldSize),k=flightOffset(me)
  const quats=Array.from({length:6},(_,i)=>packet.subarray(flightOffset(i),flightOffset(i)+4))
  return {world,me,quats,quat:quats[me],tilt:packet[k+4],rpm:packet[k+5],
    ...sights(world,me,()=>packet.subarray(shotBase,flightBase),i=>packet.subarray(aimBase+i*3,aimBase+i*3+3))}
}

export function sights(world,me,getShot,getAim){
  let preview=[],sight=null
  if(world[3]===me){
    const shot=getShot(me)
    const end=shot[94]?Math.ceil(shot[93]*10):30
    preview=shot.slice(0,end*3)
    if(shot[93])sight={pos:shot.slice(90,93),clear:!!shot[94]}
  }
  const aims=[]
  for(let i=0;i<6;i++){
    const pos=20+14*i
    if(i===me||!world[pos+10])continue
    const gold=world[3]===i
    if(!gold&&heldWeapon(world,i)<0)continue
    const end=getAim(i)
    const start=gold?world.slice(8,11):world.slice(pos,pos+3)
    let path=null,crossing=null
    if(gold){
      const shot=getShot(i)
      if(shot[94]){
        crossing=shot.slice(90,93)
        path=shot.slice(0,(Math.ceil(shot[93]*10)-1)*3)
      }
    }
    aims.push({i,start,end,gold,path,crossing})
  }
  return {preview,sight,aims}
}
