import test from 'node:test'
import assert from 'node:assert/strict'
import {List,Queue,Stack,Table,seed,linear,indexes,sortRows,matches,benchmark} from './engine.js'
import {initial,change,api} from './api.js'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
const id='CF-1001', claim={action:'claim',id,alias:'A',proof:'red label'}
test('Linked list handles middle, head and missing keys',()=>{
  const l=new List()
  for(const row of seed(3))l.add(row)
  assert.equal(l.remove('CF-1002').type,'Lost')
  l.remove('CF-1003')
  assert.equal(l.remove('absent'),undefined)
  assert.deepEqual([...l],seed(1))
})
test('Empty stack and queue, reuse after draining',()=>{
  const q=new Queue()
  assert.equal(new Stack().pop(),undefined)
  assert.equal(q.dequeue(),undefined)
  q.enqueue(7);q.dequeue();q.enqueue(8)
  assert.equal(q.dequeue(),8);assert.equal(q.rear,null)
})
test('Single bucket collisions and miss',()=>{
  const t=new Table(1)
  t.put('a',1);t.put('b',2)
  assert.deepEqual(['a','b','c'].map(k=>t.get(k)),[1,2,undefined])
})
test('Duplicate names, category and unsuccessful query',()=>{
  assert.equal(linear(seed(),'HEADPHONES').length,6)
  assert.equal(linear(seed(),'Tech').length,12)
  assert.equal(linear(seed(),'violin').length,0)
})
test('Best match first, no unrelated match',()=>{
  const {found}=indexes(seed())
  assert.equal(matches(seed()[1],found)[0].r.id,id)
  assert.equal(matches({...seed()[1],name:'Violin',location:'Gate X',date:'2025-01-01'},found).length,0)
})
test('Add and edit refresh the category index',()=>{
  const s=initial()
  change(s,{...seed()[0],action:'add'},false)
  const r=s.items[0]
  assert.equal(r.id,'CF-1061')
  change(s,{...r,action:'edit',category:'Other'},true)
  assert.ok([...indexes(s.items).found.get('Other')].includes(r))
})
test('Undo twice restores IDs in reverse order',()=>{
  const s=initial()
  for(const r of seed(2))change(s,{action:'delete',id:r.id},true)
  for(const expected of ['CF-1002',id]){
    change(s,{action:'undo'},true)
    assert.equal(s.items[0].id,expected)
    assert.ok(indexes(s.items).ids.get(expected))
  }
  assert.throws(()=>change(s,{action:'undo'},true))
})
test('FIFO prevents jumping and requires reviewer',()=>{
  const s=initial()
  change(s,claim,false);change(s,{...claim,alias:'B'},false)
  assert.throws(()=>change(s,{action:'approve',number:1062},true))
  assert.throws(()=>change(s,{action:'approve',number:1061},false))
  assert.throws(()=>change(s,{action:'delete',id},true))
  change(s,{action:'reject',number:1061},true)
  assert.equal(s.items[0].status,'Open')
  change(s,{action:'approve',number:1062},true)
  assert.equal(s.items[0].status,'Returned')
  assert.throws(()=>change(s,claim,false))
})
test('Returned item drops out of matches and cannot be awarded twice',()=>{
  const s=initial()
  change(s,claim,false);change(s,claim,false)
  for(const number of [1061,1062])change(s,{action:'approve',number},true)
  assert.equal(s.history[0].status,'Rejected')
  assert.ok(!matches(s.items[1],indexes(s.items).found).some(m=>m.r.id===id))
})
test('Both sorts match independent oracle for both fields',()=>{
  for(const n of [0,1,50,100,500])for(const f of ['date','name']){
    const rows=seed(n)
    const expected=[...rows].sort((a,b)=>f==='name'?a.name.localeCompare(b.name):b.date.localeCompare(a.date))
    for(const method of ['Bubble','Insertion'])assert.deepEqual(sortRows(rows,f,method),expected)
  }
  assert.equal(benchmark().length,12)
})
test('SQLite persistence, private evidence, wrong key and stale write',async()=>{
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('drizzle/0000_board.sql','utf8'))
  const DB={prepare(sql){const stmt=db.prepare(sql);return {first:()=>stmt.get(),bind:(...args)=>({run:()=>({meta:stmt.run(...args)})})}}}
  const call=(key='',body)=>api(new Request('https://example.org/api',{headers:{'X-Reviewer':key,'Content-Type':'application/json'},method:body?'POST':'GET',body:JSON.stringify(body)}),{DB,REVIEW_KEY:'fixture'})
  const body={...claim,version:0}
  assert.equal((await call('',body)).status,200)
  assert.equal((await call('',body)).status,409)
  assert.equal((await call('invalid')).status,403)
  assert.ok(!(await (await call()).text()).includes(claim.proof))
  assert.equal((await (await call('fixture')).json()).pending[0].proof,claim.proof)
  assert.equal((await call('fixture',{action:'approve',version:1,number:1061})).status,200)
  assert.equal((await (await call()).json()).items[0].status,'Returned')
})
