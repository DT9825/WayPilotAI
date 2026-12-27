import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ClipboardList,
  Compass,
  FileText,
  Landmark,
  MapPinCheck,
  Navigation,
  QrCode,
  Route,
  RouteOff,
  ScanLine,
  Signpost,
  Split,
  UserRound,
  UsersRound,
  Waypoints,
} from "lucide-react";
import { Brand } from "./shared";
import { RouteDemo } from "./RouteDemo";

type Mode = "history" | "multigate" | "example" | "fixture";
type Props = {
  enter: () => void;
  quick: (mode: Mode) => void;
  savedCount: number;
  workspaceId?: string;
};

const cases = [
  {
    mode: "history",
    Icon: RouteOff,
    tag: "管制叠加",
    name: "仲恺研考 × 广州马拉松",
    text: "指定西南门入校，北门限制通行。检查默认导航落点和临时公交调整。",
    cue: "单门限行",
    source: "历史通知 · 实时查图",
  },
  {
    mode: "multigate",
    Icon: Split,
    tag: "多门分流",
    name: "广工大学城 · 学术年会",
    text: "通知没有指定校门。从地铁或公交下车，分别走哪个入口更近？",
    cue: "按来路选门",
    source: "示例通知 · 实时查图",
  },
  {
    mode: "example",
    Icon: Landmark,
    tag: "校园开放日",
    name: "中大南校园 · 访客接待",
    text: "访客仅限从南门进入。核对到场时间、预约凭证和来宾导航卡。",
    cue: "09:00 前集合",
    source: "示例通知 · 实时查图",
  },
  {
    mode: "fixture",
    Icon: UsersRound,
    tag: "临时减员",
    name: "海岚大学 · 校园创新赛",
    text: "开场前少了一名志愿者。试试调整人手，比较覆盖缺口和绕行代价。",
    cue: "3 人 → 2 人",
    source: "合成演练 · 虚构街区",
  },
] as const;

const roles = [
  {
    Icon: ClipboardList,
    name: "主办方",
    title: "掌握全场",
    text: "对照每条来路的风险，调整人手和指示牌，再核准发布。",
  },
  {
    Icon: UserRound,
    name: "志愿者",
    title: "接收自己的岗位",
    text: "扫码查看班次、站位和引导话术，抵达后回传到岗状态。",
  },
  {
    Icon: Navigation,
    name: "来宾",
    title: "走对最后一段路",
    text: "核对入场时间和凭证，打开高德导航。临时换门后，原码可查看更新。",
  },
];

function SurveyDiagram() {
  return (
    <div className="surveyDiagram" aria-hidden="true">
      <svg viewBox="0 0 244 144" fill="none">
        <g stroke="#577797" opacity=".42" strokeWidth="1.3">
          <path d="M4 94L226 30M0 40L120 6M30 134L240 76M63 6L95 140M12 20L32 112M150 4L186 134M199 11L239 139M94 10L117 87M139 105L152 143" />
          <path d="M24 56L136 24M92 86L237 48M136 126L238 99" strokeWidth="4" />
        </g>
        <g stroke="#61b7ee" strokeWidth="1.3">
          <circle
            cx="133"
            cy="56"
            r="49"
            fill="#5198f6"
            fillOpacity=".08"
            strokeDasharray="4 4"
          />
          <circle cx="133" cy="56" r="33" strokeOpacity=".36" />
          <circle cx="133" cy="56" r="18" strokeOpacity=".55" />
        </g>
        <path
          d="M37 102L83 89L79 72L133 56"
          stroke="#60a3ff"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <g fill="#95c9ff" stroke="#214373">
          <circle cx="37" cy="102" r="6" />
          <circle cx="133" cy="56" r="5" />
        </g>
        <path d="M133 56L192 39" stroke="#ff957a" strokeDasharray="4 4" />
        <circle cx="192" cy="39" r="6" fill="#fb9474" />
      </svg>
      <span>
        <MapPinCheck />
        核对入口
      </span>
    </div>
  );
}
function PostDiagram() {
  return (
    <div className="postDiagram" aria-hidden="true">
      <span>
        <UserRound />
        P1
      </span>
      <i />
      <span>
        <UserRound />
        P2
      </span>
      <i />
      <span>
        <Signpost />
        S1
      </span>
    </div>
  );
}
function How() {
  return (
    <section className="homeSection landWidth" id="how">
      <div className="sectionTitle">
        <div>
          <div className="landKicker">工作流程</div>
          <h2>一份通知，生成到场方案</h2>
        </div>
        <span className="techLine">
          高德 MCP &amp; Skill <i /> LangGraph.js
        </span>
      </div>
      <ol className="stepGrid">
        <li>
          <div className="stepTop">
            <b>01</b>
            <FileText />
          </div>
          <h3>读懂活动通知</h3>
          <p>提取场地、入口、到场时间和凭证要求，保留原文供你复核。</p>
        </li>
        <li className="surveyStep">
          <div>
            <div className="stepTop">
              <b>02</b>
              <ScanLine />
            </div>
            <h3>用高德核查真实入口</h3>
            <p>
              找出周边地铁口、公交站和校门，对照默认导航落点。多门开放时，按来路推荐就近入口。
            </p>
          </div>
          <SurveyDiagram />
        </li>
        <li>
          <div className="stepTop">
            <b>03</b>
            <Route />
          </div>
          <h3>找出易走错的路口</h3>
          <p>对比直达和误走后的折返路线，算清多走的距离和时间。</p>
        </li>
        <li className="planStep">
          <div className="stepTop">
            <b>04</b>
            <Waypoints />
          </div>
          <h3>把有限人手排在关键处</h3>
          <p>输入人手和指示牌数量，比较减员前后的覆盖缺口。</p>
          <PostDiagram />
        </li>
        <li>
          <div className="stepTop">
            <b>05</b>
            <QrCode />
          </div>
          <h3>核准并分发双卡</h3>
          <p>志愿者领个人任务卡，来宾领导航卡。入口变更时，重新核准后更新。</p>
        </li>
      </ol>
    </section>
  );
}
export function Landing({ enter, quick, savedCount, workspaceId }: Props) {
  return (
    <div className="landing">
      <header className="landNav landWidth">
        <Brand />
        <nav className="landLinks" aria-label="首页导航">
          <a href="#how">工作流程</a>
          <a href="#cases">体验案例</a>
          <a href="#roles">角色协同</a>
        </nav>
        <div className="landRight">
          {savedCount > 0 && (
            <span className="wsTag" title={"工作区 #" + workspaceId}>
              {savedCount} 项已保存
            </span>
          )}
          <button className="homeQuiet" onClick={enter}>
            {savedCount ? "回到工作台" : "进入工作台"}
            <ArrowUpRight />
          </button>
        </div>
      </header>
      <main>
        <section className="heroFrame" id="mission">
          <div className="hero landWidth">
            <div className="heroCopy">
              <div className="heroEyebrow">
                <Compass />
                线下活动到场指挥系统
              </div>
              <h1>
                让第一次来的人，
                <br />
                也能走对入口。
              </h1>
              <p className="heroLead">
                粘贴活动通知，引路人 AI
                用高德地图核查入口和来路，找出容易走错的分岔口，帮你安排志愿者和指示牌。
              </p>
              <div className="heroActions">
                <button className="homePrimary" onClick={enter}>
                  {savedCount ? "继续指挥调度" : "粘贴活动通知"}
                  <ArrowRight />
                </button>
                <a className="homeQuiet" href="#cases">
                  体验案例
                  <ArrowDown />
                </a>
              </div>
              <div className="homePerks">
                <span>
                  <Check />
                  免登录使用
                </span>
                <span>
                  <Check />
                  无需配置密钥
                </span>
              </div>
            </div>
            <div className="heroVisual">
              <i />
              <i />
              <i />
              <i />
              <RouteDemo />
            </div>
          </div>
        </section>
        <How />
        <section className="homeSection landWidth" id="cases">
          <div className="sectionTitle">
            <div>
              <div className="landKicker">体验案例</div>
              <h2>遇到这些情况，怎么引路？</h2>
            </div>
            <span className="techLine">选择场景，直接进入工作台</span>
          </div>
          <div className="caseGrid">
            {cases.map(({ mode, Icon, name, text, cue, tag, source }) => (
              <button
                className="sceneCard"
                key={mode}
                data-case={mode}
                onClick={() => quick(mode)}
              >
                <span className="caseMeta">
                  <span>
                    <Icon />
                    {tag}
                  </span>
                  <b>{cue}</b>
                </span>
                <strong>{name}</strong>
                <span className="caseExplain">{text}</span>
                <span className="caseFoot">
                  {source}
                  <ArrowUpRight />
                </span>
              </button>
            ))}
          </div>
        </section>
        <section className="homeSection landWidth" id="roles">
          <div className="sectionTitle">
            <div>
              <div className="landKicker">角色协同</div>
              <h2>从排岗到抵达，每个人都知道下一步</h2>
            </div>
          </div>
          <div className="roleGrid">
            {roles.map(({ Icon, name, title, text }) => (
              <article key={name}>
                <span>
                  <Icon />
                  {name}
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="homeFooter landWidth">
        <Brand />
        <span>高德空间智能开发者大赛 · 形式 B</span>
        <button className="homeQuiet" onClick={enter}>
          进入工作台
          <ArrowUpRight />
        </button>
      </footer>
    </div>
  );
}
