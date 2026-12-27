import {useEffect,useRef,useState} from 'react'
import {ArrowUp,Bus,CarFront,Crosshair,Layers,MapPin,Minus,Plus,TramFront,X} from 'lucide-react'
import {distText,minute,postRole,selected,travelLabel,type View,type XY} from '../domain/model'
import {coord,meters} from '../domain/space'
import {Badge} from './shared'
declare global {interface Window{AMap:any;_AMapSecurityConfig:{serviceHost:string}}}
let loading:Promise<any>|undefined
function load(key:string){
 if(window.AMap?.Map)return Promise.resolve(window.AMap)
 if(!loading)loading=new Promise((resolve,reject)=>{
 window._AMapSecurityConfig={serviceHost:location.origin+'/_AMapService'}
 const script=document.createElement('script')
 script.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(key)
 script.onload=()=>window.AMap?.Map?resolve(window.AMap):reject()
 script.onerror=reject;document.head.appendChild(script)
 setTimeout(reject,14000)
 })
 return loading
}
const blue='#1368ef',orange='#ec572e'
type Props={e?:View,tab:number,mapKey:string,focus:string,select:(s:string)=>void,onPick?:(p:XY)=>void,cancel:()=>void,highlight?:XY[],folded:boolean}
type Mark={xy:XY,kind:string,label:string,id?:string,note?:string,noteSub?:string}
type Line={path:XY[],color:string,dash:boolean,active:boolean}
function pickCleanPoint(path:XY[],avoid:XY[],ratios=[0.52,0.36,0.68,0.25,0.76]):XY|undefined{
 if(!path.length)return
 for(const r of ratios){
  const pt=path[Math.min(path.length-1,Math.max(0,Math.floor(path.length*r)))]
  if(!avoid.some(xy=>meters(xy,pt)<230))return pt
 }
 return path[Math.floor(path.length*0.5)]
}
function overlays({e,focus,tab,highlight}:Props,details:boolean,showLabels:boolean){
 const marks:Mark[]=[],lines:Line[]=[]
 if(!e)return {marks,lines}
 const plan=selected(e),post=e.posts.find(p=>p.id===focus)
 const hasFocus=post||e.origins.some(o=>o.id===focus)
 if(tab===1&&(e.phase==='choose'||highlight)){
 e.gates.forEach((g,i)=>marks.push({xy:g.xy,kind:'candidate',label:''+(i+1),id:'gate:'+i,note:g.name}))
 highlight?.forEach((p,i)=>p&&marks.push({xy:p,kind:i?'wrong':'gate',label:i?'误到点':'指定入口'}))
 return {marks,lines}
 }
 const avoidXY:XY[]=[...(e.gate?[e.gate.xy]:[]),...(e.wrong?[e.wrong.xy]:[]),...e.posts.map(p=>p.xy)]
 let costTags=0
 const risky=(r:typeof e.routes[number])=>r.extra!=null&&r.extra>0&&(!!r.split||(r.direct.m??999)>=150)
 const topRiskId=[...e.routes].filter(risky).sort((a,b)=>(b.extra??0)-(a.extra??0))[0]?.origin.id
 for(const r of e.routes){
 const active=!!(post?.origins.includes(r.origin.id)||r.origin.id===focus)
 const atGate=!r.split&&r.direct.m!=null&&r.direct.m<150
 const covered=tab===1||atGate||plan?.covered.includes(r.origin.id)
 if(r.direct.path.length)lines.push({path:r.direct.path,color:covered?blue:orange,dash:!covered,active:!hasFocus||active})
 const showWrong=details||(tab===1&&(active||!hasFocus&&risky(r)))
 if(showWrong){
 if(r.via?.path.length)lines.push({path:r.via.path,color:orange,dash:true,active:!hasFocus?r.origin.id===topRiskId:active})
 if((details||active)&&r.fix?.path.length)lines.push({path:r.fix.path,color:'#8853c4',dash:true,active:true})
 }
 if(risky(r)){
 if(tab===1&&(active||!hasFocus&&r.origin.id===topRiskId&&r.via?.path.length)){
  const pt=pickCleanPoint(r.via?.path.length?r.via.path:r.direct.path,avoidXY)
  if(pt){costTags++;avoidXY.push(pt);marks.push({xy:pt,kind:'routeCost',id:r.origin.id,label:'误走 +'+minute(r.extra)+(r.extraM?' · +'+distText(r.extraM):''),note:r.origin.name+' 误走代价'})}
 }else if(tab===2&&!covered&&!e.posts.some(p=>!plan?.ids.includes(p.id)&&p.origins.includes(r.origin.id))&&(active||costTags<2)){
  const pt=pickCleanPoint(r.direct.path,avoidXY)
  if(pt){costTags++;avoidXY.push(pt);marks.push({xy:pt,kind:'routeCost',id:r.origin.id,label:'缺引导 +'+minute(r.extra)+(r.extraM?' ('+distText(r.extraM)+')':''),note:r.origin.name})}
 }
 }
 if(active&&r.direct.s!=null){
  const pt=pickCleanPoint(r.direct.path,avoidXY,[0.32,0.48,0.22])
  if(pt){avoidXY.push(pt);marks.push({xy:pt,kind:'routeCost direct',id:r.origin.id,label:'直达 '+minute(r.direct.s)+(r.direct.m?' · '+distText(r.direct.m):'')})}
 }
 }
 const short=(name:string)=>name.replace(e.facts.campus,'').replace(/^[()（） ·-]+/,'')||name
 const cleanGate=(name:string)=>short(name).replace(/[（(][^）)]*(?:默认|导航|东沙街|待核)[^）)]*[）)]/g,'').trim()||short(name)
 if(showLabels)e.origins.forEach(o=>marks.push({xy:o.xy,kind:o.kind,label:short(o.name),id:o.id,note:o.name}))
 if(e.gate)marks.push({xy:e.gate.xy,kind:'gate',label:'指定 · '+cleanGate(e.gate.name),note:e.gate.name})
 if(e.wrong)marks.push({xy:e.wrong.xy,kind:'wrong',label:'禁行易误入 · '+cleanGate(e.wrong.name),note:e.wrong.name})
 e.posts.forEach(p=>{
 const off=tab===2?!plan?.ids.includes(p.id):p.rule==='ban'
 const r=e.routes.find(r=>p.origins.includes(r.origin.id))
 const showNote=(focus===p.id||off&&tab===2)&&tab!==1
 const cleanPost=p.name.replace(/\([^)]*\)|（[^）]*）/g,'')
 marks.push({xy:p.xy,label:p.id,id:p.id,kind:'post'+(off?' off':'')+(p.id[0]==='S'?' square':'')+(focus===p.id?' active':''),note:showNote?cleanPost+' · '+postRole(p.id):undefined,noteSub:showNote?(off?'未选 · 误走 +':'拦截 +')+minute(r?.extra):undefined})
 })
 return {marks,lines}
}
export function WorkspaceMap(props:Props){
 const {e,tab,mapKey,focus,select,onPick,cancel}=props
 const node=useRef<HTMLDivElement>(null),ref=useRef<any>(null),fit=useRef(()=>{}),picker=useRef(onPick);picker.current=onPick
 const [version,refresh]=useState(0),[error,fail]=useState(false),[menu,toggle]=useState(false),[details,setDetails]=useState(false),[labels,setLabels]=useState(true),[poiText,setPoiText]=useState(false),[zoom,setZoom]=useState(1)
 const fixture=e?.mode==='fixture'
 const {marks,lines}=overlays(props,details,labels)
 const previous=useRef('')
 useEffect(()=>{
 if(fixture||!mapKey)return
 let dead=false;fail(false)
 load(mapKey).then(A=>{
 if(dead)return
 const m=ref.current=new A.Map(node.current,{viewMode:'2D',zoom:14.4,center:[113.3091,23.1062],mapStyle:'amap://styles/light',resizeEnable:true,showIndoorMap:false,rotateEnable:false,pitchEnable:false,features:['bg','road','building']})
 m.on('click',(evt:any)=>picker.current?.([+evt.lnglat.lng.toFixed(6),+evt.lnglat.lat.toFixed(6)]))
 previous.current='';refresh(v=>v+1)
 }).catch(()=>{if(!dead)fail(true)})
 return ()=>{dead=true;ref.current?.destroy();ref.current=null}
 },[mapKey,fixture])
 useEffect(()=>{
 if(ref.current&&!fixture)ref.current.setFeatures(poiText?['bg','road','building','point']:['bg','road','building'])
 },[poiText,version,fixture])
 useEffect(()=>{
 const m=ref.current,A=window.AMap
 if(!m||!A||fixture)return
 const objects:any[]=[]
 if(e?.gate){
  objects.push(new A.Circle({center:e.gate.xy,radius:140,strokeColor:'#1368ef',strokeWeight:2,strokeOpacity:0.45,strokeStyle:'dashed',fillColor:'#ffda32',fillOpacity:0.14,zIndex:2,bubble:true}))
 }
 for(const l of lines)objects.push(new A.Polyline({path:l.path,strokeColor:l.color,strokeStyle:l.dash?'dashed':'solid',strokeWeight:l.dash&&l.active?6.5:l.active?6:4,strokeOpacity:l.active?0.97:0.33,isOutline:true,outlineColor:'#fff',borderWeight:2,showDir:!l.dash&&l.active,zIndex:l.dash?(l.active?12:8):l.active?9:5}))
 const placedOrigins:XY[]=[]
 for(const mark of marks){
 const el=document.createElement('button')
 el.className='pin '+mark.kind
 const isOrigin=['bus','metro','parking'].includes(mark.kind)
 const isGate=mark.kind==='gate'||mark.kind==='wrong'
 if(isOrigin){
 const txt=document.createElement('span');txt.className='lbl';txt.textContent=mark.label;el.appendChild(txt)
 }else el.textContent=mark.label
 if(mark.note){
 el.title=mark.noteSub?mark.note+' · '+mark.noteSub:mark.note
 if(mark.kind.includes('post')){
 const tag=document.createElement('span')
 const head=document.createElement('b');head.textContent=mark.note;tag.appendChild(head)
 if(mark.noteSub){const sub=document.createElement('i');sub.textContent=mark.noteSub;tag.appendChild(sub)}
 el.appendChild(tag)
 }
 }
 let offsetX=0,offsetY=isGate?-12:isOrigin?22:0
 let originAbove=false
 if(isOrigin){
 const near=placedOrigins.filter(xy=>meters(xy,mark.xy)<260).length
 const gateNear=e?.gate&&meters(e.gate.xy,mark.xy)<120
 const postNear=e?.posts.some(p=>meters(p.xy,mark.xy)<95)
 if(postNear&&!gateNear){
  originAbove=true
  offsetY=-20
  if(near>0)offsetX=near%2===1?84:-84
 }else if(near>0){
  offsetX=near%2===1?88:-88
  offsetY=gateNear?28:18+Math.floor(near/2)*26
 }else if(gateNear){
  offsetY=28
 }
 placedOrigins.push(mark.xy)
 }
 const marker=new A.Marker({position:mark.xy,anchor:isGate||originAbove?'bottom-center':isOrigin?'top-center':'center',offset:new A.Pixel(offsetX,offsetY),content:el,zIndex:mark.id===focus?200:mark.kind==='gate'?160:mark.kind.startsWith('routeCost')?145:mark.kind.includes('post')?125:mark.kind==='wrong'?115:50})
 marker.on('click',()=>{if(picker.current)picker.current(mark.xy);else if(mark.id)select(mark.id)})
 objects.push(marker)
 }
 if(objects.length)m.add(objects)
 const center=coord(e?.amend)
 fit.current=()=>{if(objects.length>1)m.setFitView(objects,true,window.innerWidth<760?[72,Math.round((innerHeight-94)*.58),64,54]:[108,132,Math.min(innerWidth*.46,515),175],16.6)
 else if(objects.length||center)m.setZoomAndCenter(16,objects.length?marks[0].xy:center,true)
 else m.setZoomAndCenter(14.4,[113.3091,23.1062],true)}
 const id=(e?.id||'')+e?.gateVersion+e?.run+(e?.phase==='choose'?'choose':e?.phase==='review'?'review':'')+!!props.highlight
 if(previous.current!==id){previous.current=id;fit.current()}
 return ()=>{if(ref.current===m&&objects.length)m.remove(objects)}
 },[version,e,fixture,focus,tab,details,labels,props.highlight])
 useEffect(()=>{
 const m=ref.current,pin=marks.find(p=>p.id===focus)
 if(!m||!pin||!focus||fixture)return
 m.setCenter(pin.xy,true,window.innerWidth<760?[0,-130]:[175,0])
 },[focus])
 const change=(delta:number)=>fixture?setZoom(z=>Math.min(1.65,Math.max(.75,z+delta*.15))):ref.current?.setZoom(ref.current.getZoom()+delta)
 return <div className={'map '+(onPick?'picking':'')}>
 <div className="mapNode" ref={node}/>
 {(fixture||error||!mapKey)&&<div className="sketch">
 {fixture?<div className="illustration" style={{transform:'scale('+zoom+')'}}>
 <img src="/district.svg" alt="虚构街区示意图"/>
 <svg viewBox="0 0 100 100" preserveAspectRatio="none">{lines.map((l,i)=><g key={i} opacity={l.active?1:.36}>{['white',l.color].map((c,k)=><polyline key={k} points={l.path.map(p=>p.join(',')).join(' ')} fill="none" vectorEffect="non-scaling-stroke" strokeWidth={k?5:10} strokeLinecap="round" strokeLinejoin="round" stroke={c} strokeDasharray={l.dash&&k?'8 8':undefined}/>)}</g>)}</svg>
 {marks.map((m,i)=><button key={i} className={'pin '+m.kind} style={{left:m.xy[0]+'%',top:m.xy[1]+'%'}} onClick={()=>m.id&&select(m.id)}>{m.kind==='gate'?<ArrowUp/>:m.kind==='bus'?<Bus/>:m.kind==='metro'?<TramFront/>:m.kind==='parking'?<CarFront/>:null}{m.label}{m.note&&m.kind.includes('post')&&<span><b>{m.note}</b>{m.noteSub&&<i>{m.noteSub}</i>}</span>}</button>)}</div>:<div className="mapError"><MapPin/>地图暂未加载，可继续查看清单和坐标</div>}</div>}
 <div className="mapTop">
 {e?.routes.length?<div className="legend"><span/> {tab===1?'直达':'有引导'}<span/>{tab===1?'误走':'缺引导'}{(details||tab===1&&focus)&&<><span/>折返</>}<i><b className="pDot">P</b>志愿者</i><i><b className="sDot">S</b>指示牌</i></div>:null}
 {e?.gate&&<div className="destBanner">🎯 <b>{e.facts.campus||e.gate.name}</b> · {travelLabel[e.travel||'walk']}</div>}
 <div className="layers"><button onClick={()=>toggle(!menu)}><Layers/>图层</button>{menu&&<div className="menu"><label><input type="checkbox" checked={labels} onChange={()=>setLabels(!labels)}/>来路站点名称</label><label><input type="checkbox" checked={details} onChange={()=>setDetails(!details)}/>全部误走与折返线</label><label><input type="checkbox" checked={poiText} onChange={()=>setPoiText(!poiText)}/>底图周边商户文字</label></div>}</div>
 </div>
 {onPick&&<button className="pickHint" onClick={cancel}>点地图确定位置 · 取消<X/></button>}
 <div className="controls"><button title="放大" onClick={()=>change(1)}><Plus/></button><button title="缩小" onClick={()=>change(-1)}><Minus/></button><button title="全览" onClick={()=>fixture?setZoom(1):fit.current()}><Crosshair/></button></div>
 {fixture&&<small className="watermark">合成样例 · 虚构街区，禁止导航</small>}
 </div>
}

