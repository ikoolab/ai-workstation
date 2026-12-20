const fs=require('fs'),path=require('path'),{randomUUID}=require('crypto');
function save(p){
 const f=path.join(p.dir,'.nhiem-vu.json'),tmp=f+'.'+randomUUID();
 fs.writeFileSync(tmp,JSON.stringify({tasks:p.tasks,alerts:p.alerts}),{flag:'wx',flush:true});
 fs.renameSync(tmp,f);
}
function init(p){
 let data={};
 try{data=JSON.parse(fs.readFileSync(path.join(p.dir,'.nhiem-vu.json'),'utf8'))}
 catch(e){if(e.code!=='ENOENT')throw e}
 p.tasks=data.tasks||[];p.alerts=data.alerts||[];
 p.current=p.tasks.findLast(t=>t.status==='run'&&!t.image&&!t.phu);
 for(const t of p.tasks)if(t.image&&t.status==='run'){
   t.status='error';alert(p,'error','The app stopped while creating a ChatGPT image.',t)
 }
 for(const t of p.tasks)if(t.phu&&t.status==='run'){
   t.status='error';t.phuChet=true;alert(p,'error','The app stopped while the side session was running. Please send that task again.',t)
 }
 for(const q of p.queue)if(!p.tasks.some(t=>t.id===q.id))create(p,q.text,q.due,q.id,q.created);
}
function create(p,text,due,id=randomUUID(),created=Date.now()){
 const t={id,title:text.trim().split(/\r?\n/)[0].slice(0,240),text,created,due:due||null,status:'queue'};
 p.tasks.push(t);save(p);return t;
}
function start(p,text,t){
 p.current=t||create(p,text);
 for(const k of ['buoc','buocLuc','ke','ke0','tdLuc','nhac','nhacLuc'])delete p.current[k];
 resolve(p,a=>a.task===p.current.id&&a.kind==='error');
 Object.assign(p.current,{status:'run',start:Date.now()});
 p.failure='';p.denied=false;p.pulse=Date.now();p.viec='';p.workers={};save(p);
}
function alert(p,kind,text,t=p.current,extra={}){
 const a={id:randomUUID(),ts:Date.now(),kind,text:kind==='permission'?String(text).slice(0,900):String(text).slice(-900),task:t?.id,title:t?.title,progress:(t?.progress||'No result recorded').slice(-400),...extra};
 if(t&&kind==='error')t.error=a.text;
 p.alerts.push(a);save(p);return a;
}
function resolve(p,test){
 const left=p.alerts.filter(a=>!test(a));
 if(left.length!==p.alerts.length){p.alerts=left;save(p)}
}
// "✅ Xem mã (~2p) | 🔄 Sửa (~10p, 40%) | ⬜ Kiểm (~5p)" -> trọng số theo phút, phần trăm của bước đang làm
function doBuoc(d){
 const b=d.map(x=>{
  const trong=/\(([^()]*)\)\s*$/.exec(x)?.[1]||'',m=/~\s*(\d+(?:[.,]\d+)?)\s*(g|p)/i.exec(trong),pc=/(\d{1,3})\s*%/.exec(trong);
  return {xong:x.startsWith('✅'),chay:x.startsWith('🔄'),w:m?Number(m[1].replace(',','.'))*(m[2].toLowerCase()==='g'?60:1):0,p:pc?Math.min(100,+pc[1])/100:null};
 });
 const co=b.filter(x=>x.w>0),tb=co.length?co.reduce((a,x)=>a+x.w,0)/co.length:1,w=x=>x.w>0?x.w:tb,tong=l=>l.reduce((a,x)=>a+w(x),0);
 let chay=b.filter(x=>x.chay);
 if(!chay.length)chay=b.filter(x=>!x.xong).slice(0,1);
 const coP=chay.filter(x=>x.p!=null);
 return {W:tong(b),D:tong(b.filter(x=>x.xong)),R:tong(chay),p:coP.length?chay.reduce((a,x)=>a+w(x)*(x.p||0),0)/tong(chay):null,phut:co.length>0};
}
function event(p,e){
 if(e.h)return;
 const t=e.task?p.tasks.find(v=>v.id===e.task):p.current;
 if(t)e.task=t.id;
 if(e.k==='tool'||e.k==='em'||e.k==='file'){
   if(t===p.current)p.pulse=Date.now();
   if(t){
     if(t.stuck){delete t.stuck;resolve(p,a=>a.kind==='stuck'&&a.task===t.id)}
     if(e.k!=='tool'){t.progress=e.t.slice(-400);save(p)}
   }
 }
 if(e.k==='em'&&!e.phu&&t){
   const d=[...e.t.matchAll(/\[\[TIEN-DO\]\](.*)/g)].pop()?.[1].split('|').map(x=>x.trim()).filter(Boolean);
   if(d?.length){
     const xong=d.filter(x=>x.startsWith('✅')).length;
     if(t.buoc?.[0]!==xong)t.buocLuc=Date.now();
     t.buoc=[xong,d.length];t.ke=doBuoc(d);t.tdLuc=Date.now();t.ke0??={luc:t.tdLuc,D:t.ke.D};save(p);
   }
 }
 if(e.k==='hoi')alert(p,'permission','Approve '+e.n+' · '+e.t,t,{req:e.id});
 if(e.k==='da')resolve(p,a=>a.req===e.id);
 if(e.k==='loi')alert(p,'error',e.t,t);
 if(e.k==='em')for(const m of e.t.matchAll(/^\s*\[(NEEDS YOU|ERROR)\][ \t]*(.+)$/gm)){
   alert(p,m[1]==='ERROR'?'error':'ask',m[2],t);
   if(t&&t===p.current&&m[1]==='ERROR')p.failure=m[2];
 }
}
function finish(p,status){
 const t=p.current;if(!t)return;
 t.status=status;t.duration=(t.duration||0)+Math.max(0,Date.now()-t.start);
 if(status==='done')t.end=Date.now();
 resolve(p,a=>a.task===t.id&&['permission','stuck','late'].includes(a.kind));
 p.current=null;p.workers={};save(p);
}
function deadline(t){
 return t?.due?'\nComputer time: '+new Date().toLocaleString('en-GB')+'. Due: '+new Date(t.due).toLocaleString('en-GB')+'. Deliver before the deadline; if you cannot, deliver what is done with what is missing and an estimate, before the deadline.':'';
}
function tick(p,now=Date.now()){
 for(const t of p.tasks){
   if(!['run','queue','pause'].includes(t.status))continue;
   if(t.due&&now>=t.due&&!t.late){
     t.late=true;alert(p,'late','Overdue · '+t.title,t);
   }
   if(t!==p.current||!p.proc||p.proc.choHen)continue; // đang chờ hẹn thì im là đúng, không báo kẹt, không nhắc
   if(now-p.pulse>600000&&!t.stuck&&p.state==='lam'){
     t.stuck=true;alert(p,'stuck','No new events for over 10 minutes. Check step '+(p.viec||'startup')+'.',t);
   }
   // lâu không cập nhật thanh tiến độ thì nhắc (tối đa 3 lần một việc)
   if(p.state==='lam'&&p.proc.claude&&p.proc.stdin.writable&&t.tdLuc&&t.buoc&&t.buoc[0]<t.buoc[1]&&(t.nhac||0)<3&&now-Math.max(t.start,t.tdLuc,t.nhacLuc||0)>480000){
     t.nhac=(t.nhac||0)+1;t.nhacLuc=now;save(p);
     p.proc.stdin.write(JSON.stringify({type:'user',message:{role:'user',content:'[Automatic app reminder, not from the user] The progress bar has not updated for over 8 minutes. Reprint [[TIEN-DO]] with all steps in their true state (current step with % done), then continue. No other reply needed.'}})+'\n');
   }
   if(t.due&&now<t.due&&!t.reminded&&t.due-now<=Math.min(600000,(t.due-t.created)/5)&&p.proc.claude&&p.proc.stdin.writable){
     t.reminded=true;save(p);
     p.proc.stdin.write(JSON.stringify({type:'user',message:{role:'user',content:'Time is almost up. '+deadline(t)}})+'\n');
   }
 }
}
module.exports={init,create,start,event,alert,resolve,finish,deadline,tick,save};
