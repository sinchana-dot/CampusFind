import {List,Stack,Queue,indexes,seed,catalog} from './engine.js'
export function initial() {
  return {items:seed(),deleted:[],pending:[],history:[],next:1061}
}
function check(ok,message) { if(!ok) throw Error(message) }
function clean(value,max) {
  check(typeof value==='string' && value.trim() && value.length<=max,'Check required fields and lengths.')
  return value.trim()
}
export function change(state,input,admin) {
  const {action,id}=input
  const list=new List(), stack=new Stack(), queue=new Queue()
  for(let i=state.items.length-1;i>=0;i--) list.add(state.items[i])
  for(const row of state.deleted) stack.push(row)
  for(const claim of state.pending) queue.enqueue(claim)
  const {ids}=indexes(state.items), item=ids.get(String(id))
  if(!['add','claim'].includes(action)) check(admin,'Reviewer access required.')
  if(['edit','delete','claim'].includes(action)) check(item?.status==='Open','Item is unavailable.')
  if(['edit','delete'].includes(action)) {
    for(const c of queue) check(c.id!==id,'Resolve pending claims first.')
  }
  if(action==='add'||action==='edit') {
    const {category,date,type}=input
    check(catalog.some(x=>x[1]===category)&&['Lost','Found'].includes(type),'Invalid category or type.')
    check(/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date),'Invalid date.')
    const fields={name:clean(input.name,60),location:clean(input.location,60),description:clean(input.description,240),date,type,category}
    if(action==='edit') Object.assign(item,fields)
    else {
      check(state.items.length+state.deleted.length<900,'Demo record limit reached.')
      list.add({...fields,id:'CF-'+state.next++,status:'Open'})
    }
  } else if(action==='delete') stack.push(list.remove(id))
  else if(action==='undo') {
    check(stack.top,'Nothing to restore.')
    list.add(stack.pop())
  } else if(action==='claim') {
    check(item.type==='Found'&&state.pending.length<300,'Cannot claim this item.')
    queue.enqueue({id,alias:clean(input.alias,30),proof:clean(input.proof,180),number:state.next++})
  } else if(action==='approve'||action==='reject') {
    const first=queue.dequeue()
    check(first && first.number===input.number,'Refresh and review the oldest claim first.')
    const target=ids.get(first.id)
    const approved=action==='approve' && target.status==='Open'
    if(approved) target.status='Returned'
    state.history.unshift({number:first.number,id:first.id,status:approved?'Approved':'Rejected'})
    state.history=state.history.slice(0,100)
  } else throw Error('Unknown action.')
  state.items=[...list]
  state.pending=[...queue]
  const deleted=[]
  while(stack.top) deleted.push(stack.pop())
  state.deleted=deleted.reverse()
}
export async function api(request,env) {
  const respond=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
  const key=request.headers.get('X-Reviewer')
  const admin=!!key && key===env.REVIEW_KEY
  if(key&&!admin) return respond({error:'Invalid reviewer key.'},403)
  const db=env.DB
  const row=await db.prepare('SELECT version,data FROM board WHERE id=1').first()
  const state=row?JSON.parse(row.data):initial()
  let version=row?.version||0
  if(request.method==='POST') {
    if(request.headers.get('Content-Type')!=='application/json') return respond({error:'JSON required.'},400)
    const input=await request.json()
    if(input.version!==version) return respond({error:'Board changed. Refresh and try again.'},409)
    try { change(state,input,admin) } catch(e) {return respond({error:e.message},400)}
    const sql=row?'UPDATE board SET data=?,version=version+1 WHERE id=1 AND version=?':'INSERT OR IGNORE INTO board(data,id,version) VALUES(?,1,1)'
    const result=await db.prepare(sql).bind(JSON.stringify(state),...(row?[version]:[])).run()
    if(!result.meta.changes) return respond({error:'Refresh and try again.'},409)
    version++
  }
  return respond({items:state.items,version,admin,...(admin?{pending:state.pending,history:state.history,undo:state.deleted.at(-1)?.name}:{})})
}
