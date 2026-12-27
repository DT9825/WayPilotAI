import {distance} from '@turf/distance'
import {bearing} from '@turf/bearing'
import {distText,minute,travelLabel,type XY,type Leg,type Post,type Route,type Place,type EventData} from './model'
export const meters=(a:XY,b:XY)=>distance(a,b,{units:'meters'})
export const compass=(from:XY,to:XY)=>['北','东北','东','东南','南','西南','西','西北'][Math.round((bearing(from,to)+360)/45)%8]
export function coord(v:unknown):XY|undefined{
 const pair=typeof v==='string'?v.split(','):v
 if(!Array.isArray(pair)||pair.length!==2||pair.some(x=>x==null||String(x).trim()===''))return
 const [x,y]=pair.map(Number)
 if(x>0&&x<=180&&y>0&&y<=90)return [+x.toFixed(6),+y.toFixed(6)]
}
export function leg(from:Place,to:Place,source:string,data:any,maxDist=15000):Leg{
 const raw=data?.route?.paths?.[0]??data?.data?.paths?.[0],path:XY[]=[]
 let reason=''
 const val=(v:any)=>v!==''&&v!=null&&Number.isFinite(+v)&&+v>=0?+v:null
 const s=val(raw?.duration),m=val(raw?.distance)
 if(Array.isArray(raw?.steps))for(const step of raw.steps){
  if(!step.polyline){reason='分段折线缺失';continue}
  for(const [idx,p] of String(step.polyline).split(';').entries()){
   const xy=coord(p)
   if(!xy){reason='折线坐标异常';continue}
   const gap=path.length?meters(path.at(-1)!,xy):1
   if(!idx&&gap>60||gap>1200)reason='折线不连续'
   if(gap>0)path.push(xy)
  }
 }
 const tol=maxDist>15000?220:120
 if(path.length<2||s===null||m===null)reason='缺少路线或耗时数据'
 else if(meters(path[0],from.xy)>tol||meters(path.at(-1)!,to.xy)>tol)reason='端点偏离超过 '+tol+' 米'
 else if(m>maxDist||path.length>3000||!m||!s)reason='路程或耗时超出合理范围'
 return {from:from.id,to:to.id,time:Date.now(),source,s,m,path:path.slice(0,3000),reason,status:!reason?'valid':path.length<2?'missing':'review'}
}
function sample(path:XY[]){
 const points=[path[0]]
 let left=5
 for(let i=1;i<path.length&&points.length<3200;i++){
 const a=path[i-1],b=path[i],d=meters(a,b)
 while(left<=d&&points.length<3200){
 points.push([a[0]+(b[0]-a[0])*left/d,a[1]+(b[1]-a[1])*left/d])
 left+=5
 }
 left-=d
 }
 return points
}
export function divergence(direct:XY[],wrong:XY[]){
 if(direct.length<2||wrong.length<2)return
 const a=sample(direct),b=sample(wrong)
 let cursor=0,apart=0,common=-1
 for(let i=0;i<a.length;i++){
 let nearest=Infinity,index=cursor
 for(let j=cursor;j<Math.min(cursor+10,b.length);j++){
 const m=meters(a[i],b[j])
 if(m<nearest){nearest=m;index=j}
 }
 if(nearest<=15){
 cursor=index;apart=0;common=i
 }else if(++apart>=7){
 // If one path has only ended there is no evidence of a wrong turn.
 if(cursor+3>=b.length)return
 const k=Math.max(0,common-4)
 const direction=bearing(a[k],a[Math.max(0,k-3)]??a[0])
 return {split:a[k],facing:k<3?'面向出站人流':'面向'+['北','东北','东','东南','南','西南','西','西北'][Math.round((direction+360)/45)%8]+'侧来人'}
 }
 }
}
export function assess(origin:Place,direct:Leg,wrong?:Place,via?:Leg,fix?:Leg,blocked=false):Route{
 const r:Route={origin,direct,wrong,via,fix,extra:null,extraM:null,reason:'',blocked}
 if(!wrong)r.reason='未找到有依据的误到门，仅保留直达路线'
 else if(blocked) r.reason='纠正段可能穿越禁行区，已剔除代价'
 else if([direct,via,fix].some(l=>l?.status!=='valid'||l.s==null))r.reason=[direct,via,fix].find(l=>l?.reason)?.reason||'三段路线不完整'
 else{
 const extra=via!.s!+fix!.s!-direct.s!
 if(extra<0)r.reason='绕行差值为负，请核对通行条件'
 else{
 r.extra=extra
 if(direct.m!=null&&via!.m!=null&&fix!.m!=null)r.extraM=Math.max(0,via!.m+fix!.m-direct.m)
 }
 }
 if(direct.status==='valid'&&via?.status==='valid'){
 const fork=divergence(direct.path,via.path)
 if(fork)Object.assign(r,fork)
 else r.reason+=(r.reason?' · ':'')+'直达极近或未出现持续分岔，无需额外部署引导岗'
 }
 return r
}
export function buildInsights(e:EventData):string[]{
 const notes:string[]=[]
 const modeName=travelLabel[e.travel||'walk']
 if(e.gate&&e.wrong&&e.mode!=='fixture'){
 const gap=Math.round(meters(e.gate.xy,e.wrong.xy)),dir=compass(e.gate.xy,e.wrong.xy)
 const isDefault=/默认|导航引导/.test(e.wrong.source+e.wrong.name)
 notes.push((isDefault?'高德默认落点陷阱：搜索场地全称默认导航易落至「':'入口空间歧义：易误入入口「')+e.wrong.name+'」（位于指定入口'+dir+'侧约 '+gap+' 米），首次到访者若未提前拦截极易走反。')
 }else if(e.mode==='fixture'){
 notes.push('空间风险摘要：海岚大学东门非比赛入口，地铁 A 口与南北公交来客在进入校园前均存在走错入口的高耗时折返风险。')
 }
 const ranked=[...e.routes].filter(r=>r.split&&r.extra!=null&&r.extra>0).sort((a,b)=>(b.extra??0)-(a.extra??0))
 if(ranked[0]){
 const top=ranked[0],post=e.posts.find(p=>p.origins.includes(top.origin.id))
 notes.push('头号迷路高危来路：从「'+top.origin.name+'」'+modeName+'出发若误到'+e.wrong?.name+'再折返，将多耗费 +'+minute(top.extra)+(top.extraM?'（多绕 '+distText(top.extraM)+'）':'')+(post?'；系统已在分岔前布设 '+post.id+'（'+post.facing+'）提前拦截。':'。'))
 }
 const easy=e.routes.filter(r=>!r.split&&r.direct.m!=null&&r.direct.m<150)
 if(easy.length)notes.push('免设岗直达判定：「'+easy.map(r=>r.origin.name).join('、')+'」距指定入口不足 '+Math.max(...easy.map(r=>Math.round(r.direct.m||0)))+' 米，出站即见入口，系统自动省去人岗以节约资源。')
 if(e.facts.restriction)notes.push('临时交通调整研判：'+e.facts.restriction+'（仅影响对应单向/时段，切勿误判为整站关闭）。')
 if(e.gate&&e.mode!=='fixture')notes.push('多方式到场建议：当前按「'+modeName+'」规划分岔点；自驾或网约车来宾请务必定位至「'+e.gate.name+'」，避免按校名默认落客。')
 return notes.slice(0,4)
}
export function candidates(routes:Route[]){
 const posts:Post[]=[]
 let people=0,signs=0
 for(const r of routes){
 if(!r.split||posts.length>=6)continue
 const xy=r.split
 const nearby=posts.find(p=>p.facing===r.facing&&meters(xy,p.xy)<=10&&p.facing!=='面向出站人流')
 if(nearby){nearby.origins.push(r.origin.id);continue}
 const sign=r.origin.kind==='parking'||(r.origin.kind==='bus'&&r.extra!==null&&r.extra<300&&routes.length>1&&people>0)
 const id=sign?'S'+(++signs):'P'+(++people)
 posts.push({id,name:r.origin.name+(meters(xy,r.origin.xy)<12?' · 出站口':' · 分岔前'),xy,origins:[r.origin.id],facing:r.facing||'面向来人',rule:'normal',verified:false})
 }
 return posts
}

