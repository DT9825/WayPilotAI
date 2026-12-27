import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Compass,
  History,
  LoaderCircle,
  MapPinned,
  Plus,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import {
  type Channel,
  type View,
  type XY,
  type Evidence,
} from "../domain/model";
import { example, multiGateExample } from "../domain/sample";
import {
  api,
  Brand,
  CopyButton,
  FieldInput,
  Next,
  phases,
  showDate,
  Title,
  type PanelProps,
} from "./shared";
import { Facts, Notice, type Draft } from "./Notice";
import { Inspect } from "./Inspect";
import { Command, PlanPanel } from "./Plan";
import { PanelResize } from "./PanelResize";
import { WorkspaceMap } from "./Map";
import { Cards } from "./Cards";
import { Landing } from "./Landing";
type Session = {
  events: { id: string; title: string; mode: string; updated: number }[];
  mapKey: string;
  live: boolean;
  workspaceId?: string;
  workspaceKey?: string;
};
type SavedWs = { id: string; key: string; at: number };
const tabs = ["活动通知", "路口核查", "布岗推演", "任务卡"];
const seed = (): Draft => ({
  notice: "",
  supplement: "",
  resources: { people: 3, signs: 1, strategy: "risk" },
});
const processing = (v?: View) =>
  !!v && ["parse", "gates", "survey", "routes", "solve"].includes(v.phase);
function rememberWorkspace(s: Session): SavedWs[] {
  try {
    const list: SavedWs[] = JSON.parse(
      localStorage.getItem("waypilot_ws") || "[]",
    );
    if (!s.workspaceId || !s.workspaceKey) return list;
    const next = [
      { id: s.workspaceId, key: s.workspaceKey, at: Date.now() },
      ...list.filter((x) => x.id !== s.workspaceId),
    ].slice(0, 8);
    localStorage.setItem("waypilot_ws", JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
function WorkspaceModal({
  session,
  hide,
  onSwitch,
}: {
  session: Session;
  hide: () => void;
  onSwitch: (s: Session) => void;
}) {
  const [saved, setSaved] = useState<SavedWs[]>(() =>
    rememberWorkspace(session),
  );
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  async function runSwitch(action: "new" | "switch", key?: string) {
    setBusy(true);
    setErr("");
    try {
      const s = await api<Session>("workspace", { action, key });
      setSaved(rememberWorkspace(s));
      onSwitch(s);
      hide();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "切换失败");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cover" onClick={hide}>
      <aside className="drawer" onClick={(v) => v.stopPropagation()}>
        <Title
          badge={
            <button className="icon" onClick={hide}>
              <X />
            </button>
          }
        >
          工作区与用户切换
        </Title>
        <div className="wsCard">
          <strong>当前身份：工作区 #{session.workspaceId || "默认"}</strong>
          <p>
            <strong>活动自动保存</strong>
            　您新建的所有活动与布岗方案均实时保存在云端（保留 90
            天）。关闭网页后重新打开本链接，即可从左上角活动列表继续操作。
          </p>
        </div>
        <div className="row">
          <h4>切换其他用户 / 新建独立工作区</h4>
        </div>
        <p className="hint">
          多主办方共用一台电脑或需从零演示时，可一键创建隔离的新用户工作区，并随时切回。
        </p>
        <button
          className="light wide"
          disabled={busy}
          onClick={() => runSwitch("new")}
        >
          <Plus />
          新建独立用户工作区（切换新用户）
        </button>
        {saved.length > 1 && (
          <div className="wsList">
            {saved.map((w) => (
              <button
                key={w.id}
                disabled={busy || w.id === session.workspaceId}
                className={
                  "wsItem " + (w.id === session.workspaceId ? "active" : "")
                }
                onClick={() => runSwitch("switch", w.key)}
              >
                <span>工作区 #{w.id}</span>
                <small>
                  {w.id === session.workspaceId ? "当前使用中" : "点击切回"}
                </small>
              </button>
            ))}
          </div>
        )}
        <hr />
        <h4>跨浏览器 / 跨设备漫游通行码</h4>
        <p className="hint">
          复制下方通行码，在另一台电脑粘贴即可找回当前工作区的全部任务：
        </p>
        {session.workspaceKey && (
          <>
            <div className="wsKeyBox">{session.workspaceKey}</div>
            <CopyButton
              text={session.workspaceKey}
              label="复制当前工作区通行码"
            />
          </>
        )}
        <FieldInput
          label="填入已有工作区通行码"
          value={code}
          onChange={setCode}
          placeholder="粘贴 64 位工作区通行码"
        />
        {err && <p className="alert">{err}</p>}
        <button
          className="light wide"
          disabled={busy || !code.trim()}
          onClick={() => runSwitch("switch", code)}
        >
          恢复并切换至该工作区
        </button>
      </aside>
    </div>
  );
}
function Logs({
  e,
  hide,
  hasMap,
}: {
  e?: View;
  hide: () => void;
  hasMap: boolean;
}) {
  const [log, set] = useState<Evidence[]>([]);
  useEffect(() => {
    if (e)
      fetch("/api/v1/events/" + e.id + "/log")
        .then((r) => r.text())
        .then((t) =>
          set(
            t
              .split("\n")
              .filter((x) => x.startsWith("data: "))
              .map((x) => JSON.parse(x.slice(6))),
          ),
        )
        .catch(() => set([]));
  }, [e]);
  const entries = [
    ...(log.length === e?.log.length ? log : e?.log || []),
  ].reverse();
  const has = (re: RegExp) => entries.some((l) => l.ok && re.test(l.tool));
  const caps = [
    ["DeepSeek Flash", has(/DeepSeek/)],
    ["高德 MCP", has(/^MCP/)],
    ["amap-lbs-skill", has(/^Skill/)],
    ["高德 Web API", has(/^Web/)],
    ["高德 JS 2.0", hasMap && e?.mode !== "fixture"],
  ] as const;
  return (
    <div className="cover" onClick={hide}>
      <aside className="drawer" onClick={(v) => v.stopPropagation()}>
        <Title
          badge={
            <button className="icon" onClick={hide}>
              <X />
            </button>
          }
        >
          分析记录
        </Title>
        <p className="hint">
          WayPilot 1.0 · LangGraph.js · {e ? "修订 " + e.revision : "暂无分析"}{" "}
          · 预算保护线 18 元
        </p>
        {e && (
          <div className="capBar">
            {caps.map(([name, ok]) => (
              <span key={name} className={ok ? "on" : ""}>
                {ok ? "✓ " : ""}
                {name}
              </span>
            ))}
          </div>
        )}
        {entries.map((l, i) => (
          <div className="log" key={i}>
            {l.ok ? <Check /> : <TriangleAlert className="warn" />}
            <div>
              <strong>{l.tool}</strong> <small>{l.ms} ms</small>
              <p>{l.detail}</p>
              <small>
                {showDate(l.time)} · {l.run.slice(0, 8)}
              </small>
            </div>
          </div>
        ))}
      </aside>
    </div>
  );
}
function Progress({ e, act }: { e: View; act: PanelProps["act"] }) {
  const current = ["parse", "gates", "survey", "routes", "solve"].indexOf(
    e.phase,
  );
  return (
    <div className="pad">
      <Title>到场分析</Title>
      <p className="hint">{e.facts.title || "正在读取活动通知…"}</p>
      <div className="process">
        {(["parse", "gates", "survey", "routes", "solve"] as const).map(
          (k, i) => (
            <div key={k} className={current === i ? "doing" : ""}>
              {i === current ? (
                <LoaderCircle className="spin" />
              ) : i < current ? (
                <Check />
              ) : (
                <span>{i + 1}</span>
              )}
              {phases[k]}{" "}
              {i === 3 && e.origins.length > 0
                ? e.routes.length + "/" + e.origins.length
                : ""}
            </div>
          ),
        )}
      </div>
      {e.log.slice(-3).map((l, i) => (
        <p key={i} className="hint">
          {l.tool} · {l.detail}
        </p>
      ))}
      <button className="link" onClick={() => act("cancel")}>
        取消本次分析
      </button>
    </div>
  );
}
export function App() {
  const [session, update] = useState<Session>({
    events: [],
    mapKey: "",
    live: false,
  });
  const [landing, setLanding] = useState(() => location.hash !== "#app");
  const [wsModal, setWsModal] = useState(false);
  const [e, set] = useState<View>(),
    [draft, edit] = useState(seed),
    [tab, change] = useState(0),
    [channel, setChannel] = useState<Channel>("guest"),
    [focus, select] = useState(""),
    [busy, wait] = useState(false),
    [menu, open] = useState(false),
    [log, logs] = useState(false),
    [folded, fold] = useState(false),
    [msg, show] = useState(""),
    [halt, stop] = useState(false);
  const [pin, pick] = useState<{ fn: (p: XY) => void }>(),
    [highlight, mark] = useState<XY[]>();
  const panel = useRef<HTMLElement>(null),
    timer = useRef<number>(0),
    generation = useRef(0);
  function notify(s: string) {
    show(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => show(""), 5400);
  }
  function go(i: number) {
    change(i);
    if (i !== 1) select("");
    fold(false);
    panel.current?.scrollTo(0, 0);
  }
  function receive(v: View) {
    set((old) => (old?.id === v.id && old.revision > v.revision ? old : v));
    localStorage.setItem("waypilot", v.id);
  }
  async function load(id?: string) {
    const n = ++generation.current;
    open(false);
    stop(false);
    select("");
    wait(false);
    if (!id) {
      localStorage.removeItem("waypilot");
      set(undefined);
      go(0);
      edit(seed());
      return;
    }
    try {
      const next = await api<View>("events/" + id);
      if (n !== generation.current) return;
      receive(next);
      go(next.phase === "review" ? 2 : 1);
    } catch {
      notify("无法打开此活动，请新建或刷新。");
    }
  }
  useEffect(() => {
    api<Session>("session")
      .then((s) => {
        update(s);
        rememberWorkspace(s);
        const id = localStorage.getItem("waypilot");
        if (!generation.current && id && s.events.some((v) => v.id === id))
          load(id);
      })
      .catch(() => notify("服务连接失败，请刷新页面"));
  }, []);
  useEffect(() => {
    if (menu)
      api<Session>("session")
        .then(update)
        .catch(() => notify("无法读取历史活动"));
  }, [menu]);
  useEffect(() => {
    if (!e || tab !== 3 || !e.staff || busy) return;
    const id = setInterval(async () => {
      if (document.hidden) return;
      try {
        const fresh = await api<View>("events/" + e.id);
        if (fresh.revision === e.revision)
          set((x) =>
            x?.id === e.id && x?.revision === fresh.revision ? fresh : x,
          );
      } catch {}
    }, 6500);
    return () => clearInterval(id);
  }, [e?.id, e?.revision, tab, busy]);
  useEffect(() => {
    if (focus || e?.phase === "review" || e?.phase === "choose")
      panel.current?.scrollTo(0, 0);
  }, [focus, e?.phase]);
  async function run(v: View, n: number) {
    let current = v;
    while (n === generation.current && processing(current)) {
      current = await api<View>("events/" + v.id, {
        kind: "advance",
        revision: current.revision,
        run: current.run,
      });
      if (n !== generation.current) return;
      receive(current);
    }
    if (n === generation.current) {
      select("");
      go(1);
    }
  }
  function handle(err: unknown) {
    notify(err instanceof Error ? err.message : "网络异常，请刷新重试");
    stop(true);
  }
  async function start(mode: View["mode"], override?: Partial<Draft>) {
    const n = ++generation.current;
    wait(true);
    stop(false);
    const payload = { ...draft, ...override };
    if (override) edit(payload);
    try {
      const v = await api<View>("events", { ...payload, mode });
      if (n !== generation.current) return;
      receive(v);
      select("");
      go(mode === "fixture" ? 2 : 1);
      if (processing(v)) await run(v, n);
    } catch (err) {
      if (n === generation.current) handle(err);
    } finally {
      if (n === generation.current) wait(false);
    }
  }
  function enterApp() {
    setLanding(false);
    history.replaceState(null, "", "#app");
    window.scrollTo(0, 0);
  }
  function openHome() {
    setLanding(true);
    history.replaceState(null, "", location.pathname);
    window.scrollTo(0, 0);
  }
  const act: PanelProps["act"] = async (kind, body = {}) => {
    if (!e || (busy && kind !== "cancel")) return;
    const n = ++generation.current;
    wait(true);
    stop(false);
    try {
      const v = await api<View>("events/" + e.id, {
        ...body,
        kind,
        revision: e.revision,
        run: e.run,
      });
      if (n !== generation.current) return;
      receive(v);
      if (processing(v)) await run(v, n);
      return v;
    } catch (err) {
      if (n === generation.current) handle(err);
    } finally {
      if (n === generation.current) wait(false);
    }
  };
  const props: PanelProps = {
    e: e!,
    act,
    busy,
    tab,
    go,
    focus,
    select,
    pick: (fn) => {
      pick({ fn });
      if (innerWidth < 760) fold(true);
    },
    notify,
  };
  const running = processing(e);
  const ready = e?.phase === "review";
  const label = e?.facts.title || (!e ? "新建活动" : "活动草稿");
  if (landing)
    return (
      <Landing
        enter={enterApp}
        savedCount={session.events.length}
        workspaceId={session.workspaceId}
        quick={(kind) => {
          enterApp();
          if (kind === "example")
            void start("live", { notice: example, supplement: "" });
          else if (kind === "multigate")
            void start("live", { notice: multiGateExample, supplement: "" });
          else void start(kind);
        }}
      />
    );
  return (
    <main className="app">
      <header className="nav">
        <Brand />
        <div className="events">
          <button onClick={() => open(!menu)}>
            <span>{label}</span>
            <ChevronDown />
          </button>
          {menu && (
            <>
              <div className="outside" onClick={() => open(false)} />
              <div className="menu">
                <button onClick={() => load()}>
                  <Plus />
                  新建活动
                </button>
                {session.events.map((v) => (
                  <button key={v.id} onClick={() => load(v.id)}>
                    <History />
                    <div>
                      {v.title || "未命名活动"}
                      <small>{showDate(v.updated)}</small>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <nav>
          {tabs.map((t, i) => (
            <button
              key={i}
              className={tab === i ? "current" : ""}
              onClick={() => {
                if ((i > 0 && !e) || (i > 1 && !ready))
                  return notify("请先完成活动通知和入口核查");
                select("");
                go(i);
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        <button
          className="homeLink"
          title="查看项目介绍封面"
          onClick={openHome}
        >
          <Compass />
          <span>项目首页</span>
        </button>
        <button className="record" title="分析记录" onClick={() => logs(true)}>
          <Clock3 />
          <span>分析记录</span>
        </button>
        <button
          className="wsBtn"
          title="云端自动保存 · 点击切换用户工作区"
          onClick={() => setWsModal(true)}
        >
          <Users />
          <span>工作区 #{session.workspaceId || "本地"}</span>
        </button>
      </header>
      <div className="stage">
        <WorkspaceMap
          e={e}
          tab={tab}
          focus={focus}
          select={(s) => {
            if (
              tab === 0 ||
              tab === 3 ||
              (s.length > 3 && !s.startsWith("gate:"))
            )
              go(1);
            select(s);
            fold(false);
          }}
          mapKey={session.mapKey}
          highlight={highlight}
          folded={folded}
          onPick={
            pin
              ? (p) => {
                  pin.fn(p);
                  pick(undefined);
                  fold(false);
                }
              : undefined
          }
          cancel={() => {
            pick(undefined);
            fold(false);
          }}
        />
        <section
          id="work-panel"
          className={"panel " + (folded ? "folded" : "")}
          ref={panel}
        >
          <button className="handle" onClick={() => fold(!folded)}>
            {folded ? (
              <>
                <ChevronUp />
                展开{tabs[tab]}
              </>
            ) : (
              <ChevronDown />
            )}
          </button>
          {e?.mode === "history" && (
            <div className="ribbon">历史回放 · 当前路线不代表考试当日路况</div>
          )}
          {e?.mode === "fixture" && (
            <div className="ribbon">合成算例 · 海岚大学为虚构场地</div>
          )}
          {!e ? (
            <Notice
              draft={draft}
              set={edit}
              start={start}
              busy={busy}
              live={session.live}
            />
          ) : running ? (
            <>
              {busy && !halt ? (
                <Progress e={e} act={act} />
              ) : (
                <div className="pad">
                  <Title>分析已保存</Title>
                  <p>{phases[e.phase]}</p>
                  <Next onClick={() => act("advance")}>继续分析</Next>
                </div>
              )}
            </>
          ) : tab === 0 ? (
            <Facts key={e.id + ":" + e.revision} {...props} />
          ) : e.phase === "failed" || e.phase === "cancelled" ? (
            <div className="pad">
              <Title>{phases[e.phase]}</Title>
              <p>{e.issue}</p>
              <Next onClick={() => go(0)}>手动补录并继续</Next>
              <button
                className="link extra"
                onClick={() => {
                  edit({
                    notice: e.notice,
                    supplement: e.supplement,
                    resources: e.resources,
                  });
                  set(undefined);
                  go(0);
                }}
              >
                返回原文重试
              </button>
            </div>
          ) : tab === 1 ? (
            <Inspect key={e.id + e.gateVersion} {...props} highlight={mark} />
          ) : tab === 2 ? (
            <PlanPanel {...props} />
          ) : (
            <Cards
              key={
                e.id +
                ":" +
                e.gateVersion +
                ":" +
                (e.solution.plans[e.resources.strategy]?.ids.join(",") || "")
              }
              {...props}
              channel={channel}
              setChannel={setChannel}
            />
          )}
        </section>
        <PanelResize />
        {ready && (tab === 1 || tab === 2) && !pin && <Command {...props} />}
        {!e && session.mapKey && (
          <div className="welcomeMap">
            <MapPinned />
            广州 · 地图预览
            <span />
            分析后定位活动场地
          </div>
        )}
        {msg && (
          <button className="toast" onClick={() => show("")}>
            {msg}
            <X />
          </button>
        )}
      </div>
      {log && <Logs e={e} hide={() => logs(false)} hasMap={!!session.mapKey} />}
      {wsModal && (
        <WorkspaceModal
          session={session}
          hide={() => setWsModal(false)}
          onSwitch={(s) => {
            update(s);
            localStorage.removeItem("waypilot");
            set(undefined);
            go(0);
            edit(seed());
            if (s.events[0]) void load(s.events[0].id);
            notify("已切换至工作区 #" + s.workspaceId);
          }}
        />
      )}
    </main>
  );
}
