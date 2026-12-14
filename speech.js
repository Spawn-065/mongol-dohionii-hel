const el=k=>document.getElementById(k)
const info=t=>el('voiceInfo').textContent=t
export const normalize=text=>text.toLowerCase().normalize('NFC').replace(/[.,!?…:;“”"«»–—-]/g,' ').replace(/\s+/g,' ').trim()
export function tokenize(text,vocab){
 const ids=[0]
 for(const c of text.replaceAll('щ','ш')){
  if(!Object.hasOwn(vocab,c))throw Error('Үсэг танигдсангүй. Тоог үгээр бичнэ үү.')
  ids.push(vocab[c],0)
 }
 return BigInt64Array.from(ids,BigInt)
}
let ctx,source,version=0,manifest,pending,session
function finish(){el('stopVoice').hidden=true;el('say').disabled=false;el('listen').disabled=false}
export function stopVoice(){
 version++
 if(source){source.onended=null;source.stop();source=null}
 window.speechSynthesis?.cancel()
 finish();info('')
}
async function file(name){
 const resp=await fetch('./audio/'+name)
 if(!resp.ok)throw Error('Дууны файл олдсонгүй. GitHub Actions ажилласан эсэхийг шалгана уу.')
 return resp
}
async function engine(){
 const base='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/'
 const ort=await import(base+'ort.wasm.min.mjs')
 ort.env.wasm.wasmPaths=base;ort.env.wasm.numThreads=1
 const model=await ort.InferenceSession.create('./audio/speech.onnx',{executionProviders:['wasm']})
 return {ort,model}
}
export async function speak(text,onDone){
 stopVoice()
 const token=version,key=normalize(text)
 if(!key)return info('Эхлээд бичвэрээ оруулна уу.')
 const speed=Number(el('speed').value)
 el('stopVoice').hidden=false;el('say').disabled=true;el('listen').disabled=true
 const done=()=>{if(token===version){source=null;finish();info('Уншиж дууслаа.');onDone?.()}}
 try{
  const Audio=window.AudioContext||window.webkitAudioContext
  if(Audio){ctx??=new Audio();await ctx.resume()}
  if(token!==version)return
  info('Дууг бэлдэж байна…')
  try{manifest??=await (await file('index.json')).json()}catch{}
  if(token!==version)return
  const clip=manifest?.clips?.[key]
  const voice=window.speechSynthesis?.getVoices().find(v=>v.localService&&/^mn(-|_|$)/i.test(v.lang))
  let buffer
  if(ctx&&Number.isInteger(clip)){
   buffer=await ctx.decodeAudioData(await (await file(clip+'.wav')).arrayBuffer())
  }else if(voice){
   const u=new SpeechSynthesisUtterance(text)
   u.lang=voice.lang;u.voice=voice;u.rate=speed;u.onend=done
   u.onerror=()=>{if(token===version){finish();info('Уншихад алдаа гарлаа.')}}
   info('Төхөөрөмжийн хоолойгоор уншиж байна…')
   window.speechSynthesis.speak(u);return
  }else if(ctx&&manifest?.model){
   if(key.length>100)throw Error('Нэг удаад 100 хүртэл тэмдэгт оруулна уу.')
   const ids=tokenize(key,manifest.vocab)
   if(!session&&!pending&&!window.confirm('Монгол дууны загвар болон санг татах уу? Ойролцоогоор 160 МБ. Бичвэр таны төхөөрөмж дээр боловсруулагдана.'))return stopVoice()
   info('Монгол хоолойн загварыг бэлдэж байна…')
   pending??=engine().catch(e=>{pending=null;throw e})
   session=await pending
   if(token!==version)return
   const {model,ort}=session
   const result=await model.run({ids:new ort.Tensor('int64',ids,[1,ids.length])})
   const samples=result.wave.data
   buffer=ctx.createBuffer(1,samples.length,manifest.rate);buffer.copyToChannel(samples,0)
  }else throw Error(manifest?'Энэ бичвэрт бэлэн дуу байхгүй. «Сайн байна уу» гэж туршаарай.':'Монгол хоолой олдсонгүй. GitHub Actions дээр дууг үүсгэнэ үү.')
  if(token!==version)return
  source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=speed
  source.connect(ctx.destination);source.onended=done;source.start()
  info('Монгол хоолойгоор уншиж байна…')
 }catch(e){
  if(token===version){finish();info(/[А-ЯӨҮ]/.test(e.message)?e.message:'Дуу ачаалж чадсангүй. Холболт болон төхөөрөмжийн санах ойг шалгана уу.')}
 }
}
