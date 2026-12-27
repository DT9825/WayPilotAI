import {useState} from 'react'
import {ArrowUp,ChevronRight,LockKeyhole,Navigation,Shuffle} from 'lucide-react'
import {diff,minute,originNames,selected,strategyNames,type View,type Strategy,type Plan} from '../domain/model'
import {Badge,CopyButton,Counter,Next,Title,type PanelProps} from './shared'
export function remedy(e:View,plan?:Plan){
 return plan?.missed.length?'从'+originNames(e,plan.missed)+'出发的来宾请注意，沿途部分路口暂无现场引导。请认准'+e.gate?.name+'，出发前查看最新导航卡。':'所有纳入的来路均有候选引导岗。'
}
export function PlanPanel({e,act,busy,focus,select,go}:PanelProps){
 const {resources:r,solution:s}=e,plan=selected(e),base=e.staff?.gateVersion===e.gateVersion?e.staff.plan:e.lastPlan,change=diff(base,plan)
 const total=e.origins.length,used=plan?.ids||[]
 const [show,set]=useState(false)
 function strategy(k:Strategy){act('resources',{resources:{...r,strategy:k}})}
 return <><div className="pad">
 <Title badge={<span className="status">推演草稿</span>}>布岗推演</Title>
 <p className="hint">{e.facts.shift||'班次待定'}　·　{e.gate?.name}</p>
 <Counter value={r} onChange={resources=>act('resources',{resources})} disabled={busy}/>
 <div className="seg">{(['risk','coverage'] as const).map(k=><button disabled={busy} key={k} className={r.strategy===k?'on':''} onClick={()=>strategy(k)}>{k==='risk'?'优先减少绕行':'优先覆盖更多来路'}</button>)}</div>
 {s.error?<div className="alert">{s.error}</div>:plan&&<>
 <div className="metric"><div><strong>{plan.covered.length} <i>/ {total}</i></strong><small>预计覆盖来路</small></div><div><strong>{minute(plan.worst)}</strong><small>最大已知遗漏绕行</small></div></div>
 <div className="bars">{e.origins.map(o=><button aria-label={o.name} title={o.name} key={o.id} onClick={()=>{go(1);select(o.id)}} className={plan.covered.includes(o.id)?'filled':''}/>)}</div>
 {plan.missed.length?<p className="gap">缺口 · {originNames(e,plan.missed)}{plan.unknown.length?'（'+plan.unknown.length+' 条代价未知）':''}</p>:<p className="good">当前方案覆盖全部纳入来路</p>}
 {s.limited&&<p className="hint">遗漏代价不可比，按覆盖数排序。</p>}
 {base&&<div className="changes">{change.keep.length?'保留 '+change.keep.join('、')+'　':''}{change.drop.length?'撤下 '+change.drop.join('、')+'　':''}{change.add.length?'新增 '+change.add.join('、'):''}</div>}
 {e.posts.map(p=><button key={p.id} className={'case postRow '+(focus===p.id?'selected':'')} onClick={()=>focus===p.id?go(1):select(p.id)}><Badge id={p.id} off={!used.includes(p.id)}/><div><strong>{p.name}</strong>{focus===p.id&&<small>{p.facing} · 再点查看依据</small>}</div>{p.rule==='lock'&&<LockKeyhole/>}<small>{p.rule==='ban'?'禁用':!used.includes(p.id)?'未选':p.verified?'已核验':'待核验'}</small><ChevronRight/></button>)}
 <div className="linkStack">
 <button className="link extra" onClick={()=>set(!show)}>{show?'收起':'对比方案与计算依据'}<ChevronRight/></button>
 {show&&<div className="explain"><p>枚举 {2**e.posts.length} 种组合，{s.count} 种可行。相同来路只计一次，按现场核验后执行。</p>
 {(['risk','coverage','near','stable'] as const).map(k=>{
 const q=s.plans[k];if(!q||k==='stable'&&!e.staff)return null
 return <button className="compare" key={k} disabled={busy} onClick={()=>strategy(k)}><div><b>{strategyNames[k]} {r.strategy===k?'✓':''}</b><small>{q.ids.join(' · ')||'空岗'}</small></div>{q.covered.length}/{total}　{minute(q.worst)}</button>
 })}
 {s.plans.risk?.ids.join()===s.plans.coverage?.ids.join()&&<small>两种主要策略在当前资源下结果相同。</small>}
 </div>}
 {plan.missed.length>0&&<details><summary>缺口补救 · 群通知</summary><p>{remedy(e,plan)}</p><CopyButton text={remedy(e,plan)}/></details>}
 </div>
 </>}
 <button className="link stack" onClick={()=>{select('');go(1)}}><Shuffle/>调整入口与岗位</button>
 </div><div className="foot"><Next onClick={()=>go(3)}>核对任务与发布</Next></div></>
}
export function Command({e,act,busy,tab,go,select,notify}:PanelProps){
 const [input,set]=useState('')
 function submit(){
 const t=input.trim().replace(/[零一二两三四五六七八九]/g,x=>String('零一二两三四五六七八九'.indexOf(x)-(x==='零'||x==='一'||x==='二'?0:1)))
 const resource={...e.resources}
 const people=t.match(/(\d+)\s*(?:个|名)?(?:志愿者|人)/),signs=t.match(/(\d+)\s*(?:块|个|张)?(?:指示)?牌/)
 const adjust=(n:number,m:RegExpMatchArray)=>{
 const before=t.slice(Math.max(0,(m.index??0)-6),m.index??0)
 return /减少|减员|少了?|撤掉/.test(before)?Math.max(0,n-Number(m[1])):/增加|加派/.test(before)?n+Number(m[1]):Number(m[1])
 }
 if(people)resource.people=adjust(resource.people,people)
 if(signs)resource.signs=adjust(resource.signs,signs)
 const p=e.posts.find(p=>t.toUpperCase().includes(p.id)||p.name.length>=2&&t.includes(p.name.slice(0,2)))
 if(/换门|改门|换入口/.test(t)){select('');go(1);notify('点击“换门”核实新位置，原发布版本保持不变')}
 else if(/解释|为什么/.test(t)){const plan=selected(e);notify(plan?'按'+strategyNames[resource.strategy]+'，选中 '+(plan.ids.join('、')||'空岗')+'，剩余最大已知绕行 '+minute(plan.worst):e.solution.error)}
 else if(/班次|话术/.test(t))go(3)
 else if(/解锁|取消锁定|恢复/.test(t)&&p)act('post',{...p,type:p.id[0],rule:'normal'})
 else if(/禁用|禁岗|排除/.test(t)&&p)act('post',{...p,type:p.id[0],rule:'ban'})
 else if(people||signs||/覆盖|绕行|少换岗/.test(t)||p&&/保留|锁|必守|留人/.test(t)){
 if(/覆盖/.test(t))resource.strategy='coverage';else if(/绕行/.test(t))resource.strategy='risk';else if(/少换岗/.test(t))resource.strategy='stable'
 act('resources',{resources:resource,lock:p&&/保留|锁|必守|留人/.test(t)?p.id:undefined});select('');go(2)
 }else notify('试试“只剩两个人，保留 P1”或“优先覆盖”')
 set('')
 }
 return <form className="command" onSubmit={v=>{v.preventDefault();submit()}}><Navigation/><input aria-label="调整方案" placeholder={tab===1?'询问方案，例如「为什么要留 P3？」':'调整方案，例如「只剩两个人，保留 P1」'} value={input} onChange={ev=>set(ev.target.value)}/><button disabled={busy||!input.trim()}><ArrowUp/></button></form>
}

