import test from 'node:test'
import assert from 'node:assert/strict'
import {spinDirection,updateRotors} from '../web/rotors.js'

// Rear right, front right, rear left, front left in Betaflight motor order.
const motors=()=>[[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,z])=>({
  position:{x,z},rotation:{y:0},trail:{material:{opacity:0}},
  beacon:{material:{opacity:0}},userData:{spinDirection:spinDirection(x,z)}
}))
function settle(hubs,input){
  for(let i=0;i<60;i++)updateRotors(hubs,input,1/30)
  return hubs.map(h=>h.userData.speed)
}
test('menu motors mix pitch, roll and yaw with matching prop handedness',()=>{
  const hubs=motors()
  assert.deepEqual(hubs.map(h=>h.userData.spinDirection),[-1,1,1,-1])
  const [idle]=settle(hubs,{})
  for(const [axis,signs] of [['pitch',[1,-1,1,-1]],['roll',[-1,-1,1,1]],['yaw',[-1,1,1,-1]]]){
    for(const direction of [1,-1]){
      const speeds=settle(hubs,{[axis]:direction})
      assert.deepEqual(speeds.map(v=>Math.sign(v-idle)),signs.map(s=>s*direction))
      const faster=signs.map(s=>s*direction>0)
      assert.deepEqual(hubs.map(h=>h.trail.visible),faster)
      assert.deepEqual(hubs.map(h=>h.beacon.material.opacity>.01),faster)
      assert.ok(Math.abs(speeds.reduce((n,v)=>n+v*v,0)-4*idle*idle)<.001)
    }
  }
})
test('menu throttle, mixed controls and release keep motors continuous and never reverse',()=>{
  const hubs=motors()
  const low=settle(hubs,{radio:true,throttle:0})
  const mid=settle(hubs,{})
  const high=settle(hubs,{throttle:1})
  for(let i=0;i<4;i++)assert.ok(low[i]<mid[i]&&mid[i]<high[i])
  for(const dt of [1/60,1/30,.1]){
    const previous=hubs.map(h=>h.rotation.y)
    updateRotors(hubs,{radio:true,throttle:1,roll:.6,yaw:-1,pitch:.8},dt)
    hubs.forEach((h,i)=>{
      const delta=(h.rotation.y-previous[i])*h.userData.spinDirection
      assert.ok(delta>0&&delta<Math.PI/3)
    })
  }
  for(const speed of settle(hubs,null))assert.ok(Math.abs(speed-mid[0])<.001)
})
test('menu tip trails follow partial stick input at low throttle and fade on release',()=>{
  const hubs=motors()
  settle(hubs,{radio:true,throttle:0,pitch:.4})
  assert.deepEqual(hubs.map(h=>h.trail.visible),[true,false,true,false])
  const partial=hubs[0].trail.material.opacity
  settle(hubs,{radio:true,throttle:0,pitch:1})
  const full=hubs[0].trail.material.opacity
  assert.ok(partial>0&&partial<full&&full<=1)
  updateRotors(hubs,null,1/30)
  assert.ok(hubs[0].trail.visible&&hubs[0].trail.material.opacity<full)
  settle(hubs,null)
  assert.ok(hubs.every(h=>!h.trail.visible))
  settle(hubs,{throttle:1})
  assert.ok(hubs.every(h=>h.trail.visible))
  settle(hubs,{throttle:1,yaw:1})
  assert.deepEqual(hubs.map(h=>h.trail.visible),[false,true,true,false])
})
