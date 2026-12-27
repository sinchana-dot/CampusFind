import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {api} from './api.js'
const db=new DatabaseSync('demo.sqlite')
db.exec(readFileSync('drizzle/0000_board.sql','utf8').replace('CREATE TABLE','CREATE TABLE IF NOT EXISTS'))
const DB={prepare(sql){
  const stmt=db.prepare(sql)
  return {first:()=>stmt.get(),bind:(...args)=>({run:()=>({meta:stmt.run(...args)})})}
}}
const REVIEW_KEY=process.env.REVIEW_KEY||randomBytes(16).toString('hex')
if(!process.env.REVIEW_KEY) console.log('Local reviewer key:',REVIEW_KEY)
const port=Number(process.env.PORT||3000)
createServer(async(req,res)=>{
  try {
    const path=req.url.split('?')[0]
    if(path==='/api'){
      let body=''
      req.setEncoding('utf8')
      for await(const chunk of req){body+=chunk;if(body.length>5000) throw Error()}
      const response=await api(new Request('http://localhost/api',{method:req.method,headers:req.headers,body:body||undefined}),{DB,REVIEW_KEY})
      res.writeHead(response.status,Object.fromEntries(response.headers))
      res.end(await response.text())
    }else{
      const file=path==='/'?'index.html':path.slice(1)
      if(!['index.html','style.css','ui.js','engine.js'].includes(file)){res.writeHead(404);res.end();return}
      res.setHeader('Content-Type',file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html; charset=utf-8')
      res.end(readFileSync(file))
    }
  }catch{res.writeHead(400);res.end('Invalid request')}
}).listen(port,'0.0.0.0',()=>console.log('http://localhost:'+port))
