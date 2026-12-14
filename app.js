import {predict,Gate} from './model.js'
import {suggest} from './words.js'
const $=s=>document.querySelector(s),id=k=>$('#'+k),canvas=$('canvas'),ctx=canvas.getContext('2d'),video=$('video'),out=$('textarea'),bar=$('progress'),camera=id('camera')
const status=t=>id('state').textContent=t,note=t=>id('note').textContent=t
const abc='АБВГДЕЁЖЗИЙКЛМНОӨПРСТУҮФХЦЧШЩЪЫЬЭЮЯ',gate=new Gate(),stack=[]
let page='write',chosen='А',goal='',total=0,correct=0,net,centers,names,examples,tracker,stream,frame,time=-1,busy=false,epoch=0
const button=(text,fn)=>{let b=document.createElement('button');b.textContent=text;b.onclick=fn;return b}
function update(){
 let area=id('suggestions');area.replaceChildren()
 const options=suggest(out.value)
 if(!options.length){const hint=document.createElement('small');hint.textContent='Үгийн санал энд гарна.';area.append(hint)}
 for(const {raw,w,value} of options)area.append(button(raw+' → '+w,()=>edit(value)))
 note('')
}
function save(){stack.push(out.value);if(stack.length>80)stack.shift()}
function edit(v){if(out.value===v)return;save();out.value=v;update();out.scrollTop=out.scrollHeight}
out.onbeforeinput=save;out.oninput=update
id('undo').onclick=()=>{if(stack.length){out.value=stack.pop();update()}}
id('space').onclick=()=>{if(out.value&&!/\s$/.test(out.value))edit(out.value+' ')}
id('clear').onclick=()=>edit('')
id('del').onclick=()=>edit(out.value.slice(0,-1))
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(out.value);note('Хууллаа.')}catch{out.select();note('Бичвэрийг сонголоо. Гараар хуулна уу.')}}
$('#say').onclick=()=>{
 const synth=window.speechSynthesis,voice=synth?.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith("mn"))
 if(!voice)return note('Энэ төхөөрөмжид монгол хэлний дуу хоолой олдсонгүй.')
 const u=new SpeechSynthesisUtterance(out.value);u.voice=voice;u.lang=voice.lang;synth.cancel();synth.speak(u)
}
function draw(p){
 ctx.lineWidth=5;ctx.strokeStyle='#62efcb';ctx.fillStyle='white'
 for(let chain of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]){
 ctx.beginPath();for(let i of chain)ctx.lineTo(...p[i]);ctx.stroke()}
 for(let [x,y] of p){ctx.beginPath();ctx.arc(x,y,7,0,7);ctx.fill()}
}
function show(l,c){
 id('letter').textContent=l||'–'
 id('score').textContent=c?'Оноо '+Math.round(100*c)+'%':'—'
 id('caption').textContent=l?'Танигдсан үсэг':'Хүлээж байна'
}
function stop(){
 epoch++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null
 camera.textContent='Камер асаах';id('mode').textContent='Камер';status('Унтарсан')
 canvas.width=800;canvas.height=480;show();bar.value=0;gate.reset();time=-1
}
function sample(letter,type=false){
 if(!examples)return
 stop();chosen=letter;id('mode').textContent='Жишээ дохио';status('Камер унтарсан')
 const {p,left}=examples[letter.toLowerCase()],{i,score}=predict(net,p,left,centers),l=names[i].toUpperCase()
 let xy=[0,1].map(j=>p.map(a=>a[j])),min=xy.map(a=>Math.min(...a)),range=xy.map((a,j)=>Math.max(...a)-min[j]),s=380/Math.max(...range)
 draw(p.map(a=>min.map((m,j)=>(a[j]-m-range[j]/2)*s+[400,240][j])))
 show(l,score);id('caption').textContent='Жишээ үсэг'
 if(type&&page==='write')edit(out.value+l)
 document.querySelectorAll('#keys button').forEach(b=>b.classList.toggle('on',b.textContent===letter))
}
function target(letter){
 goal=letter||abc.replace(goal,'')[Math.floor(Math.random()*(abc.length-(goal?1:0)))]
 id('goal').textContent=goal;id('count').textContent='Зөв хариулт '+correct+' / '+total
 gate.clear();bar.value=0
}
function route(p){
 stop();page=p
 const learn=p==='learn',quiz=p==='quiz',write=p==='write'
 for(let k of ['home','about'])id(k).hidden=p!==k
 id('workspace').hidden=!(learn||quiz||write)
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.page===p))
 id('practice').hidden=!quiz;id('lesson').hidden=!learn;id('editor').hidden=!write
 id('alphabet').hidden=quiz;camera.hidden=learn;id('settings').hidden=learn;id('config').hidden=true
 id('settings').setAttribute('aria-expanded','false')
 id('title').textContent=learn?'Хурууны цагаан толгой':quiz?'Үсэг үзүүлэх дасгал':'Дохиогоор бичих'
 id('intro').textContent=learn?'Үсгээ сонгоод гарын байрлалыг дагаж үзээрэй.':quiz?'Камераа асаагаад өгөгдсөн үсгийг үзүүлээрэй. Оролдлого бүрийн дараа гараа түр буулгана уу.':'Үсэг бүрийг бичигдтэл тогтвортой барина уу. Ижил үсгийг давтахын өмнө гараа түр буулгана уу.'
 id('keytitle').textContent=learn?'Үсэг сонгох':'Камергүй турших'
 id('help').hidden=learn
 if(quiz){target(chosen);id('feedback').textContent='';status('Камераа асаана уу')}
 else if(write||learn)sample(chosen)
}
for(let b of document.querySelectorAll('[data-page]'))b.onclick=()=>route(b.dataset.page)
id('try').onclick=()=>route('quiz')
id('hint').onclick=()=>{chosen=goal;route('learn')}
id('next').onclick=()=>{target();id('feedback').textContent=''}
id('theme').onclick=()=>{id('theme').textContent=document.body.classList.toggle('dark')?'☀ Өдрийн горим':'☾ Шөнийн горим'}
id('settings').onclick=()=>{let a=id('config');a.hidden=!a.hidden;id('settings').setAttribute('aria-expanded',String(!a.hidden))}
id('config').onchange=()=>gate.clear()
function accept(l){
 if(page==='write'){edit(out.value+l);status(l+' үсэг нэмэгдлээ')}
 else if(page==='quiz'){
 total++
 const ok=goal===l
 id('feedback').textContent=ok?'Зөв! '+l+' үсгийг танилаа.':l+' гэж танилаа. Дахин үзүүлээрэй.'
 if(ok)correct++
 target(ok?null:goal)
 }
}
function tick(){
 if(!stream)return
 try{
 if(video.readyState>=2&&time!==video.currentTime){
 time=video.currentTime
 const now=performance.now(),w=video.videoWidth,h=video.videoHeight
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 ctx.setTransform(-1,0,0,1,w,0);ctx.drawImage(video,0,0);ctx.resetTransform()
 const r=tracker.detectForVideo(canvas,now),hand=r.landmarks[0],limit=Number(id('limit').value)
 let hit=null
 if(hand){
 hit=predict(net,hand.map(a=>[a.x*w/h,a.y,a.z*w/h]),(r.handedness??r.handednesses)[0][0].categoryName==='Left',centers)
 hit.label=names[hit.i].toUpperCase()
 if(id('lines').checked)draw(hand.map(a=>[a.x*w,a.y*h]))
 }
 show(hit?.supported&&hit.score>=limit?hit.label:'',hit?.score)
 const result=gate.step(now,hit,Number(id('hold').value),limit,page==='quiz'||id('strict').checked)
 bar.value=gate.progress
 if(result.letter)accept(result.letter);else status(result)
 }
 frame=requestAnimationFrame(tick)
 }catch(e){console.error(e);stop();status('Дүрс боловсруулахад алдаа гарлаа')}
}
camera.onclick=async()=>{
 if(stream)return stop()
 if(busy||!examples)return
 stop();const token=epoch
 busy=true;camera.disabled=true;status('Загвар ачаалж байна…')
 document.querySelector('#keys .on')?.classList.remove('on')
 try{
 if(!tracker){
 const url='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
 const {HandLandmarker,FilesetResolver}=await import(url+'/vision_bundle.mjs')
 tracker=await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(url+'/wasm'),{baseOptions:{modelAssetPath:'./hand_landmarker.task'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.5})
 }
 if(token!==epoch)return
 status('Камер ашиглах зөвшөөрөл өгнө үү')
 const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280}},audio:false})
 if(token!==epoch){media.getTracks().forEach(t=>t.stop());return}
 stream=media;video.srcObject=stream;await video.play()
 if(token!==epoch)return
 camera.textContent='Камер унтраах';id('mode').textContent='Шууд дүрс';tick()
 }catch(e){
 if(token!==epoch)return
 console.error(e);stop()
 status(!tracker?'MediaPipe ачаалсангүй. Холболтоо шалгана уу.':e.name==='NotAllowedError'?'Камер ашиглах зөвшөөрөл өгнө үү.':e.name==='NotFoundError'?'Камер олдсонгүй.':'Камераа шалгаад дахин оролдоно уу.')
 }finally{busy=false;camera.disabled=false}
}
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream)stop()})
async function load(f){
 const r=await fetch('./'+f);if(!r.ok)throw Error(f)
 return f.endsWith('.json')?r.json():new Float32Array(await r.arrayBuffer())
}
update()
try{
 ;[net,centers,names,examples]=await Promise.all(['net.bin','centers.bin','classes.json','examples.json'].map(load))
 if(net.length!==53795||centers.length!==13230||names.length!==35)throw Error('model')
 for(const l of abc)id('keys').append(button(l,()=>sample(l,true)))
 route(page);camera.disabled=false
}catch(e){status('Загварын файлуудыг шалгана уу');console.error(e)}
