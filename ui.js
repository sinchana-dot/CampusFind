import {indexes,linear,sortRows,matches,benchmark} from './engine.js'
const $=s=>document.querySelector(s)
const modal=$('dialog')
let data,idx,key='',tab='All',page=0,timer
const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={
 Tech:'M3 15V11a9 9 0 0118 0v4M3 13h4v8H5q-2 0-2-2zM21 13h-4v8h2q2 0 2-2z',
 Bags:'M4 10a8 7 0 0116 0v11H4zM9 4V2h6v2M7 21v-7h10v7M9 17h4',
 Books:'M3 4q4-2 9 1 5-3 9-1v16q-4-2-9 0-5-2-9 0zM12 5v15',
 Keys:'M13 11a5 5 0 110-4L3 17v4h4v-3h3v-3zM17 7h.1',
 Bottles:'M9 2h6v5l3 4v10H6V11l3-4zM9 6h6M6 13h12',
 Cards:'M2 5h20v14H2zM7 10h2v2H7zM6 15h4M14 10h5M14 14h3',
 Other:'M2 12a10 10 0 0120 0H2M12 12v8q2 4 4 0'
}
function notify(message) {
  const t=$('#toast')
  t.textContent=message;t.hidden=false
  clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,4000)
}
async function sync(body) {
  try {
    const res=await fetch('https://campusfind-dsa.amazingbay512.chatgpt.site/api',{headers:{'Content-Type':'application/json','X-Reviewer':key},method:body?'POST':'GET',body:body?JSON.stringify({...body,version:data.version}):undefined})
    const result=await res.json()
    if(!res.ok) throw Error(result.error)
    data=result;idx=indexes(data.items)
    return true
  } catch(e) {
    if(modal.open) $('.error').textContent=e.message
    else notify(e.message)
    return false
  }
}
function view(which) {
  for(const id of ['home','perf','review']) $('#'+id).classList.toggle('on',id===which)
  $('#board').hidden=which!=='home'
  $('#panel').hidden=which==='home'
  if(which==='home') $('#panel').innerHTML=''
}
function popup(html,submit) {
  $('#inside').innerHTML=html+'<p class="error" role="alert"></p>'
  if(!modal.open) modal.showModal()
  modal.scrollTop=0
  if(submit) $('form').onsubmit=e=>{e.preventDefault();submit(Object.fromEntries(new FormData(e.target)))}
}
$('#close').onclick=()=>modal.close()
function draw() {
  if(!data)return
  const q=$('#search').value.trim(),field=$('#sort').value
  let rows=/^cf-\d+$/i.test(q)?[idx.ids.get(q.toUpperCase())].filter(Boolean):linear(data.items,q)
  rows=rows.filter(r=>tab==='All'||(r.status==='Returned'?'Returned':r.type)===tab)
  if(field)rows=sortRows(rows,field,$('#algo').value)
  $('#filters').innerHTML=['All','Lost','Found','Returned'].map(t=>`<button class="${t===tab?'on':''}" data-tab="${t}">${t}</button>`).join('')+`<span>${rows.length} reports</span>`
  const total=Math.ceil(rows.length/9)
  page=Math.max(0,Math.min(page,total-1))
  $('#cards').innerHTML=rows.slice(page*9,page*9+9).map(r=>{
    const tag=r.status==='Returned'?'Returned':r.type
    return `<article><div class="row"><i class="${r.category}"><svg viewBox="0 0 24 24"><path d="${paths[r.category]}"/></svg></i><p>${r.category}</p><span class="badge ${tag}">${tag}</span></div>
    <div><h3>${safe(r.name)}</h3><p>${safe(r.location)} · ${new Date(r.date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}</p></div>
    <button data-id="${r.id}">${r.id} <span>${tag==='Lost'?'View matches':'View details'} →</span></button></article>`
  }).join('')||'<p>No items found. Try another search or filter.</p>'
  $('#pages').innerHTML=total>1?`${page?'<button data-page="-1">Previous</button>':''} Page ${page+1} of ${total} ${page+1<total?'<button data-page="1">Next</button>':''}`:''
}
for(const id of ['search','sort','algo']) $('#'+id).oninput=()=>{page=0;draw()}
function home(reset=false) {
  if(reset){tab='All';page=0;$('#search').value='';$('#sort').value=''}
  view('home');draw()
}
$('#home').onclick=async()=>{await sync();home(true)}
function details(id) {
  const r=idx.ids.get(id)
  let html=`<small>${id} · ${r.type} · ${r.status}</small><h2>${safe(r.name)}</h2><p>${safe(r.location)} · ${r.date} · ${r.category}</p><div>${safe(r.description)}</div>`
  if(r.status==='Open') {
    if(r.type==='Lost') {
      const hits=matches(r,idx.found)
      html+='<h3>Possible matches ('+hits.length+')</h3><p>Same category plus at least one clue. A reviewer must verify ownership.</p>'
      html+=hits.map(({r,why})=>`<button data-id="${r.id}">${safe(r.name)} · ${r.id}<br>${why.join(' · ')}</button>`).join('')||'No matches yet.'
    } else html+='<button class="primary" id="claim">Request claim</button>'
    if(data.admin) html+='<div class="row"><button id="edit">Edit</button><button id="remove">Delete</button></div>'
  }
  popup(html)
  if($('#claim')) $('#claim').onclick=()=>popup(`<h2>Claim ${id}</h2><form><p>Use fictional details only. Only the reviewer can read these fields.</p><label>Demo alias<input name="alias" required maxlength="30"></label><label>How can you identify it?<textarea name="proof" required maxlength="180"></textarea></label><button class="primary">Send claim</button></form>`,async fields=>{
    if(await sync({...fields,action:'claim',id})){modal.close();draw();notify('Claim queued for verification.')}
  })
  if($('#edit')){
    $('#edit').onclick=()=>report(r)
    $('#remove').onclick=async()=>{if(await sync({action:'delete',id})){modal.close();draw();notify('Deleted. Undo from Reviewer.')}}
  }
}
function report(r={}) {
  const options=values=>values.map(x=>'<option>'+x+'</option>').join('')
  popup(`<h2>${r.id?'Edit report':'Report an item'}</h2><form><p>Visible to everyone. Use fictional items only.</p>
    <label>Report type<select name="type">${options(['Lost','Found'])}</select></label>
    <label>Item name<input name="name" required maxlength="60"></label>
    <label>Category<select name="category">${options(Object.keys(paths))}</select></label>
    <label>Last seen or found at<input name="location" required maxlength="60"></label>
    <label>Date<input type="date" name="date" required></label>
    <label>Description<textarea name="description" maxlength="240" required></textarea></label>
    <button class="primary">Save report</button></form>`,async fields=>{
      if(await sync({...fields,action:r.id?'edit':'add',id:r.id})) {
        modal.close();home(true);details(r.id||data.items[0].id)
      }
    })
  for(const el of $('form').elements)if(el.name&&r[el.name])el.value=r[el.name]
}
$('#add').onclick=()=>{if(data) report()}
document.onclick=e=>{
  const b=e.target.closest('button')?.dataset
  if(!b)return
  if(b.id)details(b.id)
  if(b.tab){tab=b.tab;page=0;draw()}
  if(b.page){page+=Number(b.page);draw();$('#filters').scrollIntoView()}
}
function reviewer() {
  view('review')
  const c=data.pending[0],r=c&&idx.ids.get(c.id)
  $('#panel').innerHTML=`<div class="row"><h2>Reviewer desk</h2><button id="logout">Sign out</button></div>
  <p>Open a report on the item board to edit or delete it.</p>
  ${data.undo?`<button id="undo">Undo deletion · ${safe(data.undo)}</button>`:'No deleted items to restore.'}
  <div class="box"><h3>Pending claims · ${data.pending.length}</h3>
  ${c?`<b>#${c.number} · ${c.id} · ${safe(r.name)} · ${r.status}</b><p>${safe(r.description)} · ${safe(r.location)}</p><div>${safe(c.alias)} — ${safe(c.proof)}</div>
  <p>Check the evidence independently before approving. Only the oldest claim can be reviewed.</p>
  <div class="row">${r.status==='Open'?'<button class="primary" id="approve">Verify &amp; approve</button>':''}<button id="reject">Reject</button></div>`:'Queue is empty.'}</div>
  <div class="box"><h3>Recent decisions</h3>${data.history.map(h=>`<p>#${h.number} · ${h.id} · ${h.status}</p>`).join('')||'No decisions yet.'}</div>`
  for(const action of ['approve','reject','undo']) if($('#'+action)) $('#'+action).onclick=async()=>{
    if(await sync({action,number:c?.number})) reviewer()
  }
  $('#logout').onclick=async()=>{key='';data=null;idx=null;$('#cards').innerHTML='';home(true);await sync();draw()}
}
$('#review').onclick=async()=>{
  if(key){if(await sync()) reviewer();return}
  popup('<h2>Reviewer access</h2><form><label>Private reviewer key<input type="password" name="key" required autocomplete="off"></label><button class="primary">Unlock</button></form>',async fields=>{
    key=fields.key.trim()
    if(await sync()&&data.admin){modal.close();reviewer()}else key=''
  })
}
$('#perf').onclick=()=>{
  view('perf')
  const results=benchmark()
  $('#panel').innerHTML=`<h2>Algorithm performance</h2><p>Same synthetic inputs · Last ID lookup and A–Z sort · Both pairs agree</p>
  <div class="box scroll"><table><thead><tr><th>Size</th><th>Method</th><th>Mean ms</th><th>Comparisons</th><th>Time / space</th></tr></thead><tbody>${results.map(r=>`<tr><td>${r.n}</td><td>${r.label}</td><td>${r.ms.toFixed(5)}</td><td>${r.count}</td><td>${r.complexity}</td></tr>`).join('')}</tbody></table></div>
  <p>Mean of 1,000 searches or 5 sorts. Index creation is excluded. Browser timer rounding can show zero. Sorting includes a copy. Hash collisions can raise lookup time to O(n).</p><button id="again">Run again</button>`
  $('#again').onclick=$('#perf').onclick
}
if(await sync())draw()
else $('#cards').textContent='Board unavailable. Click Item board to retry.'
