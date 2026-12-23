import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {playtest} from '../scripts/playtest.mjs'
test('private invite authenticates a pilot, rotates sessions and rejects anonymous online reports',async()=>{
  const server=playtest(':memory:')
  async function post(body,path='/signin',cookie=''){
    const req=Readable.from([JSON.stringify(body)])
    req.headers={'content-type':'application/json',cookie}
    const res={end(){},writeHead(status){this.status=status},setHeader(k,value){this.cookie=value}}
    await server.post(req,res,path)
    return res
  }
  assert.equal((await post({code:'unknown'})).status,401)
  const {code,id}=server.mint()
  const first=await post({code})
  assert.equal(first.status,204)
  assert.match(first.cookie,/Secure; HttpOnly; SameSite=Lax/)
  const req={headers:{cookie:first.cookie.split(';')[0]}}
  assert.equal(server.identify(req),id)
  await post({code})
  assert.ok(!server.identify(req))
  const sample={run:'12345678-1234-1234-1234-123456789012',mode:'online',kind:'start',tick:0,blue:0,orange:0,stats:Array(7).fill(0)}
  assert.equal((await post(sample,'/events')).status,401)
  assert.equal((await post({...sample,mode:'solo'},'/events')).status,204)
  assert.equal((await post({...sample,mode:'shooting'},'/events')).status,204)
  assert.equal((await post({...sample,mode:'goalie'},'/events')).status,204)
})
