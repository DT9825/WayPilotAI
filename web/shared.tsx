import {
  ArrowRight,
  Bus,
  CarFront,
  MapPin,
  TramFront,
  Check,
  ChevronLeft,
  Copy,
  LoaderCircle,
  Minus,
  Plus,
  Signpost,
  Users,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import type { View, Resources, XY, Place } from "../domain/model";
export type Act = (kind: string, body?: object) => Promise<View | undefined>;
export type PanelProps = {
  e: View;
  act: Act;
  busy: boolean;
  tab: number;
  go: (i: number) => void;
  focus: string;
  select: (s: string) => void;
  pick: (fn: (xy: XY) => void) => void;
  notify: (s: string) => void;
};
export const phases = {
  parse: "理解通知与补充公告",
  gates: "匹配场地与出入口",
  choose: "等待确认入口",
  survey: "核查地铁口与公交站",
  routes: "对比步行路线",
  solve: "计算岗位组合",
  review: "等待复核",
  failed: "分析中断",
  cancelled: "分析已取消",
};
export async function api<T>(
  path: string,
  data?: unknown,
  task?: string,
): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(data ? { "Idempotency-Key": crypto.randomUUID() } : {}),
      ...(task ? { "X-Task": task } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(95000),
  });
  const json = (await response.json()) as T & { message?: string };
  if (!response.ok) throw new Error(json.message || "服务连接异常");
  return json;
}
export function OriginIcon({ kind }: { kind: Place["kind"] }) {
  const Icon =
    kind === "metro"
      ? TramFront
      : kind === "parking"
        ? CarFront
        : kind === "bus"
          ? Bus
          : MapPin;
  return <Icon aria-hidden="true" />;
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/logo.svg" alt="" />
      引路人{" "}
      <span>
        WayPilot <b>AI</b>
      </span>
    </div>
  );
}
export function Title({
  children,
  back,
  badge,
}: {
  children: ReactNode;
  back?: () => void;
  badge?: ReactNode;
}) {
  return (
    <div className="title">
      {back && (
        <button className="icon" title="返回" onClick={back}>
          <ChevronLeft />
        </button>
      )}
      <h2>{children}</h2>
      {badge}
    </div>
  );
}
export function Next({
  children,
  onClick,
  disabled,
  busy,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <button className="primary" disabled={busy || disabled} onClick={onClick}>
      {children}
      {busy ? <LoaderCircle className="spin" /> : <ArrowRight />}
    </button>
  );
}
export function CopyButton({
  text,
  label = "复制",
}: {
  text: string;
  label?: string;
}) {
  const [done, set] = useState(false);
  return (
    <button
      className="light"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(true);
          setTimeout(() => set(false), 1800);
        } catch {
          prompt("请手动复制", text);
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {done ? "已复制" : label}
    </button>
  );
}
export function Counter({
  value,
  onChange,
  disabled,
}: {
  value: Resources;
  onChange: (r: Resources) => void;
  disabled?: boolean;
}) {
  return (
    <div className="counters">
      {(["people", "signs"] as const).map((k) => {
        const label = k === "people" ? "志愿者" : "指示牌";
        return (
          <div key={k}>
            <strong>
              {k === "people" ? <Users /> : <Signpost />}
              {label}
            </strong>
            <div className="stepper">
              <button
                aria-label={"减少" + label}
                disabled={disabled || !value[k]}
                onClick={() => onChange({ ...value, [k]: value[k] - 1 })}
              >
                <Minus />
              </button>
              <b>{value[k]}</b>
              <button
                aria-label={"增加" + label}
                disabled={disabled || value[k] >= 99}
                onClick={() => onChange({ ...value, [k]: value[k] + 1 })}
              >
                <Plus />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function Badge({ id, off = false }: { id: string; off?: boolean }) {
  return (
    <span
      className={
        "badge " + (id.startsWith("S") ? "square " : "") + (off ? "off" : "")
      }
    >
      {id}
    </span>
  );
}
export function FieldInput({
  label,
  value,
  onChange,
  placeholder,
  area = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  area?: boolean;
}) {
  return (
    <label className="field">
      {label}
      {area ? (
        <textarea
          rows={3}
          value={value}
          maxLength={300}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          value={value}
          maxLength={300}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
export function CheckRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  );
}
export function showDate(time: number) {
  return new Date(time).toLocaleString("zh-CN", {
    hour12: false,
    timeZone: "Asia/Shanghai",
  });
}
