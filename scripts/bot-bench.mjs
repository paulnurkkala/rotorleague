// Replay identical starting seeds for each aim setting, with all six
// pilots controlled by the core. Run after building public/arena.wasm.
import {readFileSync} from 'node:fs'
import {worldSize,statsOffset,respawn,respawnTicks,weaponCount,weaponOffset,knockoutCount,countdown} from '../web/match.js'

const c=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('public/arena.wasm'))).exports
const matches=Number(process.argv[2]??32)
if(!Number.isSafeInteger(matches)||matches<1)throw Error('Supply a positive match count')
const rate=([hits,attempts])=>attempts?(100*hits/attempts).toFixed(1)+'%':'–'
function simulate(level){
  const gold=[0,0],short=[0,0],mid=[0,0],long=[0,0],violet=[0,0]
  let goals=0,assists=0
  for(let seed=1;seed<=matches;seed++){
    const s=new Float32Array(c.memory.buffer,c.arena_reset_seeded(0,seed),worldSize)
    c.arena_set_bot_aim(level)
    for(let tick=0;tick<375000&&s[5]<0;tick++){
      if(s[countdown]){c.arena_step();continue}
      const carrier=s[3],k=statsOffset(carrier)
      const shots=s[k+2],on=s[k+3]
      c.arena_step()
      if(s[4]>0&&s[4]<500)continue
      // Only count releases, excluding gold redirects from bludgeon impacts.
      if(carrier>=0&&s[140]===s[0]&&s[141]===carrier&&s[k+2]>shots){
        const d=Math.hypot(s[143]-(carrier<3?1:-1)*s[17],s[144],s[145]-s[18])
        const bucket=d<12?short:d<18?mid:long
        gold[1]++
        bucket[1]++
        if(s[k+3]>on){gold[0]++;bucket[0]++}
      }
      for(let j=0;j<weaponCount;j++)if(s[weaponOffset(j)+9]===s[0])violet[1]++
      // A piercing shot with multiple victims still counts as one hit.
      for(let j=0;j<6;j++)if(s[respawn+j]===respawnTicks&&s[knockoutCount+j]===1)violet[0]++
    }
    if(s[5]<0)throw Error('Match exceeded 25 minutes at level '+level+' seed '+seed)
    for(let j=0;j<6;j++)assists+=s[statsOffset(j)+6]
    goals+=s[1]+s[2]
  }
  return {matches,goals,assists,shots:gold[1],onTarget:rate(gold),'<12m':rate(short),
    '12–18m':rate(mid),'18m+':rate(long),bludgeons:violet[1],hit:rate(violet)}
}
console.table({Relaxed:simulate(0),Standard:simulate(1),Sharp:simulate(2)})
