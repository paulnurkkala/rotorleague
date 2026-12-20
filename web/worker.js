import { createFlight } from './flight.js'

const {instance:{exports:core}}=await WebAssembly.instantiateStreaming(fetch('./arena.wasm'))
const world=new Float32Array(core.memory.buffer,core.arena_reset(1),116)
const player=world.subarray(20,34)
let flight, rates, input, running=false, last=0, accumulator=0, lastPublish=0
let queuedTap=false
function send(){
  let preview=[],sight=null
  if(world[3]===0){
    const shot=new Float32Array(core.memory.buffer,core.arena_shot(0),95)
    const end=shot[93]?Math.ceil(shot[93]*10):15
    preview=shot.slice(0,end*3)
    if(shot[93])sight={pos:shot.slice(90,93),clear:!!shot[94]}
  }
  postMessage({world,preview,sight,quat:flight.body.quat,tilt:input.tilt,
    rpm:Math.max(...flight.body.motorOmega)*30/Math.PI})
}
function update(){
  if(!running)return
  const now=performance.now()
  accumulator+=Math.min(60,now-last)
  last=now
  while(accumulator>=4){
    const restart=world[4]
    if(!restart&&!world[104]){
      flight.advance(player,input)
      core.arena_set_up(0,...flight.cameraUp)
      if(queuedTap){player[9]=1;queuedTap=false}
    }else queuedTap=false
    core.arena_step()
    if(restart===1)flight.reset()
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
        core.arena_reset(1)
        flight.reset()
        input=data.input
        queuedTap=false
        send()
        postMessage({ready:true})
        break
      case 'play':
        input=data.input
        last=performance.now()
        accumulator=0
        running=true
        break
      case 'pause':running=false;queuedTap=false;break
      case 'recover':
        if(running&&!world[4]&&!world[104]){
          core.arena_recover(0)
          flight.reset()
        }
        break
      case 'input':
        if(running&&data.input.hold&&!input.hold&&world[3]===0)queuedTap=true
        input=data.input
        break
    }
  }catch(err){running=false;postMessage({error:String(err)})}
}
setInterval(update,2)
postMessage({dimensions:world.slice(14,20)})
