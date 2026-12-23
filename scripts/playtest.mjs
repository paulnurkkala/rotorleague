import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const hash=s=>createHash('sha256').update(s).digest('hex')
const ttl=14*86400
export function playtest(file){
  if(!file)throw Error('Set ROTOR_DB to a private database path')
  const db=new DatabaseSync(file)
  db.exec(`PRAGMA busy_timeout=2000;
    CREATE TABLE IF NOT EXISTS pilots(id INTEGER PRIMARY KEY,code TEXT UNIQUE,expires INTEGER,session TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS events(at INTEGER,pilot INTEGER,run TEXT,mode TEXT,kind TEXT,tick INTEGER,blue INTEGER,orange INTEGER,stats TEXT);`)
  const insert=db.prepare('INSERT INTO pilots(code,expires) VALUES (?,?)')
  const lookup=db.prepare('SELECT id FROM pilots WHERE session=? AND expires>?')
  const issue=db.prepare('UPDATE pilots SET session=? WHERE code=? AND expires>? RETURNING id')
  const log=db.prepare('INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?)')
  const identify=req=>{
    const token=req.headers.cookie?.match(/(?:^|; *)__Host-rotor=([a-f0-9]{64})(?:;|$)/)?.[1]
    return token?lookup.get(hash(token),Date.now())?.id:null
  }
  function mint(){
    const code=randomBytes(12).toString('hex')
    const id=insert.run(hash(code),Date.now()+ttl*1000).lastInsertRowid
    return {id,code}
  }
  async function post(req,res,path){
    const end=status=>{res.writeHead(status);res.end()}
    if(req.headers['content-type']!=='application/json')return end(415)
    try{
      let body=''
      for await(const chunk of req){
        body+=chunk
        if(body.length>2048)return end(413)
      }
      const d=JSON.parse(body)
      if(path==='/signin'){
        const token=randomBytes(32).toString('hex')
        if(typeof d?.code!=='string'||!issue.get(hash(token),hash(d.code.toLowerCase().trim()),Date.now()))return end(401)
        res.setHeader('Set-Cookie','__Host-rotor='+token+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+ttl)
        return end(204)
      }
      const {run,mode,kind,tick,blue,orange,stats}=d
      if(!/^[a-f0-9-]{36}$/.test(run)||!['solo','practice','goalie','shooting','online'].includes(mode)||
         !['start','sample','end'].includes(kind)||!Array.isArray(stats)||stats.length!==7||
         ![tick,blue,orange,...stats].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=1e7))return end(400)
      const id=identify(req)
      if(mode==='online'&&!id)return end(401)
      log.run(Date.now(),id??null,run,mode,kind,tick,blue,orange,JSON.stringify(stats))
      end(204)
    }catch{end(400)}
  }
  return {mint,identify,post}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const test=playtest(process.env.ROTOR_DB)
  const count=Number(process.argv[2])
  if(!Number.isInteger(count)||count<1||count>50)throw Error('Supply 1–50 invitations')
  for(let i=0;i<count;i++)console.log(JSON.stringify(test.mint()))
}
