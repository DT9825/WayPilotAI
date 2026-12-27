import { useEffect, useState } from "react";
import {
  ChevronRight,
  FileText,
  History,
  Plus,
  Sparkles,
  SquareStack,
  X,
} from "lucide-react";
import { example, multiGateExample } from "../domain/sample";
import { labels, type Field, type Resources, type View } from "../domain/model";
import {
  Counter,
  FieldInput,
  Next,
  Title,
  CopyButton,
  type PanelProps,
} from "./shared";
export type Draft = {
  notice: string;
  supplement: string;
  resources: Resources;
};
export function Notice({
  draft,
  set,
  start,
  busy,
  live,
}: {
  draft: Draft;
  set: (v: Draft) => void;
  start: (m: View["mode"]) => void;
  busy: boolean;
  live: boolean;
}) {
  const [extra, toggle] = useState(!!draft.supplement);
  return (
    <>
      <div className="pad intro">
        <Title>
          活动通知
          <span className="ai">
            <Sparkles />
            AI 解析
          </span>
        </Title>
        <p className="hint">粘贴通知，核查入口和来路，生成现场布岗方案。</p>
        <div className="notice">
          <textarea
            aria-label="活动通知原文"
            maxLength={5000}
            placeholder={
              "在这里粘贴活动通知…\n\n建议写明场地、入口、到场时间和要求。"
            }
            value={draft.notice}
            onChange={(e) => set({ ...draft, notice: e.target.value })}
          />
          <div className="noticeExamples">
            <span>
              <button
                className="link"
                title="填入中大单门管控示例"
                onClick={() => set({ ...draft, notice: example })}
              >
                <FileText />
                中大 · 单门
              </button>
              <button
                className="link"
                title="填入广工多门分流示例"
                onClick={() => set({ ...draft, notice: multiGateExample })}
              >
                <FileText />
                广工 · 多门
              </button>
            </span>
            <small>{draft.notice.length}/5000</small>
          </div>
        </div>
        <button
          className="link extra"
          onClick={() => {
            toggle(!extra);
            if (extra) set({ ...draft, supplement: "" });
          }}
        >
          {extra ? <X /> : <Plus />}
          {extra ? "移除补充公告" : "添加补充公告"}
        </button>
        {extra && (
          <textarea
            rows={4}
            maxLength={1500}
            placeholder="粘贴临时交通调整、入口变更等补充说明"
            value={draft.supplement}
            onChange={(e) => set({ ...draft, supplement: e.target.value })}
          />
        )}
        <hr />
        <div className="row">
          <h3>可用资源</h3>
          <small>分析后可随时调整</small>
        </div>
        <Counter
          value={draft.resources}
          disabled={busy}
          onChange={(resources) => set({ ...draft, resources })}
        />
        <Next
          onClick={() => start("live")}
          busy={busy}
          disabled={!draft.notice.trim()}
        >
          <Sparkles />
          开始智能分析
        </Next>
        <p className="micro">
          {live
            ? "解析将发送通知至 DeepSeek，请勿粘贴敏感信息。"
            : "在线分析暂不可用，可先体验下方合成推演。"}
        </p>
        <hr />
        <h3>体验案例</h3>
        <button
          className="case"
          disabled={busy}
          onClick={() => start("history")}
        >
          <span>
            <History />
          </span>
          <div>
            <strong>仲恺研考 · 入口核查</strong>
            <small>历史通知 · 实时查询高德</small>
          </div>
          <ChevronRight />
        </button>
        <button
          className="case"
          disabled={busy}
          onClick={() => start("fixture")}
        >
          <span>
            <SquareStack />
          </span>
          <div>
            <strong>海岚大学 · 临时减员</strong>
            <small>合成算例 · 直接体验布岗与发卡</small>
          </div>
          <ChevronRight />
        </button>
      </div>
    </>
  );
}
export function Facts({ e, busy, act, go, notify }: PanelProps) {
  const [form, set] = useState(e.facts);
  useEffect(() => {
    set(e.facts);
  }, [e.id, e.revision]);
  const draft = [
    form.title,
    form.audience + "请从" + form.campus + " " + form.gate + "进入。",
    form.arrival + " 到达" + form.where + "。",
    form.credential,
    form.checkin,
    form.tips,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <>
      <div className="pad">
        <Title>通知核对</Title>
        <details>
          <summary>原文和补充公告</summary>
          <p className="pre">
            {e.notice}\n{e.supplement}
          </p>
        </details>
        <p className="hint">
          点击字段下方的原句核对来源。变更场地或身份将重新调查来路。
        </p>
        {(Object.keys(labels) as Field[]).map((k) => (
          <div key={k}>
            <FieldInput
              label={labels[k]}
              value={form[k]}
              onChange={(v) => set({ ...form, [k]: v })}
              area={form[k].length > 24}
              placeholder={
                k === "credential" ? "无需凭证也请明确填写" : "待补充"
              }
            />
            {e.quotes[k] && (
              <details className="quote">
                <summary>原句 · {e.quotes[k]}</summary>
                {e.quotes[k]}
              </details>
            )}
          </div>
        ))}
        <details>
          <summary>预览修订通知</summary>
          <p className="pre">{draft}</p>
          <CopyButton text={draft} />
        </details>
      </div>
      <div className="foot">
        <Next
          busy={busy}
          onClick={async () => {
            const spatial =
              (["city", "campus", "gate", "wrong"] as const).some(
                (k) => form[k] !== e.facts[k],
              ) || e.phase !== "review";
            const updated = await act(spatial ? "search" : "facts", {
              facts: form,
            });
            if (updated) {
              notify("已保存，请核对入口与路线");
              go(1);
            }
          }}
        >
          保存并核查入口
        </Next>
      </div>
    </>
  );
}
