// Reference implementation. Each structure owns its links or buckets.
export class List {
  head = null
  add(value) { this.head = {value, next:this.head} }
  remove(id) {
    let prev = null
    for (let p=this.head; p; p=p.next) {
      if (p.value.id === id) {
        if (prev) prev.next = p.next
        else this.head = p.next
        return p.value
      }
      prev = p
    }
  }
  *[Symbol.iterator]() {
    for(let p=this.head;p;p=p.next) yield p.value
  }
}
export class Stack {
  top = null
  push(value) { this.top = {value,next:this.top} }
  pop() {
    if (!this.top) return
    const value = this.top.value
    this.top = this.top.next
    return value
  }
}
export class Queue {
  front = null
  rear = null
  enqueue(value) {
    const node = {value,next:null}
    if (this.rear) this.rear.next=node
    else this.front=node
    this.rear=node
  }
  dequeue() {
    if (!this.front) return
    const value=this.front.value
    this.front=this.front.next
    if (!this.front) this.rear=null
    return value
  }
  *[Symbol.iterator]() {
    for(let p=this.front;p;p=p.next) yield p.value
  }
}
export class Table {
  constructor(size=127) { this.buckets=new Array(size) }
  slot(key) {
    let h=0
    for(const c of key) h=(31*h+c.charCodeAt(0))%this.buckets.length
    return h
  }
  put(key,value) {
    const i=this.slot(key)
    for(let p=this.buckets[i];p;p=p.next) {
      if(p.key===key) { p.value=value; return }
    }
    this.buckets[i]={key,value,next:this.buckets[i]}
  }
  get(key,stats={count:0}) {
    for(let p=this.buckets[this.slot(key)];p;p=p.next) {
      stats.count++
      if(p.key===key) return p.value
    }
  }
}
export function indexes(records) {
  const ids=new Table(records.length*2+1), found=new Table()
  for(const r of records) {
    ids.put(r.id,r)
    if(r.type==='Found' && r.status==='Open') {
      let group=found.get(r.category)
      if(!group) { group=new List(); found.put(r.category,group) }
      group.add(r)
    }
  }
  return {ids,found}
}
export function matches(lost,found) {
  const result=[]
  for(const r of found.get(lost.category)||[]) {
    const why=[]
    const words=lost.name.toLowerCase().split(/\s+/)
    if(r.name.toLowerCase().split(/\s+/).some(w=>words.includes(w))) why.push('Similar name')
    if(r.location.toLowerCase()===lost.location.toLowerCase()) why.push('Same location')
    if(Math.abs(Date.parse(r.date)-Date.parse(lost.date))<=2*86400000) why.push('Within 2 days')
    if(why.length) {
      let j=result.length
      while(j>0 && result[j-1].why.length<why.length) {result[j]=result[j-1]; j--}
      result[j]={r,why}
    }
  }
  return result
}
export function linear(records,query,stats={count:0},exact=false) {
  const hits=[], q=query.trim().toLowerCase()
  for(const r of records) {
    stats.count++
    if(exact ? r.id===query : r.name.toLowerCase().includes(q)||r.category.toLowerCase().includes(q)) hits.push(r)
  }
  return hits
}
export function sortRows(rows,field,algorithm,stats={count:0}) {
  const a=[...rows]
  function after(x,y) {
    stats.count++
    return field==='date' ? x.date<y.date : x.name.toLowerCase()>y.name.toLowerCase()
  }
  if(algorithm==='Bubble') {
    for(let end=a.length-1;end>0;end--) {
      let changed=false
      for(let i=0;i<end;i++) if(after(a[i],a[i+1])) {
        const tmp=a[i]; a[i]=a[i+1]; a[i+1]=tmp
        changed=true
      }
      if(!changed) break
    }
  } else {
    for(let i=1;i<a.length;i++) {
      const value=a[i]
      let j=i-1
      while(j>=0 && after(a[j],value)) { a[j+1]=a[j]; j-- }
      a[j+1]=value
    }
  }
  return a
}
export const catalog=[
 ['Graphite headphones','Tech','Silver hinges and a padded headband'],
 ['Blue water bottle','Bottles','Steel flask with a navy lid'],
 ['Canvas backpack','Bags','Sand canvas with a front zip'],
 ['Library keys','Keys','Two keys on a green ring'],
 ['Calculus notebook','Books','Spiral binding and a grid cover'],
 ['Student ID','Cards','Blue lanyard in a clear sleeve'],
 ['Wireless mouse','Tech','White shell with a grey scroll wheel'],
 ['Lunch tote','Bags','Striped cotton handles'],
 ['Black umbrella','Other','Folding umbrella with a wrist strap'],
 ['Physics textbook','Books','Paperback with a green cover']
]
export function seed(n=60) {
  const places=['Central Library','Cafeteria','Block A','Sports Centre','Auditorium','Main Gate','Lab 3']
  return Array.from({length:n},(_,i)=>{
    const k=Math.floor(i/2), [name,category,description]=catalog[(k*7)%10]
    return {id:'CF-'+(1001+i),name,category,description,location:places[k%7],
      date:'2026-12-'+String(26-(k*11%24)+i%2).padStart(2,'0'),type:i%2?'Lost':'Found',status:'Open'}
  })
}
export function benchmark() {
  const results=[]
  for(const n of [50,100,500]) {
    const data=seed(n), {ids}=indexes(data), key=data[n-1].id
    function measure(label,run,complexity,reps) {
      const s={count:0}
      const out=run(s)
      const start=performance.now()
      for(let i=0;i<reps;i++) run({count:0})
      results.push({n,label,ms:(performance.now()-start)/reps,count:s.count,complexity})
      return out
    }
    const a=measure('Linear ID',s=>linear(data,key,s,true),'O(n) / O(1)',1000)
    const b=measure('Hash ID',s=>ids.get(key,s),'O(1) avg / O(n) index',1000)
    const c=measure('Bubble',s=>sortRows(data,'name','Bubble',s),'O(n²) / O(n) copy',5)
    const d=measure('Insertion',s=>sortRows(data,'name','Insertion',s),'O(n²) / O(n) copy',5)
    if(a[0]!==b||c.some((v,i)=>d[i]!==v)) throw Error('Results diverged')
  }
  return results
}
