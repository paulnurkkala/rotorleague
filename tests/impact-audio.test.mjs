import test from 'node:test'
import assert from 'node:assert/strict'
import {blast,horn} from '../web/impact-audio.js'

function peak(samples,rate,from=0,to=2){
  let max=0
  for(const v of samples.subarray(from*rate,to*rate))max=Math.max(max,Math.abs(v))
  return max
}
test('knockout impact decays and the two horn calls leave headroom at common output rates',()=>{
  for(const rate of [44100,48000]){
    const impact=blast(rate),goal=horn(rate)
    assert.ok(peak(impact,rate)<.8&&peak(goal,rate)<.5)
    assert.ok(peak(impact,rate,0,.1)>.5)
    assert.ok(peak(impact,rate,.95)<.05)
    assert.ok(peak(goal,rate,.06,.22)>.2)
    assert.ok(peak(goal,rate,.31,.34)<.16)
    assert.ok(peak(goal,rate,.42,.87)>.2)
    assert.ok(peak(goal,rate,1.65)<.01)
  }
})