import {predict} from './model.js'
const $=s=>document.querySelector(s), canvas=$('canvas'),ctx=canvas.getContext('2d'),video=$('video'),out=$('textarea'),bar=$('progress'),camera=$('#camera')
const status=t=>$('#state').textContent=t,note=t=>$('#note').textContent=t
let net,names,examples,tracker,stream,frame,prev='',since=0,last='',gone=null,history=[],time=-1
function add(t){out.value+=t;out.scrollTop=out.scrollHeight}
$('#space').onclick=()=>add(' ')
$('#del').onclick=()=>out.value=out.value.slice(0,-1)
$('#clear').onclick=()=>out.value=''
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(out.value);note('Хууллаа.')}catch{out.select();note('Бичвэрийг сонголоо. Гараар хуулна уу.')}}
$('#say').onclick=()=>{
 const synth=window.speechSynthesis,voice=synth?.getVoices().find(v=>/^mn(-|_|$)/i.test(v.lang))
 if(!voice)return note('Энэ төхөөрөмжид монгол хэлний дуу хоолой олдсонгүй.')
 const u=new SpeechSynthesisUtterance(out.value);u.voice=voice;u.lang=voice.lang;synth.cancel();synth.speak(u)
}
function draw(p){
 ctx.lineWidth=5;ctx.strokeStyle='#62efcb';ctx.fillStyle='white'
 for(let chain of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]){
 ctx.beginPath();for(let i of chain)ctx.lineTo(...p[i]);ctx.stroke()}
 for(let [x,y] of p){ctx.beginPath();ctx.arc(x,y,7,0,7);ctx.fill()}
}
function show(l,c){$('#letter').textContent=l||'–';$('#score').textContent=c?'Итгэлцэл '+Math.round(c*100)+'%':''}
function stop(){
 cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null
 camera.textContent='Камер асаах';$('#mode').textContent='Камер унтарсан';status('');canvas.width=800;canvas.height=480;show();bar.value=0;history=[];prev=last='';gone=null;time=-1
}
function sample(l,type){
 stop();$('#mode').textContent='Жишээ дүрс';status('Камер унтарсан')
 const {p,left}=examples[l], [i,c]=predict(net,p,left),letter=names[i].toUpperCase()
 let xy=[0,1].map(j=>p.map(a=>a[j])),min=xy.map(a=>Math.min(...a)),range=xy.map((a,j)=>Math.max(...a)-min[j]),s=380/Math.max(...range)
 draw(p.map(a=>min.map((m,j)=>(a[j]-m-range[j]/2)*s+[400,240][j])))
 show(letter,c);if(type)add(letter)
 document.querySelectorAll('#keys button').forEach(b=>b.classList.toggle('active',b.textContent===l.toUpperCase()))
}
function tick(){
 if(!stream)return
 try{
 if(video.readyState>=2&&time!==video.currentTime){
 time=video.currentTime
 const now=performance.now(),w=video.videoWidth,h=video.videoHeight
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 ctx.setTransform(-1,0,0,1,w,0);ctx.drawImage(video,0,0);ctx.resetTransform()
 const r=tracker.detectForVideo(canvas,now),hand=r.landmarks[0]
 let l='',c=0
 if(hand){
 const [i,score]=predict(net,hand.map(a=>[a.x*w/h,a.y,a.z*w/h]),r.handedness[0].categoryName==='Left')
 c=score;if(c>=.6)l=names[i].toUpperCase()
 draw(hand.map(a=>[a.x*w,a.y*h]))
 gone=null
 }else{gone??=now;if(now-gone>=300)last='';history=[]}
 history.push(l);if(history.length>7)history.shift()
 show(l,c)
 if(!l||history.filter(x=>x===l).length<4){prev='';bar.value=0;status(hand?'Тогтвортой барина уу':'Гараа харуулна уу')}
 else if(l===last){bar.value=1;status('Хадгаллаа · Гараа буулгана уу');prev=''}
 else{
 if(l!==prev){since=now;prev=l}
 bar.value=(now-since)/Number($('#hold').value);status('Түр барина уу…')
 if(bar.value>=1){add(l);last=l;prev=''}
 }
 }
 frame=requestAnimationFrame(tick)
 }catch(e){console.error(e);stop();status('Дүрс боловсруулахад алдаа гарлаа')}
}
camera.onclick=async()=>{
 if(stream)return stop()
 camera.disabled=true;$('#keys').inert=true;stop();status('Загвар ачаалж байна…')
 document.querySelector('.active')?.classList.remove('active')
 try{
 if(!tracker){
 const url='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
 const {HandLandmarker,FilesetResolver}=await import(url+'/vision_bundle.mjs')
 tracker=await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(url+'/wasm'),{baseOptions:{modelAssetPath:'./hand_landmarker.task'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.5})
 }
 status('Камерын зөвшөөрөл өгнө үү')
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280}},audio:false})
 video.srcObject=stream;await video.play()
 camera.textContent='Камер унтраах';$('#mode').textContent='Шууд дүрс';tick()
 }catch(e){console.error(e);stop();status(tracker?'Камер болон зөвшөөрлөө шалгана уу':'Интернэт болон MediaPipe холболтоо шалгана уу')}
 finally{camera.disabled=false;$('#keys').inert=false}
}
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream)stop()})
try{
 net=new Float32Array(await (await fetch('./net.bin')).arrayBuffer())
 names=await (await fetch('./classes.json')).json()
 examples=await (await fetch('./examples.json')).json()
 for(const l of 'абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя'){
 const b=document.createElement('button');b.textContent=l.toUpperCase();b.onclick=()=>sample(l,true);$('#keys').append(b)}
 sample('б',false);camera.disabled=false
}catch(e){status('Загварын файлуудыг шалгана уу');console.error(e)}
