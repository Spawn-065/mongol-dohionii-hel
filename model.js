export function predict(net,p,left,centers){
 let a=[],s=1e-6,k=0
 for(let [x,y,z] of p){
  x-=p[0][0];y-=p[0][1];s=Math.max(s,Math.hypot(x,y))
  a.push(left?-x:x,y,z-p[0][2])
 }
 a=a.map(v=>v/s)
 const shape=a
 for(let n of [256,128,35]){
  let b=new Float64Array(n)
  for(let x of a)for(let j=0;j<n;j++)b[j]+=x*net[k++]
  for(let j=0;j<n;j++){b[j]+=net[k++];if(n!==35)b[j]=Math.max(0,b[j])}
  a=b
 }
 const m=Math.max(...a)
 const i=a.indexOf(m),score=1/a.reduce((t,v)=>t+Math.exp(v-m),0)
 let best=Infinity,own=Infinity
 for(let off=0;off<centers.length;off+=63){
  let d=0
  for(let j=0;j<63;j++)d+=(shape[j]-centers[off+j])**2
  best=Math.min(best,d)
  if(Math.floor(off/378)===i)own=Math.min(own,d)
 }
 return {i,score,shape,supported:own<=1 && own<=1.6*best+.04}
}

// Only count consecutive, stable frames. Keep a latch until release.
export class Gate{
 reset(){this.lock='';this.missing=null;this.clear()}
 clear(){this.anchor=null;this.frames=0;this.label='';this.progress=0}
 step(t,hit,hold,limit,strict){
  if(!hit){
   this.missing??=t
   if(t-this.missing>=400)this.lock=''
   this.clear()
   return this.lock?'Гараа түр доор байлгаарай':'Нэг гараа камерт харуулна уу'
  }
  this.missing=null
  if(this.lock&&(strict||hit.label===this.lock)){
   this.clear()
   return strict?'Гараа кадраас түр гаргана уу':'Давтах бол гараа түр буулгана уу'
  }
  if(!hit.supported||hit.score<limit){
   this.clear()
   return 'Гарын байрлалаа шалгана уу'
  }
  if(this.label!==hit.label||t-this.time>350||
     this.anchor.some((x,j)=>Math.abs(x-hit.shape[j])>.19)){
   this.clear();this.label=hit.label;this.anchor=hit.shape;this.start=t
  }
  this.time=t
  this.frames++
  this.progress=Math.min(1,(t-this.start)/hold,this.frames/6)
  if(this.progress===1){
   this.lock=this.label;this.clear()
   return {letter:this.lock}
  }
  return 'Дохиогоо тогтвортой барина уу'
 }
}
