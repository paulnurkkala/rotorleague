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
