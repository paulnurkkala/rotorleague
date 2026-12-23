import {readFile} from 'node:fs/promises'
const dir=process.env.ROTOR_FEEDBACK_DIR||'feedback'
const reports=await readFile(dir+'/reports.jsonl','utf8').catch(error=>{
  if(error.code!=='ENOENT')throw error
  return ''
})
if(!reports.trim())console.log('No feedback received yet.')
for(const line of reports.trim().split('\n').reverse()){
  if(!line)continue
  const {at,category,mode,tick,name,comment}=JSON.parse(line)
  console.log(at,category,mode,'tick',tick,JSON.stringify(name||'Anonymous'))
  console.log(JSON.stringify(comment),'\n')
}
