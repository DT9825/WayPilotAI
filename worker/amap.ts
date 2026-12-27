import {skill} from './vendor/amap.js'
import type {EventData,Place,XY,Leg} from '../domain/model'
import {coord,leg,meters,assess} from '../domain/space'
import {record,check,type Env,Problem} from './common'
type Params=Record<string,string>
const options=(ms=8500)=>({signal:AbortSignal.timeout(ms),redirect:'manual' as const})
const safe=(x:any)=>typeof x==='string'?x.slice(0,150):''
const clean=(x:string)=>x.replace(/[ \-·—（）()【】]/g,'')
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
export class Amap{
 private session?:string
 private tools?:string[]
 private counter=0
 constructor(private e:EventData,private env:Env){}
 private async rpc(method:string,params:unknown){
 const res=await fetch('https://mcp.amap.com/mcp?key='+encodeURIComponent(this.env.AMAP_WEB_KEY),{
 ...options(),method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',...(this.session?{'Mcp-Session-Id':this.session}:{})},
 body:JSON.stringify({jsonrpc:'2.0',method,params,...(method.startsWith('notifications')?{}:{id:++this.counter})})})
 check(res.ok,'MCP HTTP '+res.status)
 this.session=res.headers.get('mcp-session-id')||this.session
 const text=await res.text()
 if(method.startsWith('notifications'))return
 const payload=JSON.parse(text.split('\n').find(l=>l.startsWith('data:'))?.slice(5)||text)
 check(!payload.error&&!payload.result?.isError,'MCP 未返回可用结果')
 return payload.result
 }
 private async mcp(name:string,args:Params){
 const start=Date.now()
 try{
 if(!this.tools){
 await this.rpc('initialize',{protocolVersion:'2025-03-26',clientInfo:{name:'WayPilot',version:'1.0'},capabilities:{}})
 if(this.session)await this.rpc('notifications/initialized',{})
 this.tools=(await this.rpc('tools/list',{})).tools.map((t:any)=>t.name)
 }
 check(this.tools?.includes(name),'当前服务未提供此工具')
 const call=()=>this.rpc('tools/call',{name,arguments:args})
 const result=await call().catch(async()=>{await pause(600);return call()})
 const data=JSON.parse(result.content.find((c:any)=>c.type==='text').text)
 const list:any[]=data.pois??(data.id?[data]:[])
 record(this.e,'MCP · '+name,Object.values(args).join(' · ')+' → '+list.length+' 项 '+list.slice(0,2).map(p=>p.name).join('、'),start,list.length>0)
 return list
 }catch(err){record(this.e,'MCP · '+name,err instanceof Problem?err.message:'服务超时或格式不符，改用 Web 服务',start,false);this.tools=[];return []}
 }
 private async rest(url:string,params:Params){
 await pause(370)
 const resp=await fetch(url+'?'+new URLSearchParams(params),options())
 check(resp.ok,'地图 HTTP '+resp.status)
 const data:any=await resp.json()
 check(data.status==='1','高德服务 '+String(data.infocode??'未响应').slice(0,6))
 return data
 }
 private async places(params:Params):Promise<any[]>{
 const start=Date.now(),op=params.location?'around':'text'
 try{
 const read=()=>this.rest('https://restapi.amap.com/v5/place/'+op,{page_size:'25',show_fields:'children,navi,business',key:this.env.AMAP_WEB_KEY,...params})
 const data=await read().catch(async()=>{await pause(750);return read()})
 record(this.e,'Web · v5/place/'+op,Object.values(params).join(' · ')+' → '+data.pois.length+' 项',start)
 return data.pois
 }catch(err){record(this.e,'Web · v5/place/'+op,err instanceof Problem?err.message:'地点服务超时或格式异常',start,false);return []}
 }
 async gates(){
 const e=this.e,{campus,gate,city}=e.facts
 if(!campus){e.issue='请先补充活动场地名称与城市';return []}
 const hits=await this.mcp('maps_text_search',{keywords:campus+gate,city})
 const anchor=hits[0]?.id?(await this.mcp('maps_search_detail',{id:hits[0].id}))[0]:undefined
 const full=await this.places({keywords:campus,region:city,...(city?{city_limit:'true'}:{})})
 const target=clean(campus)
 const core=target.match(/^.*?(大学|学院|公园|中心|场馆|体育馆|展馆|校区)/)?.[0]||target
 const sub=target.match(/(?:东|西|南|北|海珠|白云|大学城|五山|番禺|珠海|深圳|昌平|闵行|紫金港|玉泉|邯郸|江湾|张江|松江|临港|仙林|鼓楼|良乡|沙河|清水河|望江)(?:校[区园]|园)/)?.[0]||''
 const sameCampus=(name:string)=>{if(!sub)return true;const other=clean(name).match(/(?:东|西|南|北|海珠|白云|大学城|五山|番禺|珠海|深圳|昌平|闵行|紫金港|玉泉|邯郸|江湾|张江|松江|临港|仙林|鼓楼|良乡|沙河|清水河|望江)(?:校[区园]|园)/)?.[0];return !other||other===sub}
 const out:Place[]=[]
 const add=(p:any,name:string,location:unknown,source:string)=>{
 const xy=coord(location)
 if(!xy||!sameCampus(name)||out.some(g=>meters(g.xy,xy)<5))return
 out.push({id:safe(p.id)||'g'+out.length,xy,name,address:[safe(p.adname),safe(p.address)].join(' '),kind:'gate',source})
 }
 const top=full.find(p=>clean(p.name)===target)??full[0]??anchor
 if(top?.location)e.amend=top.location
 const named=(p:any)=>clean(p.name||'').includes(core)&&sameCampus(p.name||'')&&!/^1203/.test(safe(p.typecode))&&/(门|[出入]口|通道|门岗|门广场|门牌坊)[)）]?$/.test(p.name)&&!/停车场|车库|公寓|宿舍|地铁|公交站|银行|\d+栋/.test(p.name)
 const candidates=[...full,...full.slice(0,3).flatMap(p=>p.children||[]),...hits,anchor].filter(Boolean)
 if(gate)candidates.push(...await this.places({keywords:campus+' '+gate,region:city}))
 if(e.facts.wrong)candidates.push(...await this.places({keywords:campus+' '+e.facts.wrong,region:city}))
 for(const p of candidates.filter(named))add(p,p.name,p.location,/牌坊|广场/.test(p.name)?'门旁地标 · 待核':'高德门址')
 for(const p of full.slice(0,4)){
 if(!clean(p.name).includes(core)||clean(p.name).length>target.length+7)continue
 add(p,p.name+' · 导航入口',p.navi?.entr_location,'高德导航引导点 · 门名待核')
 }
 if(top?.location){
 const nearby=await this.places({location:top.location,radius:'1600',keywords:core+' 出入口'})
 for(const p of nearby.filter(named))add(p,p.name,p.location,'高德周边门址')
 for(const p of nearby.filter(p=>clean(p.name).includes(core)&&/停车场.*(入口|出口)/.test(p.name)).slice(0,3))add(p,p.name,p.location,'车场出入口 · 行人权限待核')
 }
 return out.slice(0,12)
 }
 async survey(){
 const e=this.e,g=e.gate!,location=g.xy.join(',')
 const found=await this.mcp('maps_around_search',{location,radius:'1800',keywords:'地铁站|公交站'})
 const ids=new Set(found.map(x=>x.id))
 const places:Place[]=[]
 for(const [types,kind,radius] of [['150500','metro','3000'],['150700','bus','1800'],['150900','parking','800']] as const){
 const data=await this.places({location,radius,types,sortrule:'distance'})
 const push=(p:any)=>{
 const xy=coord(p.location)
 if(!xy||!p.id||meters(g.xy,xy)<12||places.some(i=>i.id===p.id))return
 places.push({xy,name:safe(p.name),id:safe(p.id),address:safe(p.address),kind,source:ids.has(p.id)?'MCP + 高德 Web':'高德 Web'})
 }
 for(const p of data){
 if(kind==='metro'&&!/口|出入/.test(p.name))continue
 if(kind==='parking'&&!/停车场/.test(p.name))continue
 push(p)
 }
 if(kind==='metro'&&!places.some(p=>p.kind==='metro'))for(const p of data.slice(0,3))push(p)
 }
 const picks:Place[]=[]
 function pick(p?:Place){if(p&&!picks.includes(p)&&picks.length<5)picks.push(p)}
 const base=(s:string)=>clean(s).replace(/地铁站?|公交站?|站$|停车场/g,'')
 for(const stop of e.stops){const n=base(stop);if(n)pick(places.find(p=>base(p.name).includes(n)))}
 for(const kind of ['metro','bus','parking'])pick(places.find(p=>p.kind===kind))
 for(const p of [...places].sort((a,b)=>meters(a.xy,g.xy)-meters(b.xy,g.xy)))pick(p)
 e.options=places;e.origins=picks
 if(!picks.length)e.issue='未发现附近有效站点，可在地图上补充起点'
 }
 private async walk(from:Place,to:Place):Promise<Leg>{
 const start=Date.now(),params={origin:from.xy.join(','),destination:to.xy.join(',')}
 const refs=from.name+' → '+to.name,provider='Skill · walkingRoute'
 let error=''
 const client=skill(()=>this.env.AMAP_WEB_KEY,{get:async(url:string,{params}:{params:Params})=>{
 try{return {data:await this.rest(url,params)}}catch(err){error=err instanceof Problem?err.message:'步行请求超时';throw err}
 }},{log:()=>{},error:()=>{}})
 const data=await client.walkingRoute(params)
 let result=leg(from,to,provider,data)
 record(this.e,provider,refs+' · '+(error||result.reason||result.s+' 秒 / '+result.m+' 米 · '+result.path.length+' 点'),start,result.status==='valid')
 if(result.status==='missing'){
 await pause(850)
 const t=Date.now(),source='Web · v3/direction/walking'
 try{result=leg(from,to,source,await this.rest('https://restapi.amap.com/v3/direction/walking',{...params,key:this.env.AMAP_WEB_KEY}))
 record(this.e,source,refs+' · '+(result.reason||result.s+' 秒'),t,result.status==='valid')
 }catch{record(this.e,source,refs+' · 补查失败',t,false)}
 }
 return result
 }
 async nextRoute(){
 const e=this.e,g=e.gate!,w=e.wrong
 const o=e.origins.find(p=>!e.routes.some(r=>r.origin.id===p.id))
 if(!o)return
 const direct=await this.walk(o,g)
 let via,fix
 if(w){
 via=await this.walk(o,w)
 fix=e.routes.find(r=>r.fix?.status==='valid')?.fix??await this.walk(w,g)
 }
 e.routes.push(assess(o,direct,w,via,fix,e.routes.some(r=>r.blocked)))
 }
}



