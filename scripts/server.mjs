import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {BlockList} from 'node:net'
import {extname} from 'node:path'
import {readFile} from 'node:fs/promises'
import {feedback} from './feedback.mjs'
import {createLobby} from './room.mjs'

const mime={'.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2'}
const lan=process.argv.includes('--lan')
const port=Number(process.env.PORT||(lan?5177:5173))
const interfaces=Object.values(networkInterfaces()).flat().filter(n=>n.family==='IPv4'&&!n.internal&&n.cidr&&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))
const addresses=lan?interfaces.filter(n=>!process.env.LAN_IP||n.address===process.env.LAN_IP):[]
const urls=addresses.map(n=>'http://'+n.address+':'+port)
if(lan&&!addresses.length)throw Error('No private IPv4 LAN adapter found. Check your network and LAN_IP.')
const lobby=await createLobby()
for(const device of [{address:'127.0.0.1',cidr:'127.0.0.1/8'},...addresses]){
  const subnet=new BlockList()
  subnet.addSubnet(device.address,Number(device.cidr.split('/')[1]))
  const endpoint=device.address+':'+port
  const allowed=req=>subnet.check(req.socket.remoteAddress)&&
    (req.headers.host===endpoint||(device.address==='127.0.0.1'&&req.headers.host==='localhost:'+port))
  const server=createServer(async(req,res)=>{
    const path=req.url.split('?')[0]
    const file=path==='/'?'index.html':path.slice(1)
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(allowed(req)&&path==='/feedback'&&req.method==='POST')return feedback(req,res)
    if(!allowed(req)||req.method!=='GET'){res.writeHead(403);res.end();return}
    if(path==='/lan.json'){
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({urls}))
      return
    }
    if(!/^(index\.html|style\.css|(app|flight|worker)\.js|arena\.wasm|[0-9]+-\w+\.woff2|bf\/bf_sitl\.(mjs|wasm))$/.test(file)){
      res.writeHead(404);res.end();return
    }
    try{
      const data=await readFile('public/'+file)
      res.writeHead(200,{'Content-Type':mime[extname(file)]})
      res.end(data)
    }catch{res.writeHead(404);res.end()}
  })
  server.on('upgrade',(req,socket,head)=>{
    if(!allowed(req)||req.url!=='/room'||req.headers.origin!=='http://'+req.headers.host||lobby.clients.size>=16){
      socket.destroy()
      return
    }
    lobby.handleUpgrade(req,socket,head,ws=>lobby.emit('connection',ws,req))
  })
  server.listen(port,device.address,()=>console.log((device.address==='127.0.0.1'?'Play here':'Invite pilots')+'  http://'+endpoint))
}
