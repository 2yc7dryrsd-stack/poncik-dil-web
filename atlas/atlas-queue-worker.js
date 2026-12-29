// Atlas-Poncik görev kuyruğu Worker
// KV binding: ATLAS_QUEUE | Secret: ATLAS_SECRET (koda yazılmaz)
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
function json(o,s=200){return new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json',...CORS}})}
function auth(req,env){const h=req.headers.get('Authorization')||'';return env.ATLAS_SECRET&&h==='Bearer '+env.ATLAS_SECRET}
async function list(env,prefix){const r=await env.ATLAS_QUEUE.list({prefix});const out=[];
 for(const k of r.keys){const v=await env.ATLAS_QUEUE.get(k.name,'json');if(v)out.push(v)}
 return out.sort((a,b)=>a.createdAt-b.createdAt)}
export default{async fetch(req,env){
 const url=new URL(req.url);
 if(req.method==='OPTIONS')return new Response(null,{headers:CORS});
 if(url.pathname==='/health')return json({ok:true,kv:Boolean(env.ATLAS_QUEUE),secret:Boolean(env.ATLAS_SECRET)});
 if(!auth(req,env))return json({ok:false,error:'yetkisiz'},401);
 if(!env.ATLAS_QUEUE)return json({ok:false,error:'ATLAS_QUEUE KV yok'},500);
 // Atlas -> görev yaz
 if(url.pathname==='/tasks'&&req.method==='POST'){
  const b=await req.json().catch(()=>({}));
  const text=String(b.text||'').trim();if(!text)return json({ok:false,error:'text boş'},400);
  const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const task={id,text,status:'pending',createdAt:Date.now()};
  await env.ATLAS_QUEUE.put('task:'+id,JSON.stringify(task));
  return json({ok:true,task});
 }
 // Poncik -> bekleyen görevleri oku
 if(url.pathname==='/tasks'&&req.method==='GET'){
  const all=await list(env,'task:');
  return json({ok:true,tasks:all.filter(t=>t.status==='pending')});
 }
 // Poncik -> cevap yaz / görev kapat
 if(url.pathname==='/reply'&&req.method==='POST'){
  const b=await req.json().catch(()=>({}));
  const id=String(b.id||''),text=String(b.text||'').trim();
  if(!id||!text)return json({ok:false,error:'id/text gerekli'},400);
  const task=await env.ATLAS_QUEUE.get('task:'+id,'json');
  if(task){task.status='done';task.reply=text;task.doneAt=Date.now();
   await env.ATLAS_QUEUE.put('task:'+id,JSON.stringify(task));}
  await env.ATLAS_QUEUE.put('reply:'+id,JSON.stringify({id,text,createdAt:Date.now(),heard:false}));
  return json({ok:true});
 }
 // Atlas -> okunmamış cevaplar
 if(url.pathname==='/replies'&&req.method==='GET'){
  const all=await list(env,'reply:');
  return json({ok:true,replies:all.filter(r=>!r.heard)});
 }
 // Atlas -> cevap duyuldu
 if(url.pathname==='/replies/heard'&&req.method==='POST'){
  const b=await req.json().catch(()=>({}));
  for(const id of (b.ids||[])){
   const r=await env.ATLAS_QUEUE.get('reply:'+id,'json');
   if(r){r.heard=true;await env.ATLAS_QUEUE.put('reply:'+id,JSON.stringify(r),
    {expirationTtl:86400});}
  }
  return json({ok:true});
 }
 return json({ok:false,error:'bulunamadı'},404);
}};
