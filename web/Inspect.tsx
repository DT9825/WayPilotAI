import { useEffect, useState } from "react";
import {
  Bike,
  ChevronRight,
  Footprints,
  MapPin,
  MapPinned,
  Plus,
  RefreshCw,
  Route as RouteIcon,
  Shuffle,
  Sparkles,
} from "lucide-react";
import {
  distText,
  minute,
  postRole,
  travelLabel,
  type View,
  type XY,
  type Place,
  type Post,
  type Route,
} from "../domain/model";
import { coord } from "../domain/space";
import {
  CopyButton,
  OriginIcon,
  Title,
  FieldInput,
  CheckRow,
  Next,
  Badge,
  showDate,
  type PanelProps,
} from "./shared";
export type Highlight = (x?: XY[]) => void;
const mapPoint = (p?: XY) => p?.join(",") || "";
function Point({
  label,
  value,
  onChange,
  pick,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  pick: PanelProps["pick"];
}) {
  return (
    <div className="point">
      <FieldInput
        label={label}
        value={value}
        placeholder="经度,纬度"
        onChange={onChange}
      />
      <button
        className="light"
        onClick={() => pick((x) => onChange(x.join(",")))}
      >
        <MapPin />
        地图选点
      </button>
    </div>
  );
}
export function Gate({
  e,
  act,
  busy,
  pick,
  focus,
  select,
  go,
  back,
  highlight,
}: PanelProps & { back?: () => void; highlight: Highlight }) {
  const [g, setG] = useState(back ? "" : mapPoint(e.gate?.xy)),
    [w, setW] = useState(back ? mapPoint(e.gate?.xy) : "");
  const [gate, setGate] = useState(back ? "" : e.facts.gate),
    [wrong, setWrong] = useState(back ? e.gate?.name || "" : e.facts.wrong);
  const [target, aim] = useState(0);
  const choose = (p: Place) => {
    if (!target) {
      setG(mapPoint(p.xy));
      setGate(p.name);
      aim(1);
    } else {
      setW(mapPoint(p.xy));
      setWrong(p.name);
    }
  };
  useEffect(() => {
    highlight([coord(g), coord(w)] as XY[]);
    return () => highlight(undefined);
  }, [g, w]);
  useEffect(() => {
    if (focus.startsWith("gate:")) {
      const p = e.gates[Number(focus.split(":")[1])];
      if (p) choose(p);
      select("");
    }
  }, [focus]);
  return (
    <>
      <div className="pad">
        <Title back={back}>{back ? "调整入口" : "确认活动入口"}</Title>
        <div className="lead">
          <MapPinned />
          <div>
            <strong>{e.facts.campus || "尚未识别场地"}</strong>
            <p>
              {e.facts.city} · {e.facts.gate || "请补充门名"}{" "}
              {e.facts.wrong && " / 易误到 " + e.facts.wrong}
            </p>
          </div>
        </div>
        {e.facts.restriction && <p className="alert">{e.facts.restriction}</p>}
        {e.gates.filter((x) => !/车场/.test(x.source)).length >= 2 && (
          <button
            className="light wide"
            disabled={busy}
            onClick={async () => {
              if (await act("multigate")) back?.();
            }}
          >
            <Shuffle />
            不限唯一入口 · 按地铁/公交/自驾来向自动就近推荐多门
          </button>
        )}
        <p className="hint">
          {back
            ? "预览换门不会更改已发布的导航。"
            : "高德引导点可能与指定入口不同。请按门名和实际位置选点，车场出入口需核实步行权限。"}
        </p>
        <div className="seg">
          {["指定入口", "误到假设"].map((s, i) => (
            <button
              key={s}
              className={target === i ? "on" : ""}
              onClick={() => aim(i)}
            >
              {s}
              {(i ? w : g) && " ✓"}
            </button>
          ))}
        </div>
        <div className="choices">
          {e.gates.map((p, i) => (
            <button
              key={i}
              className={
                "choice " +
                (mapPoint(p.xy) === (target ? w : g) ? "chosen" : "")
              }
              onClick={() => choose(p)}
            >
              <b>{i + 1}</b>
              <div>
                {p.name}
                <small>
                  {p.source} · {p.address}
                </small>
              </div>
            </button>
          ))}
        </div>
        {!e.gates.length && (
          <button className="link" onClick={() => go(0)}>
            检查场地名称并重新搜索
          </button>
        )}
        <FieldInput label="指定入口名称" value={gate} onChange={setGate} />
        <Point
          label="指定入口 · GCJ-02"
          value={g}
          onChange={setG}
          pick={pick}
        />
        <FieldInput
          label="可能误到的门（选填）"
          value={wrong}
          onChange={setWrong}
        />
        <Point
          label="误到位置 · 仅用于对照"
          value={w}
          onChange={setW}
          pick={pick}
        />
        {w ? (
          <button
            className="link"
            onClick={() => {
              setW("");
              setWrong("");
            }}
          >
            取消误到对照
          </button>
        ) : (
          <p className="hint">未选择误到点时仅规划直达路线，需手动补岗。</p>
        )}
        {back && (
          <button
            className="danger"
            onClick={() => act("pause", { channel: "both" })}
          >
            原门立即关闭，暂停两类导航
          </button>
        )}
      </div>
      <div className="foot">
        <Next
          disabled={
            !coord(g) || !gate.trim() || (!!w && (!coord(w) || !wrong.trim()))
          }
          busy={busy}
          onClick={async () => {
            if (
              await act("gate", {
                gate: { name: gate, xy: coord(g) },
                wrong: w ? { name: wrong, xy: coord(w) } : undefined,
              })
            )
              back?.();
          }}
        >
          确认位置并分析来路
        </Next>
      </div>
    </>
  );
}
function Evidence({ r, multi }: { r: Route; multi?: boolean }) {
  const gName = r.targetGate?.name || "指定入口";
  return (
    <section className="proof">
      <div className="row">
        <strong>{r.origin.name}</strong>
        <small>{r.origin.source}</small>
      </div>
      <p className="tiny">
        {r.origin.source === "合成算例"
          ? r.origin.address + " · 步行来向对照"
          : r.origin.address + " · " + r.origin.xy.join(", ")}
      </p>
      {multi ? (
        <div className="cost">
          推荐就近走「{gName}」{" "}
          <b>
            {r.extra && r.extra > 60
              ? "省 " + minute(r.extra)
              : minute(r.direct.s)}
          </b>
          {r.extraM != null && r.extraM > 0 && (
            <small>
              比绕去远端门少走 {distText(r.extraM)}（直达仅{" "}
              {distText(r.direct.m)}）
            </small>
          )}
        </div>
      ) : (
        <div className="cost">
          若误到另一入口{" "}
          <b>{r.extra === null ? "待核" : "+" + minute(r.extra)}</b>
          {r.extraM != null && r.extraM > 0 && (
            <small>
              多绕行路程 +{distText(r.extraM)}（直达 {distText(r.direct.m)}）
            </small>
          )}
        </div>
      )}
      {[r.direct, r.via, r.fix].map(
        (l, i) =>
          l && (
            <details key={i}>
              <summary>
                {
                  (multi
                    ? [
                        "起点 → 最近推荐门",
                        "起点 → 远端对照门",
                        "校门间步行对照",
                      ]
                    : [
                        "起点 → 指定入口",
                        "起点 → 误到点",
                        "误到点 → 指定入口",
                      ])[i]
                }
                <strong>
                  {minute(l.s)}
                  {l.m != null ? " · " + distText(l.m) : ""}
                </strong>
              </summary>
              <p>
                {l.source} · {l.s ?? "—"} 秒 · {l.m ?? "—"} 米 · {l.path.length}{" "}
                个折点
              </p>
              <small>
                {l.reason} {showDate(l.time)}
              </small>
            </details>
          ),
      )}
      {!multi && r.extra !== null && (
        <p className="tiny">
          耗时差：{r.via?.s} + {r.fix?.s} − {r.direct.s} = +{r.extra} 秒
          {r.extraM != null ? " · 路程差 +" + r.extraM + " 米" : ""}
        </p>
      )}
      {r.reason && <p className="alert">{r.reason}</p>}
    </section>
  );
}
function EditPost({
  e,
  post,
  act,
  select,
  busy,
  pick,
  notify,
}: PanelProps & { post?: Post }) {
  const [name, setName] = useState(post?.name || ""),
    [xy, setXY] = useState(mapPoint(post?.xy)),
    [origins, setOrigins] = useState(post?.origins || []);
  const [facing, face] = useState(post?.facing || ""),
    [type, setType] = useState(post?.id[0] || "P"),
    [rule, setRule] = useState(post?.rule || "normal"),
    [verified, verify] = useState(!!post?.verified);
  const changed =
    !post ||
    xy !== mapPoint(post.xy) ||
    origins.join() !== post.origins.join() ||
    type !== post.id[0] ||
    post.facing !== facing;
  return (
    <>
      <FieldInput label="岗位名称" value={name} onChange={setName} />
      {e.mode !== "fixture" && (
        <Point label="站位坐标" value={xy} onChange={setXY} pick={pick} />
      )}
      <FieldInput
        label="站位与朝向"
        value={facing}
        onChange={face}
        placeholder="例如 路口东侧，面向地铁来人"
      />
      <div className="row">
        <select value={type} onChange={(v) => setType(v.target.value)}>
          <option value="P">志愿者</option>
          <option value="S">指示牌</option>
        </select>
        <select
          value={rule}
          onChange={(v) => setRule(v.target.value as Post["rule"])}
        >
          <option value="normal">自由调配</option>
          <option value="lock">锁定必守</option>
          <option value="ban">禁用此岗</option>
        </select>
      </div>
      <h4>该岗能提前提醒的来路</h4>
      {e.origins.map((o) => (
        <CheckRow
          key={o.id}
          checked={origins.includes(o.id)}
          onChange={(v) =>
            setOrigins(
              v ? [...origins, o.id] : origins.filter((i) => i !== o.id),
            )
          }
        >
          {o.name}
        </CheckRow>
      ))}
      {changed ? (
        <p className="alert">站位改变后请保存，再重新核验现场条件。</p>
      ) : (
        <CheckRow checked={verified} onChange={verify}>
          已核对分岔前同侧可见、朝向正确，允许值守或摆牌
        </CheckRow>
      )}
      <button
        className="light wide"
        disabled={busy || !origins.length || !name || !facing || !coord(xy)}
        onClick={async () => {
          const result = await act("post", {
            id: post?.id,
            type,
            name,
            xy: coord(xy),
            origins,
            facing,
            rule,
            verified,
          });
          if (result) {
            notify(changed ? "已保存，请重新核验站位" : "岗位已更新");
            select(
              changed
                ? result.posts.find((p) => p.name === name && p.id[0] === type)
                    ?.id || ""
                : "",
            );
          }
        }}
      >
        保存岗位
      </button>
    </>
  );
}
export function Inspect(props: PanelProps & { highlight: Highlight }) {
  const { e, focus, select, act, go, pick, busy } = props;
  const [gate, setGate] = useState(false),
    [ids, setIds] = useState(e.origins.map((o) => o.id)),
    [name, setName] = useState(""),
    [xy, setXY] = useState("");
  const [expanded, setExpanded] = useState(false);
  const post = e.posts.find((p) => p.id === focus),
    live = e.mode !== "fixture";
  const routes = e.routes.filter(
    (r) => r.origin.id === focus || post?.origins.includes(r.origin.id),
  );
  const normCampus = e.facts.campus.replace(/（/g, "(").replace(/）/g, ")");
  const shortG = (s?: string) =>
    (s || "")
      .replace(e.facts.campus, "")
      .replace(normCampus, "")
      .replace(/^[()（） ·-]+/, "") ||
    s ||
    "";
  if (gate || e.phase === "choose")
    return <Gate {...props} back={gate ? () => setGate(false) : undefined} />;
  if (post || routes.length || focus === "new")
    return (
      <>
        <div className="pad" key={focus}>
          <Title back={() => select("")}>
            {post ? (
              <>
                <Badge id={post.id} />
                <span title={post.name}>{shortG(post.name)}</span>
                <span
                  className={
                    "roleTag" + (post.id.startsWith("S") ? " sign" : "")
                  }
                >
                  {postRole(post.id)}
                </span>
              </>
            ) : focus === "new" ? (
              "补充岗位"
            ) : (
              "来路详情"
            )}
          </Title>
          {routes.map((r) => (
            <Evidence key={r.origin.id} r={r} multi={e.multiGate} />
          ))}
          {(post || focus === "new") && <EditPost {...props} post={post} />}
          {!post &&
            focus !== "new" &&
            e.posts
              .filter((p) => p.origins.includes(focus))
              .map((p) => (
                <button
                  key={p.id}
                  className="case"
                  onClick={() => select(p.id)}
                >
                  <Badge id={p.id} />
                  <div>
                    <strong>{p.name}</strong>
                    <small>
                      {postRole(p.id)} · {p.facing}
                    </small>
                  </div>
                  <ChevronRight />
                </button>
              ))}
        </div>
        <div className="foot">
          <Next onClick={() => go(2)}>查看布岗推演</Next>
        </div>
      </>
    );
  const mode = e.travel || "walk";
  const multiText = e.multiGate
    ? [
        "【" + e.facts.campus + " · 分交通方式就近入校指引】",
        ...e.routes.map(
          (r) =>
            (r.origin.kind === "metro"
              ? "地铁"
              : r.origin.kind === "parking"
                ? "自驾/网约车"
                : "公交") +
            "「" +
            r.origin.name +
            "」→ 推荐走【" +
            shortG(r.targetGate?.name) +
            "】（" +
            travelLabel[mode] +
            "约 " +
            minute(r.direct.s) +
            (r.direct.m ? " / " + distText(r.direct.m) : "") +
            "）",
        ),
      ].join("\n")
    : "";
  return (
    <>
      <div className="pad">
        <Title
          badge={
            live ? (
              <button className="link" onClick={() => setGate(true)}>
                <Shuffle />
                {e.multiGate ? "改设为单门管控" : "微调入口"}
              </button>
            ) : null
          }
        >
          路口核查
        </Title>
        {e.multiGate && e.openGates?.length ? (
          <div className="lead">
            <MapPinned />
            <div>
              <strong>
                多门开放 · 按来向就近推荐（{e.openGates.length} 门）
              </strong>
              <p>已启用：{e.openGates.map((g) => shortG(g.name)).join("、")}</p>
            </div>
          </div>
        ) : (
          <div className="lead">
            <MapPinned />
            <div>
              <strong title={e.gate?.name}>
                指定入口 · {shortG(e.gate?.name)}
              </strong>
              <p title={e.wrong?.name}>
                {e.wrong
                  ? "易误入口 · " + shortG(e.wrong.name)
                  : "未设置误到对照点"}
              </p>
            </div>
          </div>
        )}
        {live && (
          <div className="travelBar">
            <div className="seg">
              <button
                disabled={busy}
                className={mode === "walk" ? "on" : ""}
                onClick={() => act("travel", { travel: "walk" })}
              >
                <Footprints />
                步行路线
              </button>
              <button
                disabled={busy}
                className={mode === "bike" ? "on" : ""}
                onClick={() => act("travel", { travel: "bike" })}
              >
                <Bike />
                共享单车 / 骑行
              </button>
            </div>
            <div className="carTip">
              {e.multiGate
                ? "来宾扫码选择下车站点，即可导航至推荐入口。"
                : "自驾或网约车请直接定位「" +
                  e.gate?.name +
                  "」，勿仅搜场地全称。"}
            </div>
          </div>
        )}
        {e.insight && e.insight.length > 0 && (
          <div className="insightBox">
            <div className="insightHead">
              <Sparkles />
              AI 空间{e.multiGate ? "多门分流建议" : "迷路风险诊断"}
            </div>
            <ul>
              {e.insight.slice(0, expanded ? undefined : 2).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            {e.insight.length > 2 && (
              <button
                className="moreInsight"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded
                  ? "收起分析"
                  : "查看其余 " + (e.insight.length - 2) + " 条分析"}
                <ChevronRight />
              </button>
            )}
          </div>
        )}
        {e.multiGate && e.routes.length > 0 && (
          <div className="multiRecBox">
            <div className="row">
              <h4>分交通方式最优校门推荐</h4>
              <CopyButton text={multiText} label="复制分流指引" />
            </div>
            {e.routes.map((r) => (
              <button
                key={r.origin.id}
                className="recItem"
                onClick={() => select(r.origin.id)}
              >
                <OriginIcon kind={r.origin.kind} />
                <div>
                  <strong>
                    {r.origin.name} → <em>{shortG(r.targetGate?.name)}</em>
                  </strong>
                  <small>
                    {travelLabel[mode]} {minute(r.direct.s)}
                    {r.direct.m ? " · " + distText(r.direct.m) : ""}
                    {r.extra && r.extra > 60
                      ? " · 比远端门省 " + minute(r.extra)
                      : ""}
                  </small>
                </div>
                <ChevronRight />
              </button>
            ))}
          </div>
        )}
        <h3>候选引导岗 · {e.posts.length}</h3>
        <div className="symbolKey">
          <span>
            <b>P</b> 真人志愿者岗（分流答疑）
          </span>
          <span>
            <b>S</b> 指示牌立牌岗（单向指引）
          </span>
        </div>
        {e.posts.map((p) => (
          <button className="case" key={p.id} onClick={() => select(p.id)}>
            <Badge id={p.id} />
            <div>
              <strong>
                {p.name}
                <span
                  className={"roleTag" + (p.id.startsWith("S") ? " sign" : "")}
                >
                  {postRole(p.id)}
                </span>
              </strong>
              <small>
                {p.verified ? "已核验" : "待现场核验"} · {p.facing}{" "}
                {p.rule === "lock"
                  ? " · 必守"
                  : p.rule === "ban"
                    ? " · 禁用"
                    : ""}
              </small>
            </div>
            <ChevronRight />
          </button>
        ))}
        {!e.posts.length && (
          <p className="alert">
            暂无持续分岔证据。可选另一处误到点，或按现场情况补岗。
          </p>
        )}
        {live && e.posts.length < 6 && e.origins.length > 0 && (
          <button className="link" onClick={() => select("new")}>
            <Plus />
            人工补岗
          </button>
        )}
        <hr />
        <div className="row">
          <h3>
            {travelLabel[mode]}对照 · {e.routes.length}
          </h3>
          <small>
            {e.multiGate ? "推荐门 / 节省时间" : "若走错，多花时间/路程"}
          </small>
        </div>
        {e.routes.map((r) => (
          <button
            className="case route"
            key={r.origin.id}
            onClick={() => select(r.origin.id)}
          >
            <RouteIcon />
            <div>
              <strong>{r.origin.name}</strong>
              <small>
                {e.multiGate
                  ? "推荐走 " + shortG(r.targetGate?.name)
                  : r.split
                    ? "分岔前需拦截"
                    : "直达清晰免设岗"}{" "}
                · 直达 {minute(r.direct.s)}
                {r.direct.m != null ? " · " + distText(r.direct.m) : ""}
              </small>
            </div>
            <div className="routeMeta">
              <b
                className={
                  e.multiGate ||
                  (!r.split && r.direct.m != null && r.direct.m < 150)
                    ? "ok"
                    : ""
                }
              >
                {e.multiGate
                  ? r.extra && r.extra > 60
                    ? "省 " + minute(r.extra)
                    : "就近直达"
                  : !r.split && r.direct.m != null && r.direct.m < 150
                    ? "免设岗"
                    : r.extra === null
                      ? "待核"
                      : "+" + minute(r.extra)}
              </b>
              {r.extraM != null && r.extraM > 0 && (
                <small>
                  {e.multiGate ? "少走 " : "+"}
                  {distText(r.extraM)}
                </small>
              )}
            </div>
          </button>
        ))}
        {live && e.wrong && (
          <CheckRow
            checked={!!e.routes.some((r) => r.blocked)}
            onChange={(blocked) => act("access", { blocked })}
          >
            纠正路段不可通行，排除相关绕行时间
          </CheckRow>
        )}
        {live && (
          <details>
            <summary>调整来路或重查缺段</summary>
            <p className="hint">
              最多 5 条。核实站台方向及地铁出口，变更后需重新核岗。
            </p>
            <div className="choices">
              {e.options.map((o) => (
                <CheckRow
                  key={o.id}
                  checked={ids.includes(o.id)}
                  onChange={(v) =>
                    setIds(v ? [...ids, o.id] : ids.filter((i) => i !== o.id))
                  }
                >
                  {o.name} · {o.address.slice(0, 24)}
                </CheckRow>
              ))}
            </div>
            <FieldInput
              label="自定义站点名称"
              value={name}
              onChange={setName}
            />
            <Point label="补充起点" value={xy} onChange={setXY} pick={pick} />
            <button
              className="light"
              disabled={busy || ids.length + Number(!!xy) > 5}
              onClick={() =>
                act("origins", {
                  ids,
                  add: xy ? { name, xy: coord(xy) } : undefined,
                })
              }
            >
              更新来路
            </button>
            <button
              className="link"
              disabled={busy}
              onClick={() => act("origins", { ids, retry: true })}
            >
              <RefreshCw />
              重查全部
            </button>
          </details>
        )}
      </div>
      <div className="foot">
        <Next onClick={() => go(2)}>查看布岗推演</Next>
      </div>
    </>
  );
}
