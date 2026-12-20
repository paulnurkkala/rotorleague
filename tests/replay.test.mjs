import test from 'node:test'
import assert from 'node:assert/strict'
import {GoalRecorder,goalClip,replayFrame} from '../web/replay.js'
import {worldSize,scorer,assister} from '../web/match.js'

test('a goal keeps the last 3.2 seconds and the exact final tick across ring wrap',()=>{
  const recorder=new GoalRecorder(),s=new Float32Array(worldSize)
  s[3]=-1
  for(let i=0;i<=891;i++){
    s[0]=i
    s[8]=i*.025
    if(i===891){
      s[1]=1;s[4]=500;s[scorer]=1;s[assister]=2
    }
    recorder.record(s,[1,0,0,0],.3)
  }
  const clip=goalClip(recorder.finish())
  assert.equal(clip.samples[0],92)
  assert.equal(clip.scorer,1)
  assert.equal(clip.assist,2)
  assert.equal(clip.tick,891)
  assert.equal(replayFrame(clip,0)[0],92)
  assert.equal(replayFrame(clip,clip.finish-.001)[1],0)
  assert.deepEqual(replayFrame(clip,clip.duration).slice(0,worldSize),s)
  recorder.reset()
  s.fill(0)
  recorder.record(s,[1,0,0,0],0)
  assert.equal(clip.samples[0],92)
  assert.equal(recorder.finish().length,worldSize+5)
})

test('replay scrubbing preserves pilot identity, rotation and discrete respawns',()=>{
  const recorder=new GoalRecorder(),s=new Float32Array(worldSize)
  s[3]=2;s[8]=10;s[20]=-24
  recorder.record(s,[1,0,0,0],.2)
  s[0]=4;s[3]=-1;s[8]=12;s[20]=25;s[4]=500
  recorder.record(s,[-1,0,0,0],.4)
  const clip=goalClip(recorder.finish())
  const middle=replayFrame(clip,clip.finish/2)
  assert.equal(middle[8],11)
  assert.equal(middle[3],2)
  assert.equal(middle[20],-24)
  assert.equal(middle[worldSize],1)
  assert.equal(replayFrame(clip,clip.finish)[20],25)
  assert.deepEqual(replayFrame(clip,clip.finish/2),middle)
})
