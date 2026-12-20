import { existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const pin = '913b5eebfc1a7bdfc7b37396b7067ea1f25b98e2'
const git = (...args) => execFileSync('git', ['-C','.upstream',...args], {encoding:'utf8'}).trim()
if (!existsSync('.upstream/.git')) {
  mkdirSync('.upstream',{recursive:true})
  git('init','-q')
}
if (git('rev-parse','--revs-only','HEAD')!==pin) {
  git('fetch','--depth','1','https://github.com/protocol113/FPVsim.git',pin)
  git('checkout','--detach',pin)
}
mkdirSync('public/bf',{recursive:true})
for (const name of ['bf_sitl.mjs','bf_sitl.wasm'])
  copyFileSync('.upstream/sim/public/bf/'+name,'public/bf/'+name)

if (!existsSync('.tools/ziglang/zig'+(process.platform==='win32'?'.exe':'')))
  execFileSync(process.platform==='win32'?'python':'python3',['-m','pip','install','--target','.tools','ziglang==0.13.0'],{stdio:'inherit'})
