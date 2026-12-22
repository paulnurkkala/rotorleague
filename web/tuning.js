// All user-adjustable firmware settings have a numeric schema shared by
// the editor, local worker and LAN host. Never pass client CLI text through.
export const axes=['Roll','Pitch','Yaw']
export const defaults=[540,340,240]
export const fields=[
  ['center','Center °/s',10,1000,10,[200,200,200]],
  ['rates','Max °/s',200,1200,10,defaults],
  ['expo','Expo %',0,100,1,[10,10,0]],
  ['p','P',0,250,1,[64,58,85]],
  ['i','I',0,250,1,[68,65,90]],
  ['d','D',0,250,1,[48,44,0]]
]
export function tuning(rates=defaults,values={}){
  const result={}
  for(const [key,label,min,max,step,baseline] of fields){
    const row=key==='rates'?rates:values?.[key]??baseline
    if(!Array.isArray(row)||row.length!==3||!row.every(n=>Number.isInteger(n)&&n>=min&&n<=max&&n%step===0))
      throw Error('Check '+label+' values. Use '+min+' to '+max+' in steps of '+step+'.')
    result[key]=row.slice()
  }
  if(result.center.some((v,i)=>v>rates[i]))throw Error('Center sensitivity cannot exceed the maximum rate.')
  for(const [key,baseline] of [['mid',50],['throttleExpo',0]]){
    const value=values?.[key]??baseline
    if(!Number.isInteger(value)||value<0||value>100)throw Error('Throttle values must be whole percentages from 0 to 100.')
    result[key]=value
  }
  return result
}
