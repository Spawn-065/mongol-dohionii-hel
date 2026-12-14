const words='САЙН БАЙНА УУ БАЯРЛАЛАА МОНГОЛ МОНГОЛЫН БАЙНГА САЙХАН ӨГЛӨӨ ӨДӨР ОРОЙ ШӨНӨ МЭНД ТАНД ТА ЧИ БИ МИНИЙ НАМАЙГ НАДАД ТАНЫ ЧИНИЙ БИД БИДНИЙ ТЭР ЭНЭ ТЭД ЮУ ЯАЖ ХААНА ХЭЗЭЭ ЯМАР ХЭН ЯАГААД ХЭД ХЭР ВЭ БЭ БОЛ БОЛНО БОЛОХГҮЙ ТИЙМ ҮГҮЙ ЗА ЗҮГЭЭР ЗӨВ БУРУУ УУЧЛААРАЙ БАЯРТАЙ ДАРАА УУЛЗЪЯ АМРААРАЙ ХҮСЬЕ ХҮРГЭЕ ТАЛАРХАЖ ХАЙРТАЙ САНАЖ ОЙЛГОЛОО ОЙЛГОСОНГҮЙ ДАВТАНА ТУСЛААРАЙ ХЭРЭГТЭЙ УС ХООЛ ЦАЙ СҮҮ ТАЛХ ИДЭХ УУХ ЭМЧ ЭМНЭЛЭГ ӨВДӨЖ ГЭР СУРГУУЛЬ ХИЧЭЭЛ БАГШ СУРАГЧ ОЮУТАН АНГИ АЖИЛ НОМ ҮЗЭГ БИЧИХ УНШИХ СУРАХ ДОХИО ДОХИОНЫ ХЭЛ ХЭЛНИЙ ҮСЭГ ҮГ ӨГҮҮЛБЭР НЭР ГЭДЭГ НАЙЗ ЭЭЖ ААВ АХ ЭГЧ ДҮҮ ХҮҮХЭД ХҮН ХОТ УЛС УЛААНБААТАР ӨНӨӨДӨР МАРГААШ ӨЧИГДӨР ОДОО ЦАГ МИНУТ НЭГ ХОЁР ГУРАВ ДӨРӨВ ТАВ ЗУРГАА ДОЛОО НАЙМ ЕС АРАВ ИРНЭ ЯВНА ОЧНО ХҮЛЭЭГЭЭРЭЙ СУУГААРАЙ ОРООРОЙ ӨГӨӨЧ БОЛОХ БАЙХ БАЙГАА ЮМ НЬ Л БАС МАШ ИХ БАГА'.split(' ')
function distance(a,b){
 let r=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=0;i<a.length;i++){
  let next=[i+1]
  for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,r[j+1]+1,r[j]+Number(a[i]!==b[j])))
  r=next
 }
 return r[b.length]
}
export function suggest(text){
 const matches=[...text.matchAll(/[А-ЯЁӨҮ]+/giu)],list=[]
 for(const {0:raw,index} of matches.reverse()){
  const token=raw.toUpperCase(),end=index+raw.length
  if(token.length<2||words.includes(token))continue
  const options=[...new Set(words)].map(w=>[w,distance(token,w)])
   .filter(([w,d])=>d<=(token.length>=6?2:1)||(end===text.length&&w.startsWith(token)))
   .sort((a,b)=>a[1]-b[1]||Number(b[0].startsWith(token))-Number(a[0].startsWith(token)))
  for(const [word] of options.slice(0,3)){
   const w=raw===token?word:raw[0]===token[0]?word[0]+word.slice(1).toLowerCase():word.toLowerCase()
   list.push({raw,w,value:text.slice(0,index)+w+text.slice(end)})
  }
  if(list.length)break
 }
 return list
}
