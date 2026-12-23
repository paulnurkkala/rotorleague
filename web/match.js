// Float offsets for the match snapshot shared with core/arena.h.
export const worldSize=330, respawn=216, killer=222, corner=228, knockoutCount=233
export const mapId=329
// The room and clients must agree on the scoring beat and the next kickoff.
export const replayLeadTicks=1500,replayTail=2,replaySlow=.65,replayFast=1.25
export function replayLeadTime(seconds){
  const slow=Math.min(seconds,replaySlow)
  return (seconds-slow)/replayFast+slow/replaySlow
}
export const goalHoldTicks=225 // .9 seconds in each pilot's live view
export const multiplayerReplayTicks=Math.round(250*(replayLeadTime(replayLeadTicks/250)+replayTail))
export const multiplayerGoalTicks=goalHoldTicks+multiplayerReplayTicks
export const iceTick=326,icePilot=327,iced=328
export const countdown=290,overtime=291
export const lane=281,kickoffAge=287,scorer=288,assister=289
export const names=['YOU','NOVA','GHOST','VIPER','BLAZE','ECHO']
export const statsOffset=i=>239+i*7
export function pilotStats(s,i){
  const k=statsOffset(i),other=i<3?3:0
  const faced=s[statsOffset(other)+3]+s[statsOffset(other+1)+3]+s[statsOffset(other+2)+3]
  const rate=(n,total)=>total?Math.round(n/total*100)+'%':'–'
  return {points:s[k],goals:s[k+1],attempts:s[k+2],onTarget:s[k+3],saves:s[k+4],
    knockouts:s[k+5],assists:s[k+6],accuracy:rate(s[k+3],s[k+2]),saveShare:rate(s[k+4],faced)}
}
export const weaponCount=6, respawnTicks=1000
export const weaponOffset=k=>k===5?292:146+k*14
export const spawnOffset=i=>306+3*i
export const isGoalie=(s,i)=>s[324]===i||s[325]===i
// A knockout can strip gold and redirect it on target in a single tick.
// Compare score changes because the victim may already have dropped the ball
// by the time a multiplayer snapshot arrives.
export function knockoutAward(s,prev,me){
  const k=statsOffset(me)
  const delta=n=>s[k+n]-prev[k+n]
  if(delta(5)<=0)return ''
  // Include every base KO on a piercing shot. Iced shots do not pay
  // on-target points at release.
  const targets=delta(3)-(s[iced]&&delta(3)>0?1:0)
  const base=delta(1)*100+targets*10+delta(4)*80+delta(5)*40+delta(6)*25
  const bonus=delta(0)-base
  const carrier=bonus%40>=20
  if(bonus>=40)return carrier?'GOALIE + CARRIER KO':'GOALIE KO'
  return carrier?'CARRIER KO':''
}
export function latestKnockout(s,me=0){
  let latest=-1
  for(let i=me<3?3:0,end=i+3;i<end;i++){
    if(s[killer+i]!==me||s[respawn+i]<=respawnTicks-350)continue
    if(latest<0||s[respawn+i]>s[respawn+latest]||
      (s[respawn+i]===s[respawn+latest]&&s[knockoutCount+i]>s[knockoutCount+latest]))latest=i
  }
  return latest
}
export function heldWeapon(s,slot){
  for(let k=0;k<weaponCount;k++){
    const b=weaponOffset(k)
    if(s[b+6]===slot)return b
  }
  return -1
}
