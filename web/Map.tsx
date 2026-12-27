import { useEffect, useRef, useState } from "react";
import { Crosshair, Layers, MapPin, Minus, Plus, X } from "lucide-react";
import {
  distText,
  minute,
  postRole,
  selected,
  travelLabel,
  type View,
  type XY,
} from "../domain/model";
import { coord, meters } from "../domain/space";
import { MapPlot } from "./MapPlot";
import { type MapMark as Mark, type RouteLine as Line } from "./mapLayout";
declare global {
  interface Window {
    AMap: any;
    _AMapSecurityConfig: { serviceHost: string };
  }
}
let loading: Promise<any> | undefined;
function load(key: string) {
  if (window.AMap?.Map) return Promise.resolve(window.AMap);
  if (!loading)
    loading = new Promise((resolve, reject) => {
      window._AMapSecurityConfig = {
        serviceHost: location.origin + "/_AMapService",
      };
      const script = document.createElement("script");
      script.src =
        "https://webapi.amap.com/maps?v=2.0&key=" + encodeURIComponent(key);
      script.onload = () =>
        window.AMap?.Map ? resolve(window.AMap) : reject();
      script.onerror = reject;
      document.head.appendChild(script);
      setTimeout(reject, 14000);
    });
  return loading;
}
const blue = "#1368ef",
  orange = "#ec572e";
type Props = {
  e?: View;
  tab: number;
  mapKey: string;
  focus: string;
  select: (s: string) => void;
  onPick?: (p: XY) => void;
  cancel: () => void;
  highlight?: XY[];
  folded: boolean;
};
function pickCleanPoint(
  path: XY[],
  avoid: XY[],
  ratios = [0.52, 0.36, 0.68, 0.25, 0.76],
): XY | undefined {
  if (!path.length) return;
  for (const r of ratios) {
    const pt =
      path[Math.min(path.length - 1, Math.max(0, Math.floor(path.length * r)))];
    if (!avoid.some((xy) => meters(xy, pt) < 230)) return pt;
  }
  return path[Math.floor(path.length * 0.5)];
}
function overlays(
  { e, focus, tab, highlight }: Props,
  details: boolean,
  showLabels: boolean,
) {
  const marks: Mark[] = [],
    lines: Line[] = [];
  if (!e) return { marks, lines };
  const plan = selected(e),
    post = e.posts.find((p) => p.id === focus);
  const hasFocus = post || e.origins.some((o) => o.id === focus);
  if (tab === 1 && (e.phase === "choose" || highlight)) {
    e.gates.forEach((g, i) =>
      marks.push({
        xy: g.xy,
        kind: "candidate",
        label: "" + (i + 1),
        id: "gate:" + i,
        note: g.name,
      }),
    );
    highlight?.forEach(
      (p, i) =>
        p &&
        marks.push({
          xy: p,
          kind: i ? "wrong" : "gate",
          label: i ? "误到点" : "指定入口",
        }),
    );
    return { marks, lines };
  }
  const normCampus = e.facts.campus.replace(/（/g, "(").replace(/）/g, ")");
  const short = (name: string) =>
    name
      .replace(e.facts.campus, "")
      .replace(normCampus, "")
      .replace(/^[()（） ·-]+/, "") || name;
  const cleanGate = (name: string) =>
    short(name)
      .replace(/[（(][^）)]*[）)]/g, "")
      .replace(/^[ ·\-]+/, "")
      .trim() || short(name);
  if (e.multiGate && e.openGates && e.openGates.length >= 2) {
    const avoidMulti: XY[] = [
      ...e.openGates.map((g) => g.xy),
      ...e.origins.map((o) => o.xy),
      ...e.posts.map((p) => p.xy),
    ];
    let savedTags = 0;
    for (const r of e.routes) {
      const active = !!(
        post?.origins.includes(r.origin.id) || r.origin.id === focus
      );
      const covered = tab === 1 || plan?.covered.includes(r.origin.id);
      if (r.direct.path.length)
        lines.push({
          path: r.direct.path,
          color: covered ? blue : orange,
          dash: !covered,
          active: !hasFocus || active,
        });
      if ((details || active) && r.via?.path.length)
        lines.push({
          path: r.via.path,
          color: "#94a3b8",
          dash: true,
          active: true,
        });
      if (
        r.extra &&
        r.extra > 120 &&
        (active || (!hasFocus && savedTags < 2))
      ) {
        const pt = pickCleanPoint(r.direct.path, avoidMulti);
        if (pt) {
          savedTags++;
          avoidMulti.push(pt);
          marks.push({
            xy: pt,
            kind: "routeCost save",
            id: r.origin.id,
            label: "就近入校 · 省 " + minute(r.extra),
          });
        }
      }
    }
    if (showLabels)
      e.origins.forEach((o) =>
        marks.push({
          xy: o.xy,
          kind: o.kind,
          label: short(o.name),
          id: o.id,
          note: o.name,
        }),
      );
    e.openGates.forEach((g) =>
      marks.push({
        xy: g.xy,
        kind: "gate",
        label: "推荐 · " + cleanGate(g.name),
        note: g.name,
      }),
    );
    e.posts.forEach((p) => {
      const off = tab === 2 ? !plan?.ids.includes(p.id) : p.rule === "ban";
      const showNote = (focus === p.id || (off && tab === 2)) && tab !== 1;
      marks.push({
        xy: p.xy,
        label: p.id,
        id: p.id,
        kind:
          "post" +
          (off ? " off" : "") +
          (p.id[0] === "S" ? " square" : "") +
          (focus === p.id ? " active" : ""),
        note: showNote ? cleanGate(p.name) + " · " + postRole(p.id) : undefined,
        noteSub: showNote ? (off ? "当前未排人" : "入校迎宾点") : undefined,
      });
    });
    return { marks, lines };
  }
  const avoidXY: XY[] = [
    ...(e.gate ? [e.gate.xy] : []),
    ...(e.wrong ? [e.wrong.xy] : []),
    ...e.posts.map((p) => p.xy),
  ];
  let costTags = 0;
  const risky = (r: (typeof e.routes)[number]) =>
    r.extra != null && r.extra > 0 && (!!r.split || (r.direct.m ?? 999) >= 150);
  const topRiskId = [...e.routes]
    .filter(risky)
    .sort((a, b) => (b.extra ?? 0) - (a.extra ?? 0))[0]?.origin.id;
  for (const r of e.routes) {
    const active = !!(
      post?.origins.includes(r.origin.id) || r.origin.id === focus
    );
    const atGate = !r.split && r.direct.m != null && r.direct.m < 150;
    const covered = tab === 1 || atGate || plan?.covered.includes(r.origin.id);
    if (r.direct.path.length)
      lines.push({
        path: r.direct.path,
        color: covered ? blue : orange,
        dash: !covered,
        active: !hasFocus || active,
      });
    const showWrong =
      details || (tab === 1 && (active || (!hasFocus && risky(r))));
    if (showWrong) {
      if (r.via?.path.length)
        lines.push({
          path: r.via.path,
          color: orange,
          dash: true,
          active: !hasFocus ? r.origin.id === topRiskId : active,
        });
      if ((details || active) && r.fix?.path.length)
        lines.push({
          path: r.fix.path,
          color: "#8853c4",
          dash: true,
          active: true,
        });
    }
    if (risky(r)) {
      if (
        tab === 1 &&
        (active ||
          (!hasFocus && r.origin.id === topRiskId && r.via?.path.length))
      ) {
        const pt = pickCleanPoint(
          r.via?.path.length ? r.via.path : r.direct.path,
          avoidXY,
        );
        if (pt) {
          costTags++;
          avoidXY.push(pt);
          marks.push({
            xy: pt,
            kind: "routeCost",
            id: r.origin.id,
            label:
              "误走 +" +
              minute(r.extra) +
              (r.extraM ? " · +" + distText(r.extraM) : ""),
            note: r.origin.name + " 误走代价",
          });
        }
      } else if (
        tab === 2 &&
        !covered &&
        !e.posts.some(
          (p) => !plan?.ids.includes(p.id) && p.origins.includes(r.origin.id),
        ) &&
        (active || costTags < 2)
      ) {
        const pt = pickCleanPoint(r.direct.path, avoidXY);
        if (pt) {
          costTags++;
          avoidXY.push(pt);
          marks.push({
            xy: pt,
            kind: "routeCost",
            id: r.origin.id,
            label:
              "缺引导 +" +
              minute(r.extra) +
              (r.extraM ? " (" + distText(r.extraM) + ")" : ""),
            note: r.origin.name,
          });
        }
      }
    }
    if (active && r.direct.s != null) {
      const pt = pickCleanPoint(r.direct.path, avoidXY, [0.32, 0.48, 0.22]);
      if (pt) {
        avoidXY.push(pt);
        marks.push({
          xy: pt,
          kind: "routeCost direct",
          id: r.origin.id,
          label:
            "直达 " +
            minute(r.direct.s) +
            (r.direct.m ? " · " + distText(r.direct.m) : ""),
        });
      }
    }
  }
  if (showLabels)
    e.origins.forEach((o) =>
      marks.push({
        xy: o.xy,
        kind: o.kind,
        label: short(o.name),
        id: o.id,
        note: o.name,
      }),
    );
  if (e.gate)
    marks.push({
      xy: e.gate.xy,
      kind: "gate",
      label: "指定 · " + cleanGate(e.gate.name),
      note: e.gate.name,
    });
  if (e.wrong)
    marks.push({
      xy: e.wrong.xy,
      kind: "wrong",
      label: "易误入 · " + cleanGate(e.wrong.name),
      note: e.wrong.name,
    });
  e.posts.forEach((p) => {
    const off = tab === 2 ? !plan?.ids.includes(p.id) : p.rule === "ban";
    const r = e.routes.find((r) => p.origins.includes(r.origin.id));
    const showNote = (focus === p.id || (off && tab === 2)) && tab !== 1;
    const cleanPost = p.name.replace(/\([^)]*\)|（[^）]*）/g, "");
    marks.push({
      xy: p.xy,
      label: p.id,
      id: p.id,
      kind:
        "post" +
        (off ? " off" : "") +
        (p.id[0] === "S" ? " square" : "") +
        (focus === p.id ? " active" : ""),
      note: showNote ? cleanPost + " · " + postRole(p.id) : undefined,
      noteSub: showNote
        ? (off ? "未选 · 误走 +" : "拦截 +") + minute(r?.extra)
        : undefined,
    });
  });
  return { marks, lines };
}
export function WorkspaceMap(props: Props) {
  const { e, tab, mapKey, focus, select, onPick, cancel } = props;
  const node = useRef<HTMLDivElement>(null),
    ref = useRef<any>(null),
    fit = useRef(() => {}),
    picker = useRef(onPick);
  picker.current = onPick;
  const [version, refresh] = useState(0),
    [error, fail] = useState(false),
    [menu, toggle] = useState(false),
    [details, setDetails] = useState(false),
    [labels, setLabels] = useState(true),
    [poiText, setPoiText] = useState(false),
    [zoom, setZoom] = useState(1);
  const fixture = e?.mode === "fixture";
  const [original, setOriginal] = useState(false),
    [area, setArea] = useState(true);
  const layers = useRef<HTMLDivElement>(null);
  const { marks, lines } = overlays(props, details, labels);
  const gates = marks.filter((m) => m.kind === "gate").map((m) => m.xy);
  const center = coord(e?.amend);
  const hasVenue =
    !fixture && !!center && gates.some((g) => meters(center, g) < 2400);
  const resetView = useRef(() => {}),
    overview = useRef(true);
  useEffect(() => {
    if (!menu) return;
    const close = (ev: PointerEvent) => {
      if (!layers.current?.contains(ev.target as Node)) toggle(false);
    };
    const escape = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") toggle(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);
  const previous = useRef("");
  useEffect(() => {
    if (fixture || !mapKey) return;
    let dead = false;
    fail(false);
    load(mapKey)
      .then((A) => {
        if (dead) return;
        const m = (ref.current = new A.Map(node.current, {
          viewMode: "2D",
          zoom: 14.4,
          center: [113.3091, 23.1062],
          mapStyle: "amap://styles/normal",
          resizeEnable: true,
          showIndoorMap: false,
          rotateEnable: false,
          pitchEnable: false,
          features: ["bg", "road", "building"],
        }));
        m.on("click", (evt: any) =>
          picker.current?.([
            +evt.lnglat.lng.toFixed(6),
            +evt.lnglat.lat.toFixed(6),
          ]),
        );
        previous.current = "";
        refresh((v) => v + 1);
      })
      .catch(() => {
        if (!dead) fail(true);
      });
    return () => {
      dead = true;
      ref.current?.destroy();
      ref.current = null;
    };
  }, [mapKey, fixture]);
  useEffect(() => {
    if (ref.current && !fixture)
      ref.current.setFeatures(
        original || poiText
          ? ["bg", "road", "building", "point"]
          : ["bg", "road", "building"],
      );
  }, [original, poiText, version, fixture]);
  useEffect(() => {
    const m = ref.current,
      A = window.AMap;
    if (!m || !A || fixture) return;
    const points = [...marks.map((p) => p.xy), ...lines.flatMap((l) => l.path)];
    if (center && !points.length) points.push(center);
    const stage = node.current!.closest(".stage")!;
    const panel = stage.querySelector<HTMLElement>(".panel")!;
    const padding = () => {
      const compact = innerWidth <= 760;
      const w = stage.clientWidth,
        h = stage.clientHeight;
      const left = compact ? 0 : panel.offsetLeft + panel.offsetWidth;
      const available = w - left;
      const bottom = compact ? panel.offsetHeight : 0;
      const marginX = Math.min(available * 0.145, compact ? 58 : 104);
      const top = Math.min(compact ? 76 : 107, (h - bottom) * 0.31);
      const inset = Math.min(
        compact ? 42 : stage.querySelector(".aiDock") ? 145 : 104,
        (h - bottom) * 0.32,
      );
      return [
        top,
        bottom + inset,
        left + marginX,
        marginX + (compact ? 6 : 12),
      ];
    };
    fit.current = () => {
      const pad = padding();
      if (points.length > 1) {
        // The invisible bounds helper is never added as a route on the map.
        const shape = new A.Polyline({ path: points, strokeOpacity: 0 });
        m.setFitView([shape], true, pad, 16.6);
      } else if (points.length) m.setZoomAndCenter(16, points[0], true);
      else m.setZoomAndCenter(14.4, [113.3091, 23.1062], true);
    };
    const pin =
      focus &&
      marks.find((p) => p.id === focus && !p.kind.startsWith("routeCost"));
    function centerPin() {
      if (!pin || overview.current) return fit.current();
      const [top, bottom, left, right] = padding();
      const p = m.lngLatToContainer(pin.xy);
      const adjusted = m.containerToLngLat(
        new A.Pixel(p.x - (left - right) / 2, p.y - (top - bottom) / 2),
      );
      m.setCenter(adjusted, true);
    }
    resetView.current = centerPin;
    const id = [
      e?.id,
      e?.gateVersion,
      e?.run,
      e?.phase === "choose" || e?.phase === "review" ? e.phase : "",
      !!props.highlight,
      props.folded,
    ].join(":");
    if (previous.current !== id) {
      previous.current = id;
      centerPin();
    }
  }, [
    version,
    e,
    fixture,
    focus,
    tab,
    details,
    labels,
    props.highlight,
    props.folded,
  ]);
  useEffect(() => {
    if (!ref.current || fixture) return;
    const stage = node.current!.closest(".stage")!;
    const panel = stage.querySelector<HTMLElement>(".panel")!;
    let frame = 0,
      prev = "";
    const observer = new ResizeObserver(() => {
      const key = [
        stage.clientWidth,
        stage.clientHeight,
        panel.offsetWidth,
        innerWidth <= 760 ? panel.offsetHeight : 0,
      ].join("/");
      if (!prev || prev === key) {
        prev = key;
        return;
      }
      prev = key;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => resetView.current());
    });
    observer.observe(panel);
    observer.observe(stage);
    const map = ref.current;
    const handleResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => resetView.current());
    };
    map.on("resize", handleResize);
    return () => {
      observer.disconnect();
      map.off("resize", handleResize);
      cancelAnimationFrame(frame);
    };
  }, [version, fixture]);
  useEffect(() => {
    overview.current = !focus;
    if (ref.current && !fixture) resetView.current();
  }, [focus]);
  const change = (delta: number) =>
    fixture
      ? setZoom((z) => Math.min(1.65, Math.max(0.75, z + delta * 0.15)))
      : ref.current?.setZoom(ref.current.getZoom() + delta);
  return (
    <div className={"map " + (onPick ? "picking" : "")}>
      <div className="mapNode" ref={node} />
      {(fixture || error || !mapKey) && (
        <div className="sketch">
          {fixture ? (
            <div
              className="illustration"
              style={{ transform: "scale(" + zoom + ")" }}
            >
              <img src="/district.svg" alt="虚构街区示意图" />
            </div>
          ) : (
            <div className="mapError">
              <MapPin />
              地图暂未加载，可继续查看清单和坐标
            </div>
          )}
        </div>
      )}
      {(fixture || (ref.current && !error)) && (
        <MapPlot
          map={fixture ? null : ref.current}
          fixture={fixture}
          original={original}
          gates={gates}
          center={center}
          wrong={e?.wrong?.xy}
          area={area}
          marks={marks}
          lines={lines}
          focus={focus}
          picking={!!onPick}
          onMark={(m) => {
            if (onPick) onPick(m.xy);
            else if (m.id) select(m.id);
          }}
        />
      )}
      <div className="mapTop">
        {e?.routes.length ? (
          <div
            className={"legend" + (e?.multiGate && tab === 1 ? " multi" : "")}
          >
            <span /> {tab === 1 ? "直达" : "有引导"}
            <span />
            {tab === 1 ? (e?.multiGate ? "对比" : "误走") : "缺引导"}
            {!e?.multiGate && (details || (tab === 1 && focus)) && (
              <>
                <span />
                折返
              </>
            )}
            <i>
              <b className="pDot">P</b>志愿者
            </i>
            <i>
              <b className="sDot">S</b>指示牌
            </i>
          </div>
        ) : null}
        {e?.gate && (
          <div className="destBanner">
            <MapPin /> <b>{e.facts.campus || e.gate.name}</b> ·{" "}
            {e.multiGate ? "多门就近推荐" : travelLabel[e.travel || "walk"]}
          </div>
        )}
        <div className="layers" ref={layers}>
          <button aria-expanded={menu} onClick={() => toggle(!menu)}>
            <Layers />
            图层
          </button>
          {menu && (
            <div className="menu">
              <label className="baseToggle">
                <input
                  type="checkbox"
                  checked={original && !fixture}
                  disabled={fixture}
                  onChange={() => setOriginal(!original)}
                />
                原始地图
              </label>
              <small>
                {fixture
                  ? "虚构街区不使用高德底图"
                  : original
                    ? "高德标准色彩与完整地名"
                    : "聚焦模式 · 入口圈内保留彩色"}
              </small>
              <label>
                <input
                  type="checkbox"
                  checked={labels}
                  onChange={() => setLabels(!labels)}
                />
                来路站点名称
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={details}
                  onChange={() => setDetails(!details)}
                />
                {e?.multiGate ? "其他校门对比路线" : "全部误走与折返线"}
              </label>
              {!fixture && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={original || poiText}
                      disabled={original}
                      onChange={() => setPoiText(!poiText)}
                    />
                    底图周边商户文字
                  </label>
                  {hasVenue && (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={area}
                          onChange={() => setArea(!area)}
                        />
                        场地范围示意
                      </label>
                      <small>根据场地中心与入口估算，虚线仅供定位参考。</small>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {onPick && (
        <button className="pickHint" onClick={cancel}>
          点地图确定位置 · 取消
          <X />
        </button>
      )}
      <div className="controls">
        <button title="放大" onClick={() => change(1)}>
          <Plus />
        </button>
        <button title="缩小" onClick={() => change(-1)}>
          <Minus />
        </button>
        <button
          title="全览"
          onClick={() => {
            overview.current = true;
            if (fixture) setZoom(1);
            else fit.current();
          }}
        >
          <Crosshair />
        </button>
      </div>
      {fixture && (
        <small className="watermark">合成样例 · 虚构街区，禁止导航</small>
      )}
    </div>
  );
}
