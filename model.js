export function predict(net,p,left){
 let a=[],s=1e-6,k=0
 for(let [x,y,z] of p){
  x-=p[0][0];y-=p[0][1];s=Math.max(s,Math.hypot(x,y))
  a.push(left?-x:x,y,z-p[0][2])
 }
 a=a.map(v=>v/s)
 for(let n of [256,128,35]){
  let b=new Float64Array(n)
  for(let x of a)for(let j=0;j<n;j++)b[j]+=x*net[k++]
  for(let j=0;j<n;j++){b[j]+=net[k++];if(n!==35)b[j]=Math.max(0,b[j])}
  a=b
 }
 const m=Math.max(...a)
 return [a.indexOf(m),1/a.reduce((t,v)=>t+Math.exp(v-m),0)]
}
