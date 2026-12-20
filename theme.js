(function(){
  var DS=['toi','dem','rung','giay','xam'];
  function ap(t){if(DS.indexOf(t)<0)t='toi';document.documentElement.dataset.theme=t;}
  ap(localStorage.theme);
  window.datTheme=function(t){localStorage.theme=t;ap(t);};
  addEventListener('storage',function(e){if(e.key==='theme')ap(e.newValue);});
})();

function icon(name){
 const d={web:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',camera:'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',unfull:'M10 4v6H4M14 4v6h6M20 14h-6v6M4 14h6v6',spark:'M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4M17 5h4',close:'M6 6l12 12M18 6L6 18',bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0',tasks:'M3 6l2 2 4-5M12 6h9M3 16l2 2 4-5M12 16h9',machine:'M3 4h18v13H3zM8 21h8M12 17v4',more:'M3 7h18M3 17h18M8 4v6M16 14v6',folderOpen:'M3 6h7l2 2h9v12H3z',full:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',mark:'M4 16 16 4l4 4L8 20H4zM13 7l4 4',approve:'M4 12l5 5L20 6',deliver:'M9 8h11v13H9zM5 16H3V3h11v2',clip:'M20 11 11 20a6 6 0 0 1-8-8L13 2a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l9-9',moc:'M6 3h12v18l-6-4-6 4z',logo:'M12 2 22 8v9l-10 5-10-5V8zM2 8l10 5 10-5M12 13v9M7 5l10 5'}
 return '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d[name]+'"/></svg>'
}
for(const id of ['tasks','machine','more','folderOpen','full','mark','approve','deliver','moc'])$('#'+id).insertAdjacentHTML('afterbegin',icon(id));
$('.kep').insertAdjacentHTML('afterbegin',icon('clip'));$('.dau b').insertAdjacentHTML('afterbegin',icon('logo'));
$('#more').setAttribute('popovertarget','extra');
for(const box of [$('#extra'),$('#settings')])box.addEventListener('click',e=>{if(e.target.closest('button'))box.hidePopover()});
function favicon(n){
 const a=$('link[rel=icon]')||el('link');a.rel='icon';
 a.href='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="'+(n?'#bb303f':'#14776e')+'"/><text x="16" y="23" text-anchor="middle" fill="white" font-size="20">'+(n||'B')+'</text></svg>');
 if(!a.isConnected)document.head.append(a)
}
function btn(label,fn,c){const b=el('button',c,label);b.type='button';b.onclick=fn;return b}
function dateTime(ts){
 if(!ts)return '—';
 const d=new Date(ts),pad=n=>String(n).padStart(2,'0');
 return pad(d.getDate())+'/'+pad(d.getMonth()+1)+' '+pad(d.getHours())+':'+pad(d.getMinutes())
}
// ---------- thanh tiến độ việc đang chạy: theo bước [[TIEN-DO]] nếu có, không thì ước theo thời gian các việc đã xong ----------
function giuaDs(a){return a.length?a.slice().sort((x,y)=>x-y)[a.length>>1]:0}
const daDat={}; // % đã hiện của từng lượt chạy, thanh không được tụt lùi
function soTienDo(x,now=Date.now()){
 if(x.state!=='lam'&&x.state!=='cho')return;
 const chay=(x.tasks||[]).filter(t=>t.status==='run'&&t.start);
 const t=chay.find(t=>!t.phu&&!t.image)||chay[0];if(!t)return;
 const lich=y=>(y.tasks||[]).filter(v=>v.status==='done'&&!v.image&&v.duration>=15000).slice(-20).map(v=>v.duration);
 const rieng=lich(x),uoc=(rieng.length>=3?giuaDs(rieng):giuaDs(ds.flatMap(lich)))||300000;
 const qua=now-t.start+(t.duration||0),[xong,tong]=t.buoc||[0,0];
 let tl,con,nguon,cham=false,khoa='';
 if(tong>=2){
  // Theo bước: mỗi bước nặng bằng số phút agent tự ước (không ghi thì bằng nhau); tốc độ thật đo từ các bước đã xong.
  const k=t.ke||{W:tong,D:xong,R:xong<tong?1:0,p:null,phut:false},chuan=k.phut?60000:uoc/k.W;
  // đo từ lúc agent in kế hoạch đầu tiên, và không cho lệch quá xa số phút agent tự ước
  const moc=t.buocLuc||t.start,k0=t.ke0||{luc:t.start,D:0},moi=k.D>k0.D?Math.min(chuan*4,Math.max(chuan/4,(moc-k0.luc)/(k.D-k0.D))):chuan;
  const troi=Math.max(0,now-(k.p==null?moc:t.tdLuc||moc)),dai=moi*(k.R||1);
  const p=k.p==null?Math.min(.9,troi/dai):Math.min(.95,k.p+(1-k.p)*Math.min(.5,troi/dai));
  cham=k.p==null&&k.R>0&&troi>dai;
  tl=(k.D+k.R*p)/k.W;con=moi*(k.W-k.D-k.R*p);nguon='steps '+xong+'/'+tong;
  khoa=[k.W,k.D,k.p].join();
 }else{
  // Chưa chia bước thì không biết thật: tăng chậm dần, không bao giờ tự vẽ ra gần xong.
  tl=Math.min(.8,qua/(qua+uoc));con=uoc-qua;nguon=rieng.length>=3||ds.some(y=>lich(y).length)?'not split into steps, rough estimate':'rough estimate, no history yet';
 }
 // chỉ giữ không tụt trong cùng một mốc bước; agent đổi kế hoạch thì số được sửa lại cho đúng
 const khoaDu=t.id+':'+t.start+':'+khoa,pct=daDat[khoaDu]=Math.max(daDat[khoaDu]||1,Math.min(99,Math.round(tl*100)));
 return {t,pct,con,nguon,cham};
}
function veTienDo(e,x,day){
 const s=soTienDo(x);e.hidden=!s;if(!s)return;
 const ph=ms=>ms<60000?'<1'+(day?' min':'p'):ms<3600000?Math.round(ms/60000)+(day?' min':'p'):Math.floor(ms/3600000)+(day?' h ':'g')+Math.round(ms%3600000/60000)+(day?' min':'p');
 const gio=ts=>new Date(ts).toTimeString().slice(0,5),cho=x.state==='cho',tre=!cho&&(s.con<=0||s.cham),han=s.t.due;
 let chu=cho?'waiting for your approval':tre?(s.cham&&s.con>0?'this step is taking longer than expected':'longer than expected '+ph(-s.con)):'about'+ph(s.con);
 if(day){
  if(!cho&&!tre)chu+=' · expected done '+gio(Date.now()+s.con);
  if(han)chu+=' · due\u00a0'+gio(han)+(Date.now()>han?' (late '+ph(Date.now()-han)+')':'');
  chu+=' · '+s.nguon;
 }else if(han&&Date.now()>han)chu='overdue '+ph(Date.now()-han);
 else if(!cho&&!tre&&!s.nguon.startsWith('steps'))chu+=' (rough estimate)';
 e.className='tienDo'+(cho?' cho':tre||han&&Date.now()>han?' tre':'');
 e.firstChild.firstChild.style.width=s.pct+'%';e.lastChild.textContent=s.pct+'% · '+chu;
 e.title=s.t.title;
}
function tienDoViec(x,day){
 const e=el('div','tienDo'),khung=el('span','khung');khung.append(el('i'));e.append(khung,el('span','so'));
 e.dataset.id=x.id;e.dataset.day=day?1:'';veTienDo(e,x,day);return e.hidden?null:e;
}
setInterval(()=>{for(const e of document.querySelectorAll('.tienDo')){const x=ds.find(v=>v.id===e.dataset.id);if(x)veTienDo(e,x,!!e.dataset.day)}},1000);
function eta(x){
 const t=x.tasks?.filter(t=>t.due&&['run','queue','pause'].includes(t.status)).sort((a,b)=>a.due-b.due)[0];
 if(!t)return;
 const m=t.due-Date.now();
 return el('span','eta '+(m<=0?'red':m<=900000?'yellow':''),'Due '+dateTime(t.due)+' · '+(m<=0?'late ':'left ')+Math.ceil(Math.abs(m)/60000)+'′')
}
function bytes(n){return n?(n>=1073741824?(n/1073741824).toLocaleString('en-GB',{maximumFractionDigits:1})+' GB':Math.ceil(n/1048576)+' MB'):'—'}
function metrics(x){const m=machine.projects?.[x.id];return m?.ram?'RAM '+bytes(m.ram)+(m.gpu?' · GPU '+bytes(m.gpu):''):''}
async function loadMachine(){
 if(document.hidden)return;
 try{const res=await fetch('/api/may');machine=res.ok?await res.json():{}}catch{machine={}}
 $('#usage').textContent=machine.total?'RAM '+bytes(machine.ram)+' / '+bytes(machine.total):'';
 $('#total').textContent=machine.vram?'VRAM '+bytes(machine.gpu)+' / '+bytes(machine.vram):'';
 veBar()
}
$('#machine').onclick=()=>{
 const box=el('div','report'),close=hopThoai('System · '+dateTime(machine.ts),box);
 box.append(btn('Close',close),el('p','',[$('#usage').textContent,$('#total').textContent].filter(Boolean).join(' · ')||'No data yet'));
 for(const p of machine.list||[]){
   const d=el('article');
   d.append(el('b','',p.name+' · PID '+p.pid+' · '+(ds.find(x=>x.id===p.project)?.ten||'Outside projects')),el('div','metrics','RAM '+bytes(p.ram)+(p.gpu?' · VRAM '+bytes(p.gpu):'')),el('div','muted',p.cmd));box.append(d)
 }
};
setInterval(loadMachine,10000);
function drawTeam(){
 const x=P(),h=$('#team'),sig=JSON.stringify([team,x?.workers,x?.state,x?.model]);
 if(sig===h.dataset.sig)return;
 h.dataset.sig=sig;h.replaceChildren();
 for(const v of team){
  const active=v.kieu==='lead'?x?.state==='lam':x?.workers?.some(w=>[v.agent,v.ten].some(n=>n&&w?.toLowerCase().includes(n.toLowerCase())));
  const b=btn('',()=>$('#doi').click(),active?'active':'');
  b.title=v.vaiTro+(active?' · Working':'');
  const engine=v.kieu==='lead'?x?.model:v.engine;
  b.append(el('b','',v.ten.split(' ').slice(0,2).map(s=>s[0]).join('').toUpperCase()),el('strong','',v.ten),el('span','',(/codex/i.test(engine)?'Codex':/claude|sonnet|opus|haiku/i.test(engine)?'Claude':engine)+(active?' · working':'')));
  h.append(b)
 }
}
function drawAlerts(){
 const x=P();if(!x)return;
 const jump=$('#jump'),list=x.alerts||[],n=count(x),atBottom=oDay();
 // dự án có nhánh: mọi thông báo ghi rõ của dự án chính hay của nhánh nào
 const cha=x.cha?ds.find(d=>d.id===x.cha):x,nha=cha?[cha,...nhanhCon(cha.id)]:[x],nguon=nha.length>1?(x.cha?'⑂ Branch '+x.ten:'● Main project'):'';
 jump.hidden=!n;jump.innerHTML=icon('bell')+'<b></b><span>Jump to ↓</span>';jump.querySelector('b').textContent=(nguon?nguon+' · ':'')+'Needs you · '+n+' items';
 let khac=$('#noiKhac');if(!khac){khac=el('div');khac.id='noiKhac';jump.before(khac)}
 const conLai=nha.filter(y=>y.id!==x.id&&count(y)),sg=JSON.stringify(conLai.map(y=>[y.id,y.ten,count(y)]));
 if(khac.dataset.sig!==sg){khac.dataset.sig=sg;khac.textContent='';
  for(const y of conLai){const b=btn('',()=>chonDA(y.id),y.cha?'nhanh':'chinh');b.append(el('b','',y.cha?'⑂ Branch '+y.ten:'● Main project'),el('span','','there are '+count(y)+' items need you'),el('i','','Open →'));khac.append(b)}}
 for(const d of chat.querySelectorAll('.notice'))if(!list.some(a=>a.id===d.dataset.alert))d.remove();
 for(const a of list){
  if([...chat.querySelectorAll('.notice')].some(d=>d.dataset.alert===a.id))continue;
  const err=['error','late'].includes(a.kind),d=el('article','notice'+(err?' error':'')+(x.cha?' nhanh':''));
  d.dataset.alert=a.id;
  d.append(el('b','',(nguon?nguon+' · ':'')+(err?'Error report':a.kind==='stuck'?'Stuck':'Needs you')+' · '+dateTime(a.ts)),el('div','',x.ten+(a.title?' / '+a.title:'')));
  const ul=el('ul');for(const line of a.text.split('\n').filter(Boolean))ul.append(el('li','',line));d.append(ul);
  if(err||a.kind==='stuck')d.append(el('p','','Done · '+(a.progress||'No result yet')));
  if(a.req)d.append(btn('View request',()=>{const h=[...chat.querySelectorAll('.hoi')].find(v=>v.dataset.id===a.req);if(h)nhay(h)}));
  else{
   const send=async data=>{
    const imageTask=x.tasks?.find(t=>t.id===a.task&&t.image);
    if(imageTask&&data.retry){
      const url=q(),r=await api('/api/anh'+url,{retry:imageTask.id,manual:true});
      if(r.ok)await api('/api/viec'+url,{ack:a.id});else toast('Could not create the image');
      return quet()
    }
    const r=await api('/api/gui'+q(),{...data,ack:a.id});if(!r.ok)toast('Not sent, check session status');quet()};
   if(err||a.kind==='stuck'){
    if(a.task)d.append(btn('Retry',()=>send({retry:a.task})));
    d.append(btn('Keep going',()=>send({text:'Continue from the completed step of the task '+(a.title||a.text)})))
   }
   d.append(btn('Reply',()=>{replyId=a.id;$('#o').focus();$('#o').placeholder='Reply · '+a.text.slice(0,65)},'pri'),btn('Handled',async()=>{await api('/api/viec'+q(),{ack:a.id});quet()}))
  }
  chat.append(d)
 }
 jump.onclick=()=>{const h=$('.notice')||$('.hoi:has(button:enabled)')||$('#canh');if(h)nhay(h)};
 if(atBottom&&list.length)xuong()
}
$('#due').onchange=()=>{$('#when').hidden=$('#due').value!=='custom';if(cur)nhapTam(cur).due=$('#due').value};
$('#when').onchange=()=>nhapTam(cur).when=$('#when').value;
function readDue(){
 const v=$('#due').value;if(!v)return null;
 const n=v==='today'?new Date().setHours(18,0,0,0):v==='custom'?Date.parse($('#when').value):Date.now()+Number(v)*60000;
 if(!(n>Date.now())){toast('Pick a deadline later than now');return false}return n
}
function stateTask(t){
 if(t.status==='done')return !t.due?'Delivered':t.end>t.due?'Delivered late':'Delivered on time';
 if(t.status==='error')return 'Error';
 if(t.status==='stop')return 'Stopped';
 if(t.due&&t.due<=Date.now())return 'Overdue, not finished';
 return ({pause:'Pause',run:'Running',queue:'Queued'})[t.status]
}
function recent(x){
 const h=$('#recent'),sig=JSON.stringify([x.id,x.tasks,Math.floor(Date.now()/60000)]);
 if(h.dataset.sig===sig)return;h.dataset.sig=sig;h.replaceChildren();
 const head=btn('',openTasks);for(const l of ['Tasks','Sent','Due','Deliver'])head.append(el('span','',l));h.append(head);
 for(const t of (x.tasks||[]).slice(-3).reverse()){
  const b=btn('',()=>openTasks(null,t.id));b.title=t.title+' · '+stateTask(t);
  for(const l of [t.title,dateTime(t.created).slice(-5),dateTime(t.due).slice(-5),t.end?dateTime(t.end).slice(-5):stateTask(t)])b.append(el('span','',l));
  b.lastChild.className=t.status==='error'||t.due&&(t.end||Date.now())>t.due?'red':t.end?'green':'yellow';h.append(b)
 }
}
async function goTurn(id){
 jumpTask='';
 const target=[...chat.querySelectorAll('[data-task]')].find(d=>d.dataset.task===id);
 if(target)return nhay(target);
 const project=cur,events=await (await fetch('/api/luot'+q()+'&task='+encodeURIComponent(id))).json();
 if(cur!==project)return;
 if(!events.length)return toast('This turn has not run or was blocked');
 const h=el('div','report');for(const e of events)h.append(el('article','',dateTime(e.ts)+' · '+e.t));
 const close=hopThoai('Task turn',h);h.prepend(btn('Close',close))
}
function openTasks(ev,only){
 const h=el('div','report'),filter=el('select'),list=el('div'),close=hopThoai('Tasks',h);
 for(const l of ['All','Running','Done','Overdue','Error'])filter.add(new Option(l));
 h.append(filter,btn('Close',close),list);
 function render(){
  list.replaceChildren();
  const all=ds.flatMap(x=>(x.tasks||[]).map(t=>({x,t}))).sort((a,b)=>(a.t.due||Infinity)-(b.t.due||Infinity)||b.t.created-a.t.created);
  for(const {x,t} of all){
   const issues=x.alerts?.filter(a=>a.task===t.id&&['error','stuck'].includes(a.kind))||[];
   if(only&&t.id!==only||![true,t.status==='run',t.status==='done',t.due&&t.due<(t.end||Date.now())&&t.status!=='stop',t.status==='error'||issues.length][filter.selectedIndex])continue;
   const d=el('article'),input=el('input');input.type='datetime-local';input.setAttribute('aria-label','Due');
   if(t.due)input.value=new Date(t.due-new Date(t.due).getTimezoneOffset()*60000).toISOString().slice(0,16);
   d.append(btn(x.ten+' / '+t.title,()=>{close();jumpTask=t.id;chonDA(x.id)}),el('p','',stateTask(t)+' · Giao '+dateTime(t.created)+' · Due '+dateTime(t.due)+' · Delivered '+dateTime(t.end)+' · Worked '+phut(((t.duration||0)+(t.status==='run'?Date.now()-t.start:0))/1000)));
   if(t.error&&!issues.length)d.append(el('p','red',t.error));
   for(const a of issues)d.append(el('p','red',a.text));
   for(const a of t.approvals||[])d.append(el('p','green','Approved · '+dateTime(a.ts)+' · '+a.file));
   if(['run','pause','queue'].includes(t.status))d.append(input,btn('Save deadline',async()=>{const r=await api('/api/viec?id='+x.id,{id:t.id,due:input.value?Date.parse(input.value):null});if(r.ok){await quet();render()}else toast('Could not save the deadline')}));
   list.append(d)
  }
  if(!only&&[0,4].includes(filter.selectedIndex))for(const x of ds)for(const a of x.alerts||[]){
    if(a.task||!['error','stuck'].includes(a.kind))continue;
    list.append(btn(x.ten+' · '+dateTime(a.ts)+' · '+a.text,()=>{close();chonDA(x.id)}))
  }
  if(!list.children.length)list.textContent='No matching tasks.'
 }
 filter.onchange=()=>{only=null;render()};render()
}
$('#tasks').onclick=openTasks;


function selected(){return !webOn&&(ann?fl.find(f=>f.t===ann.meta.file):hienTai()||fl.at(-1))}
function product(){
 const f=selected(),latest=fl.filter(g=>g.l!=='file').at(-1)||fl.at(-1);
 $('#tenf').textContent=f?(f===latest?'Latest version':'Selected version')+(f.ts?' · '+dongHo(f.ts).slice(0,5):''):'';
 $('#actions').hidden=!!ann||webOn;
 $('#approve').disabled=$('#deliver').disabled=!f;
 $('#mark').disabled=!f||!['anh','vd'].includes(f.l);
}
$('#mark').onclick=()=>batDau();
$('#approve').onclick=async()=>{
 const f=selected(),project=q(),tasks=P()?.tasks||[],linked=tasks.find(t=>t.id===f?.task);
 if(!f)return;
 const approve=async t=>{
  const r=await api('/api/viec'+project,{id:t.id,approve:true,file:f.t});
  toast(r.ok?'Approval recorded':'Could not record approval');quet()
 };
 if(linked)return approve(linked);
 if(!tasks.length)return toast('No task to record approval for');
 const h=el('div','report'),close=hopThoai('Pick a task to mark as Approved',h);
 h.append(btn('Cancel',close));
 for(const t of tasks.slice().reverse())h.append(btn(dateTime(t.created)+' · '+t.title,()=>{close();approve(t)}))
};
async function openFolder(copy){
 const f=selected();
 try{
  const r=await api('/api/thu-muc'+q(),{file:f?.t});if(!r.ok)return toast('Could not open the folder in the project');
  if(copy&&f){try{await navigator.clipboard.writeText(f.t)}catch{prompt('Folder opened. Copy the path with Ctrl+C',f.t);return}toast('Path copied. Not sent to the client.')}
 }catch{toast('Could not open the folder or copy the path')}
}
$('#folderOpen').onclick=()=>openFolder(false);$('#deliver').onclick=()=>openFolder(true);
function saveLayout(){localStorage.layout=JSON.stringify(layout)}
for(const [id,title] of [['tdp','Progress'],['vs','Deliverables'],['process','Work log']]){
 const panel=$('#'+id),head=panel.querySelector('h2'),label=el('label'),check=el('input');check.type='checkbox';
 label.append(check,title);$('#panels').append(label);
 const fold=btn('',()=>{layout[id+'Fold']=!layout[id+'Fold'];apply()}),hide=btn('×',()=>{layout[id+'Hide']=true;apply()});
 hide.title='Hide '+title+' · Show again in Settings';fold.title='Collapse or expand '+title;
 head.prepend(fold);head.append(hide);
 function apply(){
   panel.classList.toggle('fold',!!layout[id+'Fold']);panel.classList.toggle('off',!!layout[id+'Hide']);
   check.checked=!layout[id+'Hide'];fold.textContent=layout[id+'Fold']?'›':'⌄';saveLayout()
 }
 check.onchange=()=>{layout[id+'Hide']=!check.checked;layout[id+'Fold']=false;apply();if(check.checked){hienMan(true);layout.hideRight=false;saveLayout()}};
 apply()
}
const floating=$('#trochuyen'),handle=$('#handle'),split=$('#split');
function fit(){
 if(!document.body.classList.contains('full'))return;
 const w=Math.min(innerWidth,Math.max(360,layout.w||460)),h=Math.min(innerHeight,Math.max(380,layout.h||520));
 for(const [key,value] of Object.entries({width:w,height:h,left:Math.max(0,Math.min(innerWidth-w,layout.x??20)),top:Math.max(0,Math.min(innerHeight-h,layout.y??80))}))floating.style[key]=value+'px'
}
function toggleFull(){
 const full=document.body.classList.toggle('full');
 $('#full').innerHTML=icon(full?'unfull':'full')+(full?'Exit full screen':'Full screen');$('#full').title=full?'Exit full screen':'Full screen';$('#full').setAttribute('aria-label',$('#full').title);$('#full').classList.toggle('dang',full);
 if(full){hienMan(true);fit()}else{floating.removeAttribute('style');floating.classList.remove('small');$('#mini').textContent='Minimize';hienMan(!layout.hideRight)}
}
$('#full').onclick=toggleFull;
$('#mini').onclick=()=>{$('#mini').textContent=floating.classList.toggle('small')?'Open chat':'Minimize';fit()};
window.addEventListener('resize',fit);
new ResizeObserver(()=>{
 if(!document.body.classList.contains('full')||floating.classList.contains('small'))return;
 layout.w=floating.offsetWidth;layout.h=floating.offsetHeight;fit();saveLayout()
}).observe(floating);
function drag(node,start){
 let move;
 node.onpointerdown=e=>{if(e.button||e.target.closest('button'))return;move=start(e);node.setPointerCapture(e.pointerId)};
 node.onpointermove=e=>{if(node.hasPointerCapture(e.pointerId))move(e)};
 node.onlostpointercapture=saveLayout
}
drag(handle,e=>{const x=e.clientX-floating.offsetLeft,y=e.clientY-floating.offsetTop;return p=>{layout.x=p.clientX-x;layout.y=p.clientY-y;fit()}});
function sizeProcess(){man.style.setProperty('--process',(layout.processHeight||100)+'px')}
drag(split,e=>{const h=$('#process').offsetHeight;return p=>{layout.processHeight=Math.max(68,Math.min(man.clientHeight*.45,h+e.clientY-p.clientY));sizeProcess()}});
sizeProcess();split.ondblclick=()=>{layout.processHeight=100;sizeProcess();saveLayout()};
loadMachine();

