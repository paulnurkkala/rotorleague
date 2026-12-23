import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {BlockList} from 'node:net'
import {extname} from 'node:path'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {feedback} from './feedback.mjs'
import {createLobby} from './room.mjs'

const mime={'.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2'}
const lan=process.argv.includes('--lan')
const dev=process.argv.includes('--playtest')
if(dev&&lan)throw Error('Choose one hosting mode')
const auth=dev?(await import('./playtest.mjs')).playtest(process.env.ROTOR_DB):null
const host='rldev.thob.io'
const port=Number(process.env.PORT||(lan?5177:5173))
const interfaces=Object.values(networkInterfaces()).flat().filter(n=>n.family==='IPv4'&&!n.internal&&n.cidr&&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))
const addresses=lan?interfaces.filter(n=>!process.env.LAN_IP||n.address===process.env.LAN_IP):[]
const urls=dev?['https://'+host]:addresses.map(n=>'http://'+n.address+':'+port)
if(lan&&!addresses.length)throw Error('No private IPv4 LAN adapter found. Check your network and LAN_IP.')
// The dev release determines thrust for both browser and server.
const thrustScale=dev&&existsSync('public/.thrust-test')?1.25:1
const lobby=await createLobby(thrustScale)
for(const device of [{address:'127.0.0.1',cidr:'127.0.0.1/8'},...addresses]){
  const subnet=new BlockList()
  subnet.addSubnet(device.address,Number(device.cidr.split('/')[1]))
  const endpoint=device.address+':'+port
  const allowed=req=>subnet.check(req.socket.remoteAddress)&&
    (dev?req.headers.host===host:req.headers.host===endpoint||(device.address==='127.0.0.1'&&req.headers.host==='localhost:'+port))
  const server=createServer(async(req,res)=>{
    const path=req.url.split('?')[0]
    const file=path==='/'?'index.html':path.slice(1)
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const origin=(dev?'https://':'http://')+req.headers.host
    if(allowed(req)&&req.method==='POST'&&req.headers.origin===origin){
      if(path==='/feedback')return feedback(req,res,origin)
      if(dev&&(path==='/signin'||path==='/events'))return auth.post(req,res,path)
    }
    if(!allowed(req)||req.method!=='GET'){res.writeHead(403);res.end();return}
    if(path==='/lan.json'){
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({urls,signedIn:!!auth?.identify(req)}))
      return
    }
    if(!/^(index\.html|style\.css|(app|flight|worker)\.js|arena\.wasm|[0-9]+-\w+\.woff2|bf\/bf_sitl\.(mjs|wasm))$/.test(file)){
      res.writeHead(404);res.end();return
    }
    try{
      const data=await readFile('public/'+file)
      res.writeHead(200,{'Content-Type':mime[extname(file)]})
      if(dev&&file==='index.html'){
        return res.end(data.toString().replace('<html lang="en">',`<html lang="en" data-playtest data-thrust="${thrustScale}">`))
      }
      res.end(data)
    }catch{res.writeHead(404);res.end()}
  })
  server.on('upgrade',(req,socket,head)=>{
    if(!allowed(req)||req.url!=='/room'||req.headers.origin!==(dev?'https://':'http://')+req.headers.host||lobby.clients.size>=16){
      socket.destroy()
      return
    }
    const id=auth?.identify(req)
    if(dev&&!id){socket.destroy();return}
    lobby.handleUpgrade(req,socket,head,ws=>{
      if(dev){
        if([...lobby.clients].some(peer=>peer.pilotId===id)){
          ws.close(4000,'This invite is already flying. Close the other tab or use another code.')
          return
        }
        ws.pilotId=id
      }
      lobby.emit('connection',ws,req)
    })
  })
  server.listen(port,device.address,()=>console.log((device.address==='127.0.0.1'?'Play here':'Invite pilots')+'  http://'+endpoint))
}
