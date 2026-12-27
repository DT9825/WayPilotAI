import {useEffect,useRef,useState} from 'react'
import QRCode from 'qrcode'
import {ArrowUpRight,Bike,CheckCircle2,Download,ExternalLink,Flag,Footprints,MapPinned,Navigation,RotateCw} from 'lucide-react'
import {makeSpeech,originNames,postRole,selected,type View,type Channel,type Card} from '../domain/model'
import {api,Badge,Brand,CheckRow,CopyButton,FieldInput,Next,showDate,Title,type PanelProps} from './shared'
import {remedy} from './Plan'
function QR({link,name}:{link:string,name:string}){
 const [png,set]=useState('')
 useEffect(()=>{let alive=true;QRCode.toDataURL(link,{width:640,margin:4,errorCorrectionLevel:'M'}).then(v=>{if(alive)set(v)});return ()=>{alive=false}},[link])
 return <div className="qr">
 {png&&<img src={png} alt={name+'二维码'}/>}
 <div><a href={link} target="_blank" rel="noreferrer">打开卡片<ExternalLink/></a><CopyButton text={link} label="复制链接"/><a href={png} download={'引路人-'+name+'.png'}><Download/>下载二维码</a></div>
 </div>
}
const channelLabel={guest:'来宾导航',staff:'志愿者任务'}
function Published({e,c,act}:{e:View,c:Channel,act:PanelProps['act']}){
 const rel=e[c]!
 const active=rel.state==='active'&&rel.expires>Date.now()
 return <div className="release">
 <div className="row"><strong>{channelLabel[c]} v{rel.version}</strong><small>{active?'已发布':rel.state==='paused'?'已暂停':rel.state==='revoked'?'已撤回':'已到期'}</small></div>
 <p className="hint">{rel.gate.name} · {showDate(rel.at)}</p>
 {active&&c==='guest'&&e.links.guest&&<QR link={e.links.guest} name="来宾导航"/>}
 {active&&c==='staff'&&rel.tasks?.map((t,i)=>{
 const r=e.receipts[t.post.id]
 return <section key={t.hash}><div className="row"><Badge id={t.post.id}/><b>{t.name}</b><small>{r?.arrived?'已到岗 '+showDate(r.arrived):r?.received?'已接收':'待接收'}</small></div>
 {e.links.staff?.[i]&&<QR link={e.links.staff[i]} name={t.name+'-'+t.post.id}/>}</section>
 })}
 {active&&rel.signs?.map(p=><p key={p.id}>摆牌 · {p.id} {p.name} · {p.facing}</p>)}
 {active&&<p className="tiny">有效至 {showDate(rel.expires)}{location.protocol!=='https:'?' · 本机预览码，手机需使用线上版':''}</p>}
 {active&&<div className="row"><button className="link" onClick={()=>act('pause',{channel:c})}>暂停此版本</button><button className="danger" onClick={()=>{if(confirm('旧链接将永久失效，确定撤回？'))act('revoke',{channel:c})}}>撤回链接</button></div>}
 </div>
}
const localDate=(d:number)=>new Date(d+8*3600000).toISOString().slice(0,16)
export function Cards({e,act,go,busy,notify,select,channel:c,setChannel:set}:PanelProps&{channel:Channel,setChannel:(c:Channel)=>void}){
 const [approved,approve]=useState(false),[reviewed,review]=useState(false),[expires,expire]=useState(localDate(e.expires))
 const plan=selected(e),chosen=e.posts.filter(p=>plan?.ids.includes(p.id)),humans=chosen.filter(p=>p.id.startsWith('P')),signs=chosen.filter(p=>p.id.startsWith('S'))
 const old=e.staff?.tasks||[]
 const [shift,time]=useState(old[0]?.shift||e.facts.shift),[contact,call]=useState(old[0]?.contact||'')
 const available=old.filter(t=>!humans.some(p=>p.id===t.post.id))
 const [assignments,assign]=useState(()=>humans.map((p,i)=>{
 const prev=old.find(t=>t.post.id===p.id)??available.shift()
 return {post:p.id,name:prev?.name||'志愿者 '+String(i+1).padStart(2,'0'),speech:(e.staff?.gateVersion===e.gateVersion&&prev?.speech)||makeSpeech(e)}
 }))
 const [bulk,fill]=useState('')
 function update(i:number,patch:Partial<typeof assignments[number]>){assign(assignments.map((a,j)=>i===j?{...a,...patch}:a))}
 const missing=chosen.filter(p=>!p.verified)
 const {facts:f}=e
 async function release(){
 const updated=await act('release',{channel:c,approved,reviewed,expires:Date.parse(expires+':00+08:00'),gateVersion:e.gateVersion,...c==='staff'?{assignments,shift:shift||undefined,contact:contact||undefined}:{}})
 if(updated){approve(false);review(false);notify('已发布'+channelLabel[c]+'，下次变更请重新核准');document.querySelector('.panel')?.scrollTo({top:0,behavior:'smooth'})}
 }
 return <><div className="pad">
 <Title>任务卡与导航码</Title>
 <div className="seg tabs">{(['guest','staff'] as const).map(k=><button key={k} className={k===c?'on':''} onClick={()=>{set(k);approve(false)}}>{channelLabel[k]}</button>)}</div>
 {e[c]&&<Published e={e} c={c} act={act}/>}
 {e.mode==='history'&&<div className="sandboxBanner">🧪 <strong>历史案例开放 30 分钟限时体验码</strong>：发布后可用手机真实扫码体验来宾导航、志愿者接单回执与换门更新（系统自动限制 30 分钟有效期，避免与真实考务混淆）。</div>}
 {e.mode==='fixture'&&<p className="alert">合成训练码仅演练交接，不提供外部导航。</p>}
 <div className="row"><h3>待发布预览</h3><button className="link" onClick={()=>go(0)}>编辑通知</button></div>
 <h4>{f.title}</h4>
 <div className="destination"><MapPinned/>{e.gate?.name}</div>
 <dl>{[['身份',f.audience],['到场',f.arrival],['地点',f.where],['凭证',f.credential],['签到',f.checkin],['要求',f.tips]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v|| (k==='要求'?'—':'待补充')}</dd></div>)}</dl>
 {c==='staff'&&<>
 <hr/><h3>个人分配 · {humans.length} 人</h3>
 {!chosen.length&&<p className="alert">{e.solution.error||'当前无可执行岗位，请先补岗或调整资源。'}</p>}
 {missing.length>0&&<div className="alert"><strong>发布前请逐岗确认站位与朝向</strong>{missing.map(p=><div key={p.id} className="verifyRow"><span><b>{p.id}</b> {p.name} · {p.facing}</span><div><button className="link" disabled={busy} onClick={async()=>{if(await act('post',{...p,type:p.id[0],verified:true}))notify('已确认 '+p.id+' 现场条件')}}>确认该岗</button><button className="link" onClick={()=>{go(1);select(p.id)}}>地图核对<ArrowUpRight/></button></div></div>)}</div>}
 {!!humans.length&&<>
 <FieldInput label="值守班次" value={shift} onChange={time} placeholder="日期及开始、结束时间"/>
 <FieldInput label="应急联系人" value={contact} onChange={call} placeholder="例如 组长 · 对讲机 3 频道"/>
 <details><summary>批量粘贴名单</summary><textarea placeholder="每行一人，使用唯一姓名或编号" value={bulk} onChange={v=>fill(v.target.value)}/><button className="link" onClick={()=>{const names=bulk.split(/[\n,，、]+/).map(x=>x.trim()).filter(Boolean)
 if(names.length!==humans.length||names.length!==new Set(names).size)return notify('人数应与选中的人岗数一致，且不能重名')
 assign(assignments.map((a,i)=>({...a,name:names[i]})))}}>按顺序分配</button></details>
 {humans.map((p,i)=><section className="assignment" key={p.id}>
 <h4><Badge id={p.id}/>{p.name}<span className="roleTag">{postRole(p.id)}</span></h4><p>{originNames(e,p.origins)} · {p.facing}</p>
 <FieldInput label="志愿者姓名或编号" value={assignments[i]?.name||''} onChange={name=>update(i,{name})}/>
 <FieldInput area label="现场引导话术" value={assignments[i]?.speech||''} onChange={speech=>update(i,{speech})}/>
 </section>)}</>}
 {signs.map(p=><p key={p.id}><b>{p.id} 摆牌待办</b>　{p.name} · {p.facing}。散场后撤回。</p>)}
 <p className="alert">{remedy(e,plan)}</p>
 <CheckRow checked={reviewed} onChange={review}>已核对人员、摆牌及缺口补救</CheckRow>
 </>}
 <label className="field">有效至（北京时间）<input type="datetime-local" value={expires} onChange={v=>expire(v.target.value)}/></label>
 {e[c==='staff'?'guest':'staff']?.state==='active'&&e[c==='staff'?'guest':'staff']?.gateVersion!==e.gateVersion&&<p className="alert">新门发布后，旧门的另一类卡片将暂停。请另行通知已出发人员。</p>}
 <CheckRow checked={approved} onChange={approve}>我已确认入口开放、人员资格、到场要求及本次发布内容</CheckRow>
 {(e.guest?.state==='active'||e.staff?.state==='active')&&<button className="danger" onClick={()=>{if(confirm('确认立即暂停所有旧门指引？'))act('pause',{channel:'both'})}}>入口关闭 · 暂停全部导航</button>}
 </div><div className="foot"><Next busy={busy} disabled={!approved||c==='staff'&&(!reviewed||!!missing.length||!chosen.length)} onClick={release}>{e[c]?'更新':'发布'}{e.mode==='history'?' 30 分钟体验':''}{channelLabel[c]}码</Next></div></>
}
export function MobileCard({token,task}:{token:string,task:boolean}){
 const [data,set]=useState<Card>(),[error,fail]=useState(''),[busy,wait]=useState(false),[changed,alertChange]=useState(false)
 const dataRef=useRef<Card|undefined>(undefined)
 dataRef.current=data
 async function read(kind?:string){
 const prev=dataRef.current
 try{
 const fresh=await api<Card>(task?'task'+(kind?'/receipts':''):'guest/'+token,kind?{kind,version:prev?.task?.version}:undefined,task?token:undefined)
 set(fresh);fail('')
 if(prev&&fresh.version!==prev.version||!prev&&fresh.changed)alertChange(true)
 return fresh
 }catch(err){set(undefined);fail(err instanceof Error&&err.message.includes('任务')||err instanceof Error&&/撤回|结束|暂停|链接/.test(err.message)?err.message:'无法核验最新版本，请联网刷新。')}
 }
 useEffect(()=>{
 const check=()=>{if(!document.hidden)void read()}
 check()
 window.addEventListener('pageshow',check);document.addEventListener('visibilitychange',check)
 const id=setInterval(check,25000)
 return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',check);window.removeEventListener('pageshow',check)}
 },[token,task])
 async function navigate(navMode:'walk'|'ride'='walk'){
 wait(true);const v=await read();wait(false)
 if(!v||v.training||changed||v.version!==data?.version)return
 const p=v.task?.post||v.gate
 location.assign('https://uri.amap.com/navigation?to='+p.xy.join(',')+','+encodeURIComponent(p.name.replaceAll(',','，'))+'&mode='+navMode+'&coordinate=gaode&callnative=1&src=WayPilotAI')
 }
 const t=data?.task,f=data?.info,p=t?.post||data?.gate
 return <main className="phone"><header><Brand/><small>{task?'个人任务卡':'来宾导航卡'}</small></header>
 {!data||!f||!p?<div className="state"><Flag/><h2>{error||'正在核验最新版本'}</h2><button className="light" onClick={()=>read()}><RotateCw/>重新核验</button></div>:<>
 {data.training&&<p className="alert">合成演练 · 不可用于现场导航</p>}
 {data.sandbox&&<div className="sandboxBanner">⏱️ 历史案例 30 分钟体验卡 · 仅供系统功能演练，非当日考务指引</div>}
 <p className="row"><small>{task?t?.name+' · 志愿者人岗':f.audience} · v{data.version}</small><small>{showDate(data.at)} 更新</small></p>
 <h2>{f.title}</h2>
 {changed&&<div className="alert">入口或任务已更新，请核对后再出发。<button className="link" onClick={()=>alertChange(false)}>已核对最新版本</button></div>}
 {t&&<div className="postTitle"><b>{t.post.id}</b><div>{t.shift}<p>负责来向：{t.from}</p></div></div>}
 <div className="destination"><Navigation/><div><small>{t?'我的值守站位':'请认准指定入口'}</small>{p.name}</div></div>
 {t?<><h3>{t.post.facing}</h3><p>{t.speech}</p><p>应急联络　{t.contact}</p></>:<dl>{[['场地',f.campus],['到场时间',f.arrival],['到场地点',f.where],['入场凭证',f.credential],['签到说明',f.checkin],['其他要求',f.tips]].map(([k,v])=>v&&<div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
 {!data.training&&<>
  <p className="tiny">高德核准终点坐标 · {p.xy.map(x=>x.toFixed(6)).join(', ')}</p>
  {t?<Next busy={busy} disabled={changed} onClick={()=>navigate('walk')}>打开高德步行导航至岗位</Next>:<div className="navModes">
   <button className="primary" disabled={busy||changed} onClick={()=>navigate('walk')}><Footprints/>高德步行导航</button>
   <button className="primary alt" disabled={busy||changed} onClick={()=>navigate('ride')}><Bike/>共享单车导航</button>
  </div>}
  {!t&&<div className="carTip">🚗 自驾 / 网约车请直接定位「{p.name}」，勿仅搜校区全称</div>}
  <CopyButton label="复制精确入口名称与坐标" text={f.campus+' '+p.name+' '+p.xy.join(',')}/>
 </>}
 {t&&<button className="primary" disabled={busy||!!data.receipts?.arrived||changed} onClick={async()=>{wait(true);await read(data.receipts?.received?'arrived':'received');wait(false)}}><CheckCircle2/>{data.receipts?.arrived?'已确认到岗':data.receipts?.received?'我已到岗':'确认接收任务'}</button>}
 <p className="micro">有效至 {showDate(data.expires)}（北京时间）</p>
 </>}</main>
}

