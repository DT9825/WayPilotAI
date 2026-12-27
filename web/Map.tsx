import {useEffect,useRef,useState} from 'react'
import {ArrowUp,Bus,CarFront,Crosshair,Layers,MapPin,Minus,Plus,TramFront,X} from 'lucide-react'
import {selected,originNames,minute,type View,type XY} from '../domain/model'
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
 for(const r of e.routes){
 const active=!!(post?.origins.includes(r.origin.id)||r.origin.id===focus)
 const covered=tab===1||plan?.covered.includes(r.origin.id)
 if(r.direct.path.length)lines.push({path:r.direct.path,color:covered?blue:orange,dash:!covered,active:!hasFocus||active})
 if(details||active&&tab===1){
 if(r.via?.path.length)lines.push({path:r.via.path,color:orange,dash:true,active:true})
 if(r.fix?.path.length)lines.push({path:r.fix.path,color:'#8853c4',dash:true,active:true})
 }
 }
 const short=(name:string)=>name.replace(e.facts.campus,'').replace(/^[()（） ·-]+/,'')||name
 if(showLabels)e.origins.forEach(o=>marks.push({xy:o.xy,kind:o.kind,label:short(o.name),id:o.id,note:o.name}))
 if(e.gate)marks.push({xy:e.gate.xy,kind:'gate',label:short(e.gate.name),note:e.gate.name})
 if(e.wrong&&(tab===1||details))marks.push({xy:e.wrong.xy,kind:'wrong',label:short(e.wrong.name)+' · 假设'})
 e.posts.forEach(p=>{
 const off=tab===2?!plan?.ids.includes(p.id):p.rule==='ban'
 const r=e.routes.find(r=>p.origins.includes(r.origin.id))
 const showNote=(focus===p.id||off&&tab===2)&&tab!==1
 marks.push({xy:p.xy,label:p.id,id:p.id,kind:'post'+(off?' off':'')+(p.id[0]==='S'?' square':'')+(focus===p.id?' active':''),note:showNote?p.name:undefined,noteSub:showNote?(off?'未选 · 绕行 ':'绕行 ')+minute(r?.extra):undefined})
 })
 return {marks,lines}
}
export function WorkspaceMap(props:Props){
 const {e,tab,mapKey,focus,select,onPick,cancel}=props
 const node=useRef<HTMLDivElement>(null),ref=useRef<any>(null),fit=useRef(()=>{}),picker=useRef(onPick);picker.current=onPick
 const [version,refresh]=useState(0),[error,fail]=useState(false),[menu,toggle]=useState(false),[details,setDetails]=useState(false),[labels,setLabels]=useState(true),[zoom,setZoom]=useState(1)
 const fixture=e?.mode==='fixture'
 const {marks,lines}=overlays(props,details,labels)
 const previous=useRef('')
 useEffect(()=>{
 if(fixture||!mapKey)return
 let dead=false;fail(false)
 load(mapKey).then(A=>{
 if(dead)return
 const m=ref.current=new A.Map(node.current,{viewMode:'2D',zoom:14.4,center:[113.3091,23.1062],resizeEnable:true,showIndoorMap:false,rotateEnable:false,pitchEnable:false,features:['bg','road','point','building']})
 m.on('click',(evt:any)=>picker.current?.([+evt.lnglat.lng.toFixed(6),+evt.lnglat.lat.toFixed(6)]))
 previous.current='';refresh(v=>v+1)
 }).catch(()=>{if(!dead)fail(true)})
 return ()=>{dead=true;ref.current?.destroy();ref.current=null}
 },[mapKey,fixture])
 useEffect(()=>{
 const m=ref.current,A=window.AMap
 if(!m||!A||fixture)return
 const objects:any[]=[]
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
 let offsetY=isGate?-10:isOrigin?26:0
 if(isOrigin){
 const near=placedOrigins.filter(xy=>meters(xy,mark.xy)<380).length
 if(near>0)offsetY+=near*34
 placedOrigins.push(mark.xy)
 }
 const marker=new A.Marker({position:mark.xy,anchor:isGate?'bottom-center':isOrigin?'top-center':'center',offset:new A.Pixel(0,offsetY),content:el,zIndex:mark.id===focus?200:mark.kind==='gate'?150:mark.kind.includes('post')?120:mark.kind==='wrong'?110:50})
 marker.on('click',()=>{if(picker.current)picker.current(mark.xy);else if(mark.id)select(mark.id)})
 objects.push(marker)
 }
 if(objects.length)m.add(objects)
 const center=coord(e?.amend)
 fit.current=()=>{if(objects.length>1)m.setFitView(objects,true,window.innerWidth<760?[72,Math.round((innerHeight-94)*.58),64,54]:[104,118,Math.min(innerWidth*.46,515),125],17)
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
 {e?.routes.length?<div className="legend"><span/> {tab===1?'直达':'有引导'}<span/>{tab===1?'误到':'缺少引导'}{(details||tab===1&&focus)&&<><span/>纠正</>}</div>:null}
 <div className="layers"><button onClick={()=>toggle(!menu)}><Layers/>图层</button>{menu&&<div className="menu"><label><input type="checkbox" checked={labels} onChange={()=>setLabels(!labels)}/>来路站点</label><label><input type="checkbox" checked={details} onChange={()=>setDetails(!details)}/>误到与纠正段</label></div>}</div>
 </div>
 {onPick&&<button className="pickHint" onClick={cancel}>点地图确定位置 · 取消<X/></button>}
 <div className="controls"><button title="放大" onClick={()=>change(1)}><Plus/></button><button title="缩小" onClick={()=>change(-1)}><Minus/></button><button title="全览" onClick={()=>fixture?setZoom(1):fit.current()}><Crosshair/></button></div>
 {fixture&&<small className="watermark">合成样例 · 虚构街区，禁止导航</small>}
 </div>
}

