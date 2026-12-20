import {createServer} from 'node:http'
import {extname,resolve,sep} from 'node:path'
import {readFile} from 'node:fs/promises'
const root=resolve('public')
const mime={'.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2'}
const port=Number(process.env.PORT||5173)
createServer(async(req,res)=>{
  try{
    const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const file=resolve(root,'.'+(p==='/'?'/index.html':p))
    if(!file.startsWith(root+sep))throw Error()
    const data=await readFile(file)
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'})
    res.end(data)
  }catch{res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('Rotor League at http://127.0.0.1:'+port))
