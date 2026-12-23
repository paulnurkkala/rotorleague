import test from 'node:test'
import assert from 'node:assert/strict'
import {blast,horn} from '../web/impact-audio.js'

function peak(samples,rate,from=0,to=2){
  let max=0
  for(const v of samples.subarray(from*rate,to*rate))max=Math.max(max,Math.abs(v))
  return max
}
test('the blast has a low rumble after the hit without high-frequency clatter',()=>{
  for(const rate of [44100,48000]){
    const tail=blast(rate).subarray(.1*rate,.58*rate)
    let energy=0,highs=0
    // Adjacent sample differences emphasize the high end of the tail.
    for(let i=1;i<tail.length;i++){
      energy+=tail[i]**2
      highs+=(tail[i]-tail[i-1])**2
    }
    assert.ok(energy/tail.length>.01)
    assert.ok(highs<energy*.02)
    // The drum's two strongest modes (about 50 and 75 Hz) line up
    // again after 40 ms. A wash of noise alone won't sustain that pulse.
    const lag=Math.round(rate*.04)
    let repeat=0
    for(let i=lag;i<tail.length;i++)repeat+=tail[i]*tail[i-lag]
    assert.ok(repeat>energy*.4,'low drum resonance')
  }
})
test('knockout impact decays and the two horn calls leave headroom at common output rates',()=>{
  for(const rate of [44100,48000]){
    const impact=blast(rate),goal=horn(rate)
    assert.ok(peak(impact,rate)<.8&&peak(goal,rate)<.5)
    assert.ok(peak(impact,rate,0,.1)>.5)
    assert.ok(peak(impact,rate,.8)<.05)
    assert.equal(Math.abs(impact.at(-1)),0)
    assert.ok(peak(goal,rate,.06,.22)>.2)
    assert.ok(peak(goal,rate,.31,.34)<.16)
    assert.ok(peak(goal,rate,.42,.87)>.2)
    assert.ok(peak(goal,rate,1.65)<.01)
  }
})