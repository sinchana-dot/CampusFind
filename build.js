// Inline the application assets into a single portable worker module.
import {readFileSync as read,writeFileSync,mkdirSync} from 'node:fs'
const files={}
for(const file of ['index.html','style.css','engine.js','ui.js']) files['/'+file]=read(file,'utf8')
mkdirSync('dist/server',{recursive:true})
writeFileSync('dist/server/index.js',files['/engine.js']+'\n'+read('api.js','utf8').split('\n').slice(1).join('\n')+
'\nconst files='+JSON.stringify(files)+`
export default {async fetch(req,env){
  const path=new URL(req.url).pathname
  if(path==='/api') {
    const origin=req.headers.get('Origin')
    const pagesOrigin='https://sinchana-dot.github.io'
    const cors=origin===pagesOrigin
    const headers=cors?{'Access-Control-Allow-Origin':pagesOrigin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Reviewer','Vary':'Origin'}:{}
    if(req.method==='OPTIONS') return new Response(null,{status:cors?204:403,headers})
    let result
    try {result=await api(req,env)}
    catch {result=Response.json({error:'Could not read the board.'},{status:500})}
    const response=new Response(result.body,{status:result.status,headers:result.headers})
    for(const [k,v] of Object.entries(headers)) response.headers.set(k,v)
    return response
  }
  const file=path==='/'?'/index.html':path
  if(!files[file]) return new Response('Missing',{status:404})
  return new Response(files[file],{headers:{'Content-Type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8'}})
}}`)
