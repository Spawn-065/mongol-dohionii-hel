export default {async fetch(req,env){
 const origin='https://spawn-065.github.io'
 const headers={'Access-Control-Allow-Origin':origin}
 const reply=status=>new Response(null,{status,headers})
 if(req.method!=='POST'||req.headers.get('Origin')!==origin||!env.TOKEN||!env.SCRIPT_URL)return reply(403)
 try{
  const raw=await req.text()
  if(raw.length>1500)return reply(413)
  const x=JSON.parse(raw)
  if(!['visit','read','write','quiz','learn'].includes(x.kind)||!Number.isFinite(x.at)||!/^[-a-f0-9]{36}$/.test(x.id))return reply(400)
  const ip=req.headers.get('CF-Connecting-IP')||''
  const mask=ip.includes(':')?ip.split(':').slice(0,2).join(':')+':…':ip.replace(/\.\d+$/,'.xxx')
  const r=await fetch(env.SCRIPT_URL,{method:'POST',body:JSON.stringify({...x,token:env.TOKEN,ip:x.kind==='visit'?mask:''})})
  return reply(r.ok&&(await r.text()).trim()==='ok'?204:502)
 }catch{return reply(502)}
}}
