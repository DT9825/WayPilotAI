import { useState } from "react";
import {
  ArrowUp,
  ChevronRight,
  LoaderCircle,
  LockKeyhole,
  MessageSquareText,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import {
  diff,
  minute,
  originNames,
  postRole,
  selected,
  strategyNames,
  travelLabel,
  type View,
  type Strategy,
  type Plan,
} from "../domain/model";
import {
  Badge,
  CopyButton,
  Counter,
  Next,
  Title,
  type PanelProps,
} from "./shared";
export function remedy(e: View, plan?: Plan) {
  const dest = e.multiGate ? "就近推荐入口" : e.gate?.name || "指定入口";
  return plan?.missed.length
    ? "从" +
        originNames(e, plan.missed) +
        "出发的来宾请注意，沿途部分路口暂无现场引导。请认准" +
        dest +
        "，出发前查看最新导航卡。"
    : "所有纳入的来路均有候选引导岗。";
}
export function PlanPanel({ e, act, busy, focus, select, go }: PanelProps) {
  const { resources: r, solution: s } = e,
    plan = selected(e),
    base = e.staff?.gateVersion === e.gateVersion ? e.staff.plan : e.lastPlan,
    change = diff(base, plan);
  const total = e.origins.length,
    used = plan?.ids || [];
  const [show, set] = useState(false);
  function strategy(k: Strategy) {
    act("resources", { resources: { ...r, strategy: k } });
  }
  return (
    <>
      <div className="pad">
        <Title
          badge={
            <span className="status">
              {travelLabel[e.travel || "walk"]} · 推演草稿
            </span>
          }
        >
          布岗推演
        </Title>
        <p className="hint">
          {e.facts.shift || "班次待定"}　·　{e.gate?.name}
        </p>
        <Counter
          value={r}
          onChange={(resources) => act("resources", { resources })}
          disabled={busy}
        />
        <div className="seg">
          {(["risk", "coverage"] as const).map((k) => (
            <button
              disabled={busy}
              key={k}
              className={r.strategy === k ? "on" : ""}
              onClick={() => strategy(k)}
            >
              {k === "risk" ? "优先减少绕行" : "优先覆盖更多来路"}
            </button>
          ))}
        </div>
        {s.error ? (
          <div className="alert">{s.error}</div>
        ) : (
          plan && (
            <>
              <div className="metric">
                <div>
                  <span>COVERAGE</span>
                  <strong>
                    {plan.covered.length} <i>/ {total}</i>
                  </strong>
                  <small>预计覆盖来路</small>
                </div>
                <div>
                  <span>DETOUR RISK</span>
                  <strong>{minute(plan.worst)}</strong>
                  <small>最大已知遗漏绕行</small>
                </div>
              </div>
              <div className="bars">
                {e.origins.map((o) => (
                  <button
                    aria-label={o.name}
                    title={o.name}
                    key={o.id}
                    onClick={() => {
                      go(1);
                      select(o.id);
                    }}
                    className={plan.covered.includes(o.id) ? "filled" : ""}
                  />
                ))}
              </div>
              {plan.missed.length ? (
                <p className="gap">
                  缺口 · {originNames(e, plan.missed)}
                  {plan.unknown.length
                    ? "（" + plan.unknown.length + " 条代价未知）"
                    : ""}
                </p>
              ) : (
                <p className="good">当前方案覆盖全部纳入来路</p>
              )}
              {s.limited && (
                <p className="hint">遗漏代价不可比，按覆盖数排序。</p>
              )}
              {base && (
                <div className="changes">
                  {change.keep.length
                    ? "保留 " + change.keep.join("、") + "　"
                    : ""}
                  {change.drop.length
                    ? "撤下 " + change.drop.join("、") + "　"
                    : ""}
                  {change.add.length ? "新增 " + change.add.join("、") : ""}
                </div>
              )}
              <div className="symbolKey">
                <span>
                  <b>P</b> 志愿者人岗
                </span>
                <span>
                  <b>S</b> 指示牌立牌岗
                </span>
                <span>空心红框 = 当前未启用</span>
              </div>
              {e.posts.map((p) => (
                <button
                  key={p.id}
                  className={
                    "case postRow " + (focus === p.id ? "selected" : "")
                  }
                  onClick={() => (focus === p.id ? go(1) : select(p.id))}
                >
                  <Badge id={p.id} off={!used.includes(p.id)} />
                  <div>
                    <strong>
                      {p.name}
                      <span
                        className={
                          "roleTag" + (p.id.startsWith("S") ? " sign" : "")
                        }
                      >
                        {postRole(p.id)}
                      </span>
                    </strong>
                    {focus === p.id && <small>{p.facing} · 再点查看依据</small>}
                  </div>
                  {p.rule === "lock" && <LockKeyhole />}
                  <small>
                    {p.rule === "ban"
                      ? "禁用"
                      : !used.includes(p.id)
                        ? "未选"
                        : p.verified
                          ? "已核验"
                          : "待核验"}
                  </small>
                  <ChevronRight />
                </button>
              ))}
              <div className="linkStack">
                <button className="link extra" onClick={() => set(!show)}>
                  {show ? "收起" : "对比方案与计算依据"}
                  <ChevronRight />
                </button>
                {show && (
                  <div className="explain">
                    <p>
                      枚举 {2 ** e.posts.length} 种组合，{s.count}{" "}
                      种可行。相同来路只计一次，按现场核验后执行。
                    </p>
                    {(["risk", "coverage", "near", "stable"] as const).map(
                      (k) => {
                        const q = s.plans[k];
                        if (!q || (k === "stable" && !e.staff)) return null;
                        return (
                          <button
                            className="compare"
                            key={k}
                            disabled={busy}
                            onClick={() => strategy(k)}
                          >
                            <div>
                              <b>
                                {strategyNames[k]} {r.strategy === k ? "✓" : ""}
                              </b>
                              <small>{q.ids.join(" · ") || "空岗"}</small>
                            </div>
                            {q.covered.length}/{total}　{minute(q.worst)}
                          </button>
                        );
                      },
                    )}
                    {s.plans.risk?.ids.join() ===
                      s.plans.coverage?.ids.join() && (
                      <small>两种主要策略在当前资源下结果相同。</small>
                    )}
                  </div>
                )}
                {plan.missed.length > 0 && (
                  <details>
                    <summary>缺口补救 · 群通知</summary>
                    <p>{remedy(e, plan)}</p>
                    <CopyButton text={remedy(e, plan)} />
                  </details>
                )}
              </div>
            </>
          )
        )}
        <button
          className="link stack"
          onClick={() => {
            select("");
            go(1);
          }}
        >
          <Shuffle />
          调整入口与岗位
        </button>
      </div>
      <div className="foot">
        <Next onClick={() => go(3)}>核对任务与发布</Next>
      </div>
    </>
  );
}
export function Command({ e, act, busy, tab, go, select, notify }: PanelProps) {
  const [input, set] = useState(""),
    [openChat, setOpenChat] = useState(false),
    [mobileOpen, setMobileOpen] = useState(false);
  const turns = e.chat || [];
  async function askAI(raw: string) {
    const q = raw.trim();
    if (!q || busy) return;
    if (/^(换门|改门|换入口)$/.test(q)) {
      select("");
      go(1);
      notify("可点击右上角“微调入口”更改位置");
      set("");
      setMobileOpen(false);
      return;
    }
    if (/^(班次|话术|发码|二维码)$/.test(q)) {
      go(3);
      set("");
      setMobileOpen(false);
      return;
    }
    set("");
    setOpenChat(true);
    await act("ask", { question: q });
  }
  const prompts = e.multiGate
    ? [
        "地铁与各向公交分别走哪个门最近？",
        "志愿者和指示牌分别放在哪几个门最合理？",
        "自驾或网约车推荐定位哪个门？",
      ]
    : tab === 1
      ? [
          "为什么陌生来宾容易走错门？",
          "哪条来路走错代价最大？",
          e.facts.restriction
            ? "交通调整对来宾有什么影响？"
            : "哪些站点无需安排人手？",
        ]
      : [
          "少 1 名志愿者该保哪岗？",
          "帮我分析当前遗漏风险与补救话术",
          "改成优先覆盖更多来路",
        ];
  const holder = e.multiGate
    ? "问 AI，不同来路如何选门？"
    : tab === 1
      ? "问 AI，哪个路口最容易走错？"
      : "问 AI，少 1 名志愿者怎么排？";
  return (
    <>
      {mobileOpen && (
        <div
          className="aiBackdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <button
        type="button"
        className={"aiFab" + (mobileOpen ? " open" : "")}
        aria-label={
          mobileOpen ? "收起 AI 现场指挥顾问" : "打开 AI 现场指挥顾问"
        }
        aria-expanded={mobileOpen}
        onClick={() => {
          setMobileOpen((v) => !v);
          if (!mobileOpen && turns.length) setOpenChat(true);
        }}
      >
        {mobileOpen ? <X /> : <Sparkles />}
        <span>{mobileOpen ? "收起" : "问 AI"}</span>
        {!mobileOpen && turns.length > 0 && <b>{turns.length}</b>}
      </button>
      <div className={"aiDock" + (mobileOpen ? " mobileOpen" : "")}>
        <div className="aiMobileHead">
          <span>
            <Sparkles />
            引路人 AI 现场指挥顾问
          </span>
          <button
            type="button"
            className="icon"
            aria-label="收起 AI 面板"
            onClick={() => setMobileOpen(false)}
          >
            <X />
          </button>
        </div>
        {openChat && turns.length > 0 && (
          <div className="aiChatCard">
            <div className="aiChatHead">
              <span>
                <Sparkles />
                引路人 AI 现场指挥顾问（DeepSeek 实时研判）
              </span>
              <button
                className="icon"
                title="收起对话"
                onClick={() => setOpenChat(false)}
              >
                <X />
              </button>
            </div>
            {turns.slice(-3).map((t, i) => (
              <div key={i} className="aiTurn">
                <p className="q">问：{t.q}</p>
                <p className="a">{t.a}</p>
                {t.act && <span className="actBadge">已联动执行：{t.act}</span>}
              </div>
            ))}
          </div>
        )}
        <div className="aiChips">
          {turns.length > 0 && !openChat && (
            <button type="button" onClick={() => setOpenChat(true)}>
              <MessageSquareText />
              展开 AI 顾问回答（{turns.length}）
            </button>
          )}
          {prompts.map((p, i) => (
            <button
              key={p}
              title={p}
              aria-label={p}
              type="button"
              disabled={busy}
              onClick={() => askAI(p)}
            >
              {
                (e.multiGate
                  ? ["不同来路选哪扇门", "如何分配迎宾岗", "自驾定位到哪里"]
                  : tab === 1
                    ? [
                        "为什么容易走错门",
                        "哪条来路绕行最远",
                        e.facts.restriction ? "管制影响" : "哪些站点免设岗",
                      ]
                    : ["少一人该保哪岗", "缺口与补救话术", "优先覆盖来路"])[i]
              }
            </button>
          ))}
        </div>
        <form
          className="command"
          onSubmit={(v) => {
            v.preventDefault();
            void askAI(input);
          }}
        >
          <Sparkles />
          <input
            aria-label="询问 AI 空间顾问"
            placeholder={holder}
            value={input}
            onChange={(ev) => set(ev.target.value)}
            onFocus={() => {
              if (turns.length) setOpenChat(true);
            }}
          />
          <button aria-label="发送指令" disabled={busy || !input.trim()}>
            {busy ? <LoaderCircle className="spin" /> : <ArrowUp />}
          </button>
        </form>
      </div>
    </>
  );
}
