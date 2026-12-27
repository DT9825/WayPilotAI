import {ArrowRight,Bike,CheckCircle2,Compass,FileText,Footprints,History,MapPinned,QrCode,ShieldAlert,Signpost,Sparkles,SquareStack,Users} from 'lucide-react'
import {Brand} from './shared'

type Props={
 enter:()=>void
 quick:(mode:'history'|'fixture'|'example')=>void
 savedCount:number
 workspaceId?:string
}

export function Landing({enter,quick,savedCount,workspaceId}:Props){
 return <div className="landing">
  <header className="landNav">
   <Brand/>
   <div className="landLinks">
    <a href="#mission">项目初衷</a>
    <a href="#how">空间预判原理</a>
    <a href="#roles">三方协同价值</a>
    <a href="#cases">真实案例体验</a>
   </div>
   <div className="landRight">
    {workspaceId&&<span className="wsTag" title="云端自动保存 90 天，退出重进不丢失">工作区 #{workspaceId}{savedCount?` · ${savedCount} 项任务`:''}</span>}
    <button className="landBtn" onClick={enter}>{savedCount?'回到工作台':'开始使用'}<ArrowRight/></button>
   </div>
  </header>

  <section className="hero">
   <div className="heroCopy">
    <div className="eyebrow"><Sparkles/>高德空间智能开发者大赛 · 线下活动空间决策智能体</div>
    <h1>主办方知道活动在哪里举办，<br/>却未必知道<span>第一次来的人会在哪里迷路。</span></h1>
    <p className="heroLead">
     参加考试、学术会议或校园开放日时，哪怕拿到了准确地址，陌生访客仍常被<strong>同名校区、默认导航落点偏差、单向门禁与临时交通管制</strong>误导。引路人（WayPilot AI）不重新发明个人导航，而是把空间智能延伸到<strong>活动开始前的主动预判与现场协同部署</strong>。
    </p>
    <blockquote className="motto">
     “让每一位陌生的到访者少走弯路，让每一份有限的引导资源发挥更大的价值。”
    </blockquote>
    <div className="heroActions">
     <button className="ctaPrimary" onClick={enter}><Sparkles/>开始使用 · 粘贴活动通知<ArrowRight/></button>
     <button className="ctaGhost" onClick={()=>quick('history')}><History/>实测：仲恺研考 × 广马管制案例</button>
    </div>
    <div className="heroMeta">
     <span><CheckCircle2/>免登录 · 免配 API Key</span>
     <span><Compass/>高德 MCP + Skill + Web/JS 真实计算</span>
     <span><Footprints/>支持步行 / 共享单车 / 网约车落客研判</span>
    </div>
   </div>

   <div className="heroVisual" aria-label="空间歧义预判示意图">
    <div className="visCard">
     <div className="visHead">
      <span className="visBadge"><ShieldAlert/>真实空间陷阱复盘 · 仲恺海珠校区</span>
      <small>高德地理编码 + 步行/骑行折线对齐</small>
     </div>
     <svg viewBox="0 0 520 310" className="visSvg">
      <defs>
       <linearGradient id="campusGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#173459" stopOpacity="0.55"/>
        <stop offset="100%" stopColor="#0f233d" stopOpacity="0.85"/>
       </linearGradient>
      </defs>
      {/* River & Roads */}
      <path d="M0 38 Q240 18 520 46" stroke="#1b4d7e" strokeWidth="22" fill="none" opacity="0.55"/>
      <text x="435" y="34" fill="#6ba8e5" fontSize="11" fontWeight="600">珠江 · 滨江中路</text>
      <path d="M25 250 L495 232 M148 52 L166 290 M365 55 L350 285" stroke="#253549" strokeWidth="12" fill="none" strokeLinecap="round"/>
      <text x="425" y="254" fill="#7c8ea6" fontSize="11">仲恺路 501 号</text>
      {/* Campus Box */}
      <rect x="205" y="72" width="175" height="158" rx="16" fill="url(#campusGrad)" stroke="#355a8a" strokeWidth="1.5" strokeDasharray="5 4"/>
      <text x="292" y="152" textAnchor="middle" fill="#bfd6f2" fontSize="14" fontWeight="700">海珠校区封闭考区</text>

      {/* Wrong path (Default Nav to North Gate) */}
      <path d="M52 195 L156 188 L152 84 L286 74" stroke="#f0643b" strokeWidth="3.5" strokeDasharray="7 6" fill="none"/>
      {/* Fix detour path */}
      <path d="M286 74 L362 82 L354 232 L292 232" stroke="#a56eff" strokeWidth="3" strokeDasharray="4 5" fill="none"/>
      {/* Direct guided path to SW Gate */}
      <path d="M52 195 L156 188 L163 242 L292 232" stroke="#2b84ff" strokeWidth="5" fill="none" strokeLinecap="round"/>

      {/* Origin Metro */}
      <circle cx="52" cy="195" r="8" fill="#069a7a" stroke="#fff" strokeWidth="2"/>
      <rect x="16" y="208" width="96" height="24" rx="6" fill="#102033" stroke="#284669"/>
      <text x="64" y="224" textAnchor="middle" fill="#e5eef9" fontSize="11" fontWeight="600">M 市二宫地铁口</text>

      {/* Split Intercept Post P1 */}
      <circle cx="156" cy="188" r="18" fill="#ffda32" opacity="0.22"/>
      <circle cx="156" cy="188" r="13" fill="#0b2240" stroke="#ffda32" strokeWidth="2.5"/>
      <text x="156" y="192" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800">P1</text>
      <rect x="82" y="142" width="148" height="26" rx="7" fill="#ffda32"/>
      <text x="156" y="159" textAnchor="middle" fill="#0b2240" fontSize="11" fontWeight="800">⚡ 分岔前拦截：志愿者人岗</text>

      {/* Wrong North Gate */}
      <circle cx="286" cy="74" r="7" fill="#f0643b" stroke="#fff" strokeWidth="2"/>
      <rect x="195" y="40" width="198" height="25" rx="6" fill="#3b1816" stroke="#f0643b"/>
      <text x="294" y="57" textAnchor="middle" fill="#ffb39e" fontSize="11" fontWeight="700">⛔ 北侧默认导航落点（禁行 · 多绕 +9.7 分钟）</text>

      {/* Correct SW Gate */}
      <circle cx="292" cy="232" r="9" fill="#ffda32" stroke="#0b2240" strokeWidth="2.5"/>
      <rect x="208" y="250" width="176" height="28" rx="7" fill="#ffda32"/>
      <text x="296" y="268" textAnchor="middle" fill="#0b2240" fontSize="12" fontWeight="800">✅ 指定入口：西南门（正门）</text>

      {/* Signpost S1 */}
      <rect x="396" y="220" width="24" height="24" rx="6" fill="#0b2240" stroke="#ffda32" strokeWidth="2"/>
      <text x="408" y="236" textAnchor="middle" fill="#ffda32" fontSize="11" fontWeight="800">S1</text>
      <text x="458" y="236" textAnchor="middle" fill="#bfd6f2" fontSize="11" fontWeight="600">单向立牌岗</text>
     </svg>
     <div className="visFoot">
      <div><span className="dot blue"/>直达正确入口</div>
      <div><span className="dot orange"/>搜校名默认误导路径</div>
      <div><b>P</b>真人志愿者岗</div>
      <div><b className="sq">S</b>指示牌岗</div>
     </div>
    </div>
   </div>
  </section>

  <section id="roles" className="landSection">
   <div className="secHeader">
    <span>项目初衷与价值</span>
    <h2>把被动的现场救火，变为活动前的主动预判</h2>
    <p>让空间智能从服务单人导航，进一步服务线下活动的组织与多角色协作。</p>
   </div>
   <div className="roleGrid">
    <article className="roleCard">
     <div className="roleIcon"><Compass/></div>
     <h3>对主办方 · 主动识破空间歧义</h3>
     <p>自动比对通知指定门与高德默认导航落点，识别同名校区、封门绕行与单向公交调整；根据志愿者人数与指示牌上限，精确求出最优布岗方案与缺口补救文案。</p>
    </article>
    <article className="roleCard">
     <div className="roleIcon"><Users/></div>
     <h3>对志愿者 · 明确站哪、帮谁、怎么说</h3>
     <p>告别口头模糊指派。一人一码下发专属任务卡：精确到分岔前同侧站位、面向来向、标准引导话术、到岗步行导航及「接收 / 到岗」实时回执。</p>
    </article>
    <article className="roleCard">
     <div className="roleIcon"><QrCode/></div>
     <h3>对参与者 · 统一入口与换门秒级更新</h3>
     <p>免登录扫码即看核准校门、到场截止地点、必备证件及步行/共享单车/网约车落客提示；现场突发封门换门时，主办方一键切换，原二维码原地生效。</p>
    </article>
   </div>
  </section>

  <section id="how" className="landSection darkBand">
   <div className="secHeader">
    <span>五步全链路空间智能</span>
    <h2>粘贴一份活动通知，自动完成从核查到双码发布</h2>
   </div>
   <div className="stepGrid">
    {[
     ['01','AI 通知理解','DeepSeek 提取校区、指定门、禁行门、凭证与交通调整，逐项绑定原文证据。'],
     ['02','高德空间核查','调用高德 MCP + 地理编码自动核准门址方位，揪出默认导航落点偏差陷阱。'],
     ['03','多方式分岔计算','基于真实步行与共享单车路线，按 5m 采样找出走错前最后可拦截路口与绕行距离/时间。'],
     ['04','有限资源排岗','区分 P 志愿者人岗与 S 指示牌岗，精确枚举子集，支持减员推演与 AI 顾问实时问答。'],
     ['05','双角色活码协同','生成志愿者个人任务码与来宾公共导航码，云端工作区自动保存 90 天不丢失。'],
    ].map(([num,title,desc])=><div key={num} className="stepItem"><b>{num}</b><h4>{title}</h4><p>{desc}</p></div>)}
   </div>
  </section>

  <section id="cases" className="landSection">
   <div className="secHeader">
    <span>立即体验</span>
    <h2>选择真实场景一键试跑，或直接粘贴您的活动通知</h2>
   </div>
   <div className="caseGrid">
    <button className="sceneCard" onClick={()=>quick('history')}>
     <div className="sceneTag">真实高德实时核查 · 含 30 分钟体验码</div>
     <h3>仲恺研考 × 广州马拉松交通管制</h3>
     <p>复盘海珠校区正门（西南门）与滨江路北门默认落点冲突，核查市二宫地铁、海印桥南与 11 路单向管制，支持切换共享单车与限时发码体验。</p>
     <span>立即运行空间核查 <ArrowRight/></span>
    </button>
    <button className="sceneCard" onClick={()=>quick('example')}>
     <div className="sceneTag">粘贴通知全流程自动跑通</div>
     <h3>中山大学南校园 · 高校开放日</h3>
     <p>模拟外校访客仅限南门入校、北门禁行场景，自动完成 AI 提取、校门方位消歧、周边地铁公交测算与双角色二维码正式发布。</p>
     <span>填入通知并开始分析 <ArrowRight/></span>
    </button>
    <button className="sceneCard" onClick={()=>quick('fixture')}>
     <div className="sceneTag">经典组合优化算例 · 秒级推演</div>
     <h3>海岚大学创新赛 · 志愿者临时减员</h3>
     <p>开场前少 1 名志愿者，该保住覆盖 2 条公交的 P2，还是绕行高达 +15 分钟的地铁岗 P3？直观对比「减少绕行」与「优先覆盖」两种策略。</p>
     <span>直接进入推演工作台 <ArrowRight/></span>
    </button>
   </div>
  </section>

  <footer className="landFoot">
   <div>
    <Brand/>
    <p>2026 高德空间智能开发者大赛（形式 B）参赛作品 · LangGraph.js + DeepSeek + 高德开放平台</p>
   </div>
   <button className="ctaPrimary" onClick={enter}>进入引路人指挥工作台<ArrowRight/></button>
  </footer>
 </div>
}
