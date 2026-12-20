const {execFile}=require('child_process');
const os=require('os');
const script=String.raw`
[Console]::OutputEncoding=[Text.Encoding]::UTF8

$gpu=@{}
(Get-Counter '\GPU Process Memory(*)\Dedicated Usage' -ErrorAction SilentlyContinue).CounterSamples | ForEach-Object {
 if($_.InstanceName -match 'pid_(\d+)' -and $_.CookedValue -gt 0){$gpu[$Matches[1]]+=$_.CookedValue}
}
$used=$null;$total=$null
if(Get-Command nvidia-smi -ErrorAction SilentlyContinue){
 nvidia-smi --query-gpu=memory.used,memory.total --format=csv,noheader,nounits | ForEach-Object {
 if($_ -match '^(\d+),\s*(\d+)'){$used+=[long]$Matches[1]*1MB;$total+=[long]$Matches[2]*1MB}
 }
}
$processes=Get-CimInstance Win32_Process -ErrorAction SilentlyContinue
if(!$processes){$processes=Get-Process|Select-Object Name,@{n='ProcessId';e={$_.Id}},@{n='WorkingSetSize';e={$_.WorkingSet64}}}
$list=@($processes | ForEach-Object {
 $cmd=([string]$_.CommandLine) -replace '(?i)(token|secret|password|api[-_]?key|bearer)[ =:"]+\S+','$1 ***'
 @{pid=$_.ProcessId;parent=$_.ParentProcessId;name=$_.Name;ram=$_.WorkingSetSize;gpu=$gpu[[string]$_.ProcessId];cmd=$cmd.Substring(0,[Math]::Min(130,$cmd.Length))}
})
@{list=$list;gpu=$used;vram=$total}|ConvertTo-Json -Depth 4 -Compress
`;
let cache, pending;
module.exports=function sample(roots){
 if(cache && Date.now()-cache.ts<9500)return Promise.resolve(cache);
 if(pending)return pending;
 const start=Date.now();
 pending=new Promise(resolve=>execFile('powershell',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:18000,maxBuffer:4e6},(err,out)=>{
   try{
     if(err)throw err;
     const data=JSON.parse(out),index=new Map(data.list.map(x=>[x.pid,x])),projects={};
     for(const x of data.list){
       const seen=new Set();
       for(let y=x;y&&!seen.has(y.pid);y=index.get(y.parent)){
         seen.add(y.pid);
         if(!roots[y.pid])continue;
         x.project=roots[y.pid];
         const p=projects[x.project]??={ram:0,gpu:0};
         p.ram+=x.ram;p.gpu+=x.gpu||0;break;
       }
     }
     data.list=data.list.filter(x=>x.gpu||x.ram>=100*1024**2||x.project||/python|comfy|blender|ffmpeg/i.test(x.name)).sort((a,b)=>b.ram-a.ram);
     cache={...data,ram:os.totalmem()-os.freemem(),total:os.totalmem(),projects,ts:Date.now(),ms:Date.now()-start};
   }catch(e){cache={ram:os.totalmem()-os.freemem(),total:os.totalmem(),ts:Date.now(),error:'Could not read system counters'};}
   resolve(cache);
 })).catch(()=>cache={ram:os.totalmem()-os.freemem(),total:os.totalmem(),ts:Date.now(),error:"Could not start PowerShell"}).finally(()=>pending=null);
 return pending;
};

