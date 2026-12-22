import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Calibration,mapped,xboxBindings,normalized} from '../web/calibration.js'

function drive(spring){
  const c=new Calibration(spring)
  let raw={a0:-.04,a1:.025,a2:.06,a3:spring?.09:.94,a4:1,b0:-1}
  let t=0
  c.begin(raw)
  function move(delta){
    raw={...raw,...delta}
    for(let n=0;n<12;n++)c.update(raw,t+=20)
  }
  return {c,move}
}
test('Radio learns reversed axes, uneven travel, low throttle, analog and digital switches',()=>{
  const {c,move}=drive(false)
  move({a3:-.85});move({a3:.94})
  move({a0:-.77});move({a0:.94});move({a0:-.04})
  move({a2:.88});move({a2:-.66});move({a2:.06})
  move({a1:-.98});move({a1:.77});move({a1:.025})
  move({a4:-1});move({a4:1})
  move({b0:1});move({b0:-1})
  c.skip()
  assert.ok(c.done)
  assert.deepEqual(c.bindings.map(b=>b?.key),['a0','a2','a3','a1','a4','b0',undefined])
  const input=mapped({axes:[-.77,.025,-.66,.94,-1],buttons:[{value:0}]},c.bindings)
  assert.deepEqual(input,[1,-1,-1,0,1,-1,-1])
  assert.equal(normalized(c.bindings[2],2,{a3:-.9}),1)
})
test('Noise, brief twitches, diagonal motion and duplicate assignments do not advance',()=>{
  const {c,move}=drive(true)
  move({a0:.06,a3:.03})
  move({a1:.9,a3:.9})
  assert.equal(c.key,null)
  move({a1:.025,a3:.09})
  c.update({a0:.99},1000)
  move({a0:0})
  assert.equal(c.key,null)
  move({a3:-.8});move({a3:.98});move({a3:.09})
  assert.equal(c.slot,0)
  assert.equal(normalized(c.bindings[2],2,{a3:.1},true),0)
  move({a3:-.8})
  assert.match(c.warning,/Already/)
  assert.equal(c.key,null)
  c.goto(0)
  assert.equal(c.bindings[2],null)
})
test('Xbox standard mapping and stick drift compensation',()=>{
  const g={axes:[-.8,-1,.04,1],buttons:Array.from({length:10},()=>({value:0}))}
  g.buttons[7].value=1
  const values=mapped(g,xboxBindings(),true)
  assert.deepEqual(values.slice(0,3),[0,-1,1])
  assert.ok(values[3]<-.75)
  assert.deepEqual(values.slice(4),[1,-1,-1])
})
for(const spring of [false,true])test('Mode 2 wizard maps left, up, left, up and shoot on '+(spring?'gamepad':'radio'),()=>{
  const c=new Calibration(spring,true)
  const axes=[.02,spring?0:.94,.03,0,1]
  const pad={axes,buttons:[{value:0}]}
  let now=0
  function sample(){
    for(let i=0;i<13;i++)c.update({a0:axes[0],a1:axes[1],a2:axes[2],a3:axes[3],a4:axes[4],b0:2*pad.buttons[0].value-1},now+=20)
  }
  c.begin({a0:axes[0],a1:axes[1],a2:axes[2],a3:axes[3],a4:1,b0:-1})
  for(const [slot,axis,target] of [[3,2,.94],[2,1,-.91],[0,0,-.9],[1,3,.98]]){
    assert.equal(c.slot,slot)
    const rest=axes[axis]
    axes[axis]=target;sample()
    assert.equal(c.phase,'return')
    axes[axis]=rest;sample()
    axes[axis]=target
    assert.equal(mapped(pad,c.bindings,spring)[slot],slot===3||slot===0?-1:1)
    axes[axis]=rest
  }
  assert.equal(c.slot,4)
  c.skip()
  assert.equal(c.done,false)
  if(spring)pad.buttons[0].value=1
  else axes[4]=-1
  sample()
  pad.buttons[0].value=0;axes[4]=1;sample()
  assert.equal(c.done,true)
  assert.equal(c.bindings[4].key,spring?'b0':'a4')
  assert.deepEqual(mapped(pad,c.bindings,spring),[0,0,spring?0:-1,0,-1,-1,-1])
})
