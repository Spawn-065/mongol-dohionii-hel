const endpoint='https://dohio-ai-anatylics.natsag0119.workers.dev/' // Cloudflare Worker URL
const opened=Date.now()
let sid='',share=false,queue=Promise.resolve()
function logAction(kind,data={}){
 if(!sid)return
 const id=sid,body=JSON.stringify({id,kind,at:Date.now(),...data})
 queue=queue.then(async()=>{
  if(sid!==id)return
  const r=await fetch(endpoint,{method:'POST',body,credentials:'omit',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error()
 }).catch(()=>{if(sid===id)document.querySelector('#syncMsg').textContent='Зарим мөр илгээгдсэнгүй.'})
}
{
 const get=k=>document.getElementById(k)
 const dialog=get('consent'), name=get('alias'), stats=get('saveStats'), text=get('shareText'), prefs=get('namePrefs')
 function options(){
  get('moreStats').hidden=!stats.checked
  if(!stats.checked)text.checked=false
 }
 function label(){
  prefs.textContent=sid?'Бүртгэл зогсоох':name.value.trim()?'Нэр өөрчлөх':'Нэр оруулах'
 }
 function end(){
  sid='';share=false;stats.checked=false;options();label()
  get('syncMsg').textContent='Бүртгэл зогслоо. Өмнөх мөрүүд хадгалагдана.'
 }
 function showName(){
  stats.checked=false;options();dialog.showModal();name.focus()
 }
 stats.onchange=options
 prefs.onclick=()=>sid?end():showName()
 get('skipName').onclick=()=>{name.value='';dialog.close();label()}
 dialog.oncancel=()=>{name.value='';label()}
 get('nameForm').onsubmit=e=>{
  e.preventDefault()
  if(!name.value.trim())return name.focus()
  dialog.close()
  get('syncMsg').textContent=''
  if(stats.checked&&endpoint){
   sid=crypto.randomUUID();share=text.checked
   logAction('visit',{alias:name.value.trim(),at:opened})
  }
  label()
 }
 showName()
}
function readAloud(text){
 const permitted=share&&sid
 speak(text,()=>{if(permitted&&sid===permitted)logAction('read',{text:text.slice(0,100)})})
}
import {speak,stopVoice} from './speech.js'
import {predict,Gate} from './model.js'
import {suggest} from './words.js'
const $=s=>document.querySelector(s),id=k=>$('#'+k),canvas=id('live'),ctx=canvas.getContext('2d'),video=$('video'),out=$('textarea'),bar=$('progress'),camera=id('camera')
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
id('say').onclick=()=>readAloud(out.value)
id('listen').onclick=()=>readAloud(chosen)
id('stopVoice').onclick=stopVoice
window.addEventListener('pagehide',stopVoice)
function draw(p,ctx=canvas.getContext('2d')){
 ctx.lineWidth=5;ctx.strokeStyle='#77ccff';ctx.fillStyle='white'
 for(let chain of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]){
 ctx.beginPath();for(let i of chain)ctx.lineTo(...p[i]);ctx.stroke()}
 for(let [x,y] of p){ctx.beginPath();ctx.arc(x,y,7,0,7);ctx.fill()}
}
function show(l,c){
 id('letter').textContent=l||'–'
 id('score').textContent=c?'Оноо '+Math.round(100*c)+'%':'—'
 id('caption').textContent=l?'Танигдсан үсэг':'Хүлээж байна'
}
// Filter in image-height units. Never reuse a missing hand for recognition.
class HandFilter {
 reset(){this.last=null;this.preview=null;this.candidate='';this.sideVotes=0}
 points(p,left,t){
  if(!p){this.reset();return null}
  const dt=t-this.t
  this.t=t
  if(!this.last||dt>180||dt<=0){
   this.reset();this.left=left;this.last=p;this.prev=p;this.prev2=p;return p
  }
  if(left===this.left)this.sideVotes=0
  else if(++this.sideVotes>=3){this.left=left;this.sideVotes=0}
  const span=Math.max(.04,Math.hypot(p[0][0]-p[9][0],p[0][1]-p[9][1]))
  const q=p.map((v,i)=>{
   const median=v.map((x,j)=>{
    const a=this.prev[i][j],b=this.prev2[i][j]
    return Math.max(Math.min(a,b),Math.min(x,Math.max(a,b)))
   })
   const old=this.last[i]
   const distance=Math.hypot(median[0]-old[0],median[1]-old[1],.5*(median[2]-old[2]))/span
   const motion=Math.min(1,Math.max(0,(distance-.025)/.17))
   const alpha=1-Math.exp(-dt/(105-100*motion))
   return median.map((x,j)=>old[j]+alpha*(x-old[j]))
  })
  this.prev2=this.prev;this.prev=p;this.last=q
  return q
 }
 display(hit,limit,t){
  const label=hit?.supported&&hit.score>=limit?hit.label:''
  if(!label){
   this.candidate=''
   if(!hit||t-this.validAt>110)this.preview=null
  }else{
   if(this.candidate!==label){this.candidate=label;this.since=t}
   if(this.preview?.label===label){
    this.preview.score+=.25*(hit.score-this.preview.score);this.validAt=t
   }else if(t-this.since>=75){
    this.preview={label,score:hit.score};this.validAt=t
   }else if(t-this.validAt>110)this.preview=null
  }
  return this.preview
 }
}
const stabilizer=new HandFilter()

function stop(){
 stabilizer.reset()
 if(page==='learn')id('match').textContent='Камераа асаагаад '+chosen+' үсгийг үзүүлээрэй.';epoch++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null
 camera.textContent='Камер асаах';id('mode').textContent='Камер';status('Унтарсан')
 canvas.width=800;canvas.height=480;show();bar.value=0;gate.reset();time=-1
}
function sample(letter,type=false){
 if(!examples)return
 stopVoice();chosen=letter
 const learn=page==='learn'
 const surface=learn?id('example'):canvas
 if(learn){
  if(stream)status('Дагаад үзүүлээрэй')
  gate.reset();bar.value=0;show()
  id('selected').textContent=letter
  id('match').textContent=stream?'Үзүүлэх үсэг · '+letter:'Камераа асаагаад '+letter+' үсгийг үзүүлээрэй.'
  surface.width=800
 }else{stop();id('mode').textContent='Жишээ дохио';status('Камер унтарсан')}
 const {p,left}=examples[letter.toLowerCase()],{i,score}=predict(net,p,left,centers),l=names[i].toUpperCase()
 let xy=[0,1].map(j=>p.map(a=>a[j])),min=xy.map(a=>Math.min(...a)),range=xy.map((a,j)=>Math.max(...a)-min[j]),s=380/Math.max(...range)
 draw(p.map(a=>min.map((m,j)=>(a[j]-m-range[j]/2)*s+[400,240][j])),surface.getContext('2d'))
 if(!learn){show(l,score);id('caption').textContent='Жишээ үсэг'}
 if(type&&page==='write')edit(out.value+l)
 document.querySelectorAll('#keys button').forEach(b=>b.classList.toggle('on',b.textContent===letter))
}
for(const [k,step] of [['backLetter',-1],['forwardLetter',1]])id(k).onclick=()=>sample(abc[(abc.indexOf(chosen)+step+35)%35])
let word='',pos=0,resume=false
const tasks=[
 ['Үсэг давтах','','Санамсаргүй үсгээр дасгал хийнэ. Танихгүй үсгийнхээ жишээг хараад дахин оролдоорой.'],
 ['Танилцах','НОМИН','Шинэ найздаа өөрийгөө Номин гэж танилцуулж байна гэж төсөөлөөрэй. Нэрээ дарааллаар нь үсэглээрэй.'],
 ['Зам асуух','ХОВД','Автобусны буудал дээр очих газрынхаа нэрийг тодруулах хэрэгтэй боллоо. ХОВД гэж үсэглээрэй.'],
 ['Сургууль','МУИС','Монгол Улсын Их Сургуулийн нэрийг товчлон МУИС гэж бичдэг. Энэ дөрвөн үсгийг дарааллаар нь үзүүлээрэй.'],
 ['Номын сан','ГОВЬ','Номын санчаас «Говь» нэртэй ном асууж байна гэж төсөөлөөрэй. Номын нэрийн сүүлийн зөөлний тэмдгийг бүү мартаарай.']
]
function trail(){
 const row=id('trail');row.replaceChildren()
 for(let i=0;i<word.length;i++){
  const chip=document.createElement('span')
  chip.textContent=word[i];chip.className=i<pos?'done':i===pos?'current':''
  row.append(chip)
 }
}
function mission(index){
 const task=tasks[index];word=task[1];pos=0;gate.reset()
 id('context').textContent=task[2];id('feedback').textContent=''
 Array.from(id('choices').children).forEach((b,i)=>b.classList.toggle('on',i===index))
 id('hint').hidden=false;id('next').textContent=word?'Дахин эхлэх':'Алгасах →'
 target(word[0]||chosen);trail()
}
tasks.forEach(([name],i)=>id('choices').append(button(name,()=>mission(i))))
function target(letter){
 goal=letter||abc.replace(goal,'')[Math.floor(Math.random()*(abc.length-(goal?1:0)))]
 id('goal').textContent=goal;id('count').textContent='Зөв хариулт '+correct+' / '+total
 gate.clear();bar.value=0
}
function route(p,keep=false){
 stopVoice();id("voice").hidden=!(p==="learn"||p==="write")
 if(!keep)resume=false
 stop();page=p
 const learn=p==='learn',quiz=p==='quiz',write=p==='write'
 for(let k of ['home','about'])id(k).hidden=p!==k
 id('workspace').hidden=!(learn||quiz||write)
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.page===p))
 id('practice').hidden=!quiz;id('lesson').hidden=!learn;id('editor').hidden=!write
 id('alphabet').hidden=quiz;camera.hidden=false;id('settings').hidden=false;id('reference').hidden=!learn;id('layout').classList.toggle('learn',learn);id('missions').hidden=!quiz;id('strict').parentElement.hidden=quiz||learn;id('config').hidden=true
 id('settings').setAttribute('aria-expanded','false')
 id('title').textContent=learn?'Хурууны цагаан толгой':quiz?'Үсэг үзүүлэх дасгал':'Дохиогоор бичих'
 id('intro').textContent=learn?'Үсгээ сонгоод камераа асаана уу. Жишээг дагаж үзүүлэхдээ нэг гараа бүтнээр нь харуулаарай.':quiz?'Камераа асаагаад өгөгдсөн үсгийг үзүүлээрэй. Оролдлого бүрийн дараа гараа түр буулгана уу.':'Үсэг бүрийг бичигдтэл тогтвортой барина уу. Ижил үсгийг давтахын өмнө гараа түр буулгана уу.'
 id('keytitle').textContent=learn?'Үсэг сонгох':'Камергүй турших'
 id('help').hidden=learn
 id('try').textContent=resume?'Дасгалаа үргэлжлүүлэх →':'Энэ үсгээр дасгал хийх →'
 if(quiz){if(keep){target(goal);trail();resume=false}else mission(0);id('feedback').textContent='';status('Камераа асаана уу')}
 else if(write||learn)sample(chosen)
}
for(let b of document.querySelectorAll('[data-page]'))b.onclick=()=>route(b.dataset.page)
id('try').onclick=()=>route('quiz',resume)
id('hint').onclick=()=>{if(word&&pos===word.length)return;chosen=goal;resume=true;route('learn',true)}
id('next').onclick=()=>{if(word){mission(tasks.findIndex(x=>x[1]===word));return}target();id('feedback').textContent=''}
id('theme').onclick=()=>{id('theme').textContent=document.body.classList.toggle('dark')?'☀ Өдрийн горим':'☾ Шөнийн горим'}
id('settings').onclick=()=>{let a=id('config');a.hidden=!a.hidden;id('settings').setAttribute('aria-expanded',String(!a.hidden))}
id('config').onchange=()=>gate.clear()
function accept(l){
 if(page==='write'){edit(out.value+l);status(l+' үсэг нэмэгдлээ')}
 else if(page==='learn'){
  id('match').textContent=l===chosen?'Зөв байна! '+chosen+' үсгийг танилаа.':l+' гэж танилаа. '+chosen+' үсгийн жишээтэй харьцуулаад дахин оролдоорой.'
  status(l===chosen?'✓ Зөв · '+l:'Дахин оролдоорой')
 }
 else if(page==='quiz'){
 if(word&&pos===word.length)return
 total++
 const ok=goal===l
 id('feedback').textContent=ok?'Зөв! '+l+' үсгийг танилаа.':l+' гэж танилаа. Дахин үзүүлээрэй.'
 if(ok)correct++
 if(word){
  if(ok)pos++
  trail()
  if(pos===word.length){
   id('feedback').textContent='Амжилттай! Та '+word+' гэж үсэглэлээ.'
   id('hint').hidden=true;id('goal').textContent='✓';id('count').textContent='Зөв хариулт '+correct+' / '+total
  }else target(word[pos])
 }else target(ok?null:goal)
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
 const points=stabilizer.points(hand?.map(a=>[a.x*w/h,a.y,a.z*w/h]),(r.handedness??r.handednesses)?.[0]?.[0]?.categoryName==='Left',now)
 if(points){
 hit=predict(net,points,stabilizer.left,centers)
 hit.label=names[hit.i].toUpperCase()
 if(id('lines').checked)draw(points.map(([x,y])=>[x*h,y*h]))
 }
 const preview=stabilizer.display(hit,limit,now)
 show(preview?.label,preview?.score)
 const result=gate.step(now,hit,Number(id('hold').value),limit,page!=='write'||id('strict').checked)
 bar.value=gate.progress
 if(page==='quiz'&&word&&pos===word.length)status('Дасгал дууслаа')
 else if(result.letter){
 logAction(page,{letter:result.letter,score:hit?.label===result.letter?hit.score:null,goal:page==='quiz'?goal:page==='learn'?chosen:''})
 accept(result.letter)
 }
 else if(page==='learn'&&gate.lock)status(gate.lock===chosen?'✓ Зөв · '+chosen:'Гараа түр буулгана уу')
 else status(result)
 }
 frame=requestAnimationFrame(tick)
 }catch(e){console.error(e);stop();status('Дүрс боловсруулахад алдаа гарлаа')}
}
camera.onclick=async()=>{
 if(stream)return stop()
 if(busy||!examples)return
 stop();const token=epoch
 busy=true;camera.disabled=true;status('Загвар ачаалж байна…')
 if(page!=='learn')document.querySelector('#keys .on')?.classList.remove('on')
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
 if(page==='learn')id('match').textContent='Үзүүлэх үсэг · '+chosen;camera.textContent='Камер унтраах';id('mode').textContent='Шууд дүрс';tick()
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
