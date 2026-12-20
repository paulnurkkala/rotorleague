import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, existsSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
const zig=resolve('.tools/ziglang/zig'+(process.platform==='win32'?'.exe':''))
if(!existsSync(zig)||!existsSync('.upstream/sim')||!existsSync('public/bf/bf_sitl.wasm'))
  throw Error('Run npm run setup first.')
process.env.ZIG_GLOBAL_CACHE_DIR=resolve('.tools/zig-cache')
mkdirSync('build',{recursive:true})
const compile=(...args)=>execFileSync(zig,['c++','core/arena.cpp','-O3','-std=c++17','-fno-exceptions','-fno-rtti',...args],{stdio:'inherit'})
compile('-target','wasm32-freestanding','-nostdlib','-Wl,--no-entry','-Wl,--export-dynamic','-o','public/arena.wasm')
if (process.argv.includes('--native')) {
  const ext={win32:'dll',darwin:'dylib',linux:'so'}[process.platform]
  compile('-shared','-o','build/rotor.'+ext)
  execFileSync(zig,['c++','tests/native.cpp','core/arena.cpp','-O2','-o','build/check'+(process.platform==='win32'?'.exe':'')],{stdio:'inherit'})
  execFileSync(resolve('build/check'),{stdio:'inherit'})
}
for(const f of ['index.html','style.css']) if(existsSync('web/'+f))copyFileSync('web/'+f,'public/'+f)
for(const f of ['barlow-condensed/900-italic','barlow-condensed/700-normal','space-grotesk/600-normal','ibm-plex-mono/500-normal']){
  const [name,style]=f.split('/')
  copyFileSync('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+style+'.woff2','public/'+style+'.woff2')
}
const entries=['web/app.js','web/worker.js','web/flight.js'].filter(existsSync)
if(entries.length)await build({entryPoints:entries,outdir:'public',format:'esm',bundle:true,target:'es2022',sourcemap:true})
