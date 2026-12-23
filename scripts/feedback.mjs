import {mkdir,appendFile} from 'node:fs/promises'
const recent=new Map()
export async function feedback(req,res,origin){
  const end=status=>{res.writeHead(status);res.end()}
  if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return end(403)
  const now=Date.now(),ip=origin.startsWith('https:')?req.headers['x-real-ip']:req.socket.remoteAddress
  for(const [key,time] of recent)if(now-time>=3000)recent.delete(key)
  if(recent.has(ip))return end(429)
  recent.set(ip,now)
  let data
  try{
    const chunks=[]
    let size=0
    for await(const chunk of req){
      size+=chunk.length
      if(size>8192)return end(413)
      chunks.push(chunk)
    }
    data=JSON.parse(Buffer.concat(chunks).toString())
  }catch{return end(400)}
  const {comment,name,mode,category,tick}=data||{}
  if(typeof comment!=='string'||!comment.trim()||comment.length>1200||
    typeof name!=='string'||name.length>32||!['Menu','Solo','LAN','Online','Practice','Goalie','Shooting'].includes(mode)||
    !['Bug','Idea','Balance','Other'].includes(category)||!Number.isSafeInteger(tick)||tick<0)return end(400)
  const report={at:new Date().toISOString(),category,mode,tick,name:name.trim(),comment:comment.trim()}
  try{
    const dir=process.env.ROTOR_FEEDBACK_DIR||'feedback'
    await mkdir(dir,{recursive:true,mode:0o700})
    await appendFile(dir+'/reports.jsonl',JSON.stringify(report)+'\n',{mode:0o600})
    end(201)
  }catch{end(500)}
}
