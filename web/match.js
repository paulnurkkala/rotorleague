// Float offsets for the match snapshot shared with core/arena.h.
export const worldSize=233, respawn=216, killer=222, corner=228
export const weaponCount=5, respawnTicks=750
export const weaponOffset=k=>146+k*14
export function heldWeapon(s,slot){
  for(let k=0;k<weaponCount;k++){
    const b=weaponOffset(k)
    if(s[b+6]===slot)return b
  }
  return -1
}
