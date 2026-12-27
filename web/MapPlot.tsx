import { useLayoutEffect, useRef } from "react";
import { ArrowUp, Bus, CarFront, MapPin, TramFront, Ban } from "lucide-react";
import type { XY } from "../domain/model";
import {
  bottom,
  placeLabels,
  right,
  venueBounds,
  type Box,
  type MapMark,
  type Point,
  type RouteLine,
} from "./mapLayout";

type Props = {
  map: any;
  fixture: boolean;
  original: boolean;
  gates: XY[];
  center?: XY;
  wrong?: XY;
  area: boolean;
  marks: MapMark[];
  lines: RouteLine[];
  focus: string;
  onMark: (m: MapMark) => void;
  picking: boolean;
};
const kindOf = (m: MapMark) => m.kind.split(" ")[0];
const icons: Record<string, typeof ArrowUp> = {
  gate: ArrowUp,
  wrong: Ban,
  bus: Bus,
  metro: TramFront,
  parking: CarFront,
  manual: MapPin,
};
function rectOf(node: Element, base: DOMRect): Box {
  const r = node.getBoundingClientRect();
  return {
    x: r.left - base.left,
    y: r.top - base.top,
    w: r.width,
    h: r.height,
  };
}
const events = [
  "mapmove",
  "zoomchange",
  "moveend",
  "zoomend",
  "resize",
  "complete",
];
const blockers =
  ".legend,.destBanner,.layers>button,.layers .menu,.controls,.pickHint,.aiDock .command,.aiChips,.aiChatCard,.amap-logo,.amap-copyright,.watermark,.toast,.panelResize";
const tone = (kind: string) =>
  kind === "gate"
    ? "#c99a08"
    : kind === "wrong" || kind === "routeCost"
      ? "#db4c22"
      : kind === "metro"
        ? "#00896a"
        : "#385f90";

// One projection and one set of labels for real routes and the clearly marked
// training diagram. Keep the SDK as the only source of geographic projection.
export function MapPlot({
  map,
  fixture,
  original,
  gates,
  center,
  wrong,
  area,
  marks,
  lines,
  focus,
  onMark,
  picking,
}: Props) {
  const plot = useRef<HTMLDivElement>(null);
  const scheduleRef = useRef<() => void>(() => {});
  const venue =
    !fixture && area ? venueBounds(center, gates, wrong) : undefined;
  const labels = marks.slice();
  for (const m of marks)
    if (kindOf(m) === "post" && m.note)
      labels.push({
        ...m,
        kind: "postInfo" + (m.kind.includes("off") ? " off" : ""),
        label: m.note,
      });
  if (venue)
    labels.push({
      kind: "campus",
      xy: [(venue.nw[0] + venue.se[0]) / 2, (venue.nw[1] + venue.se[1]) / 2],
      label: "场地范围示意",
    });
  const orderedLines = [...lines].sort(
    (a, b) =>
      Number(a.active) - Number(b.active) || Number(a.dash) - Number(b.dash),
  );

  useLayoutEffect(() => {
    const root = plot.current!;
    const stage = root.closest(".stage")!;
    const panel = stage.querySelector(".panel")!;
    const illustration = stage.querySelector(".illustration");
    if (!map && !illustration) return;
    const buttons = Array.from(root.querySelectorAll<HTMLElement>(".pin"));
    const links = Array.from(root.querySelectorAll<SVGGElement>(".pinLink"));
    const circles = Array.from(
      root.querySelectorAll<SVGCircleElement>(".gateHalo"),
    );
    const mask = root.querySelector<HTMLElement>(".mapVeil");
    const boundary = root.querySelector<SVGRectElement>(".venueBoundary");
    const routePaths = Array.from(
      root.querySelectorAll<SVGPathElement>(".routePath"),
    );
    const arrows = Array.from(
      root.querySelectorAll<SVGPathElement>(".routeArrows"),
    );
    let frame = 0;
    function draw() {
      frame = 0;
      const base = root.getBoundingClientRect();
      const pic = illustration ? rectOf(illustration, base) : null;
      const panelBox = rectOf(panel, base);
      const mobile = innerWidth <= 760;
      const left = mobile ? 6 : right(panelBox) + 9;
      const bounds: Box = {
        x: left,
        y: 6,
        w: base.width - left - 7,
        h: (mobile ? panelBox.y : base.height) - 13,
      };
      const blocked = Array.from(stage.querySelectorAll(blockers), (n) =>
        rectOf(n, base),
      ).filter((b) => b.w && b.h);
      const project = (xy: XY): Point => {
        if (pic)
          return {
            x: pic.x + (pic.w * xy[0]) / 100,
            y: pic.y + (pic.h * xy[1]) / 100,
          };
        const pixel = map.lngLatToContainer(xy);
        return { x: pixel.x, y: pixel.y };
      };
      const measured = labels.map((mark, i) => ({
        ...project(mark.xy),
        kind: kindOf(mark),
        selected: !!focus && mark.id === focus,
        w: buttons[i].offsetWidth,
        h: buttons[i].offsetHeight,
      }));
      const placed = placeLabels(measured, bounds, blocked);
      if (venue && boundary) {
        const start = project(venue.nw),
          end = project(venue.se);
        boundary.setAttribute("x", String(start.x));
        boundary.setAttribute("y", String(start.y));
        boundary.setAttribute("width", String(Math.max(0, end.x - start.x)));
        boundary.setAttribute("height", String(Math.max(0, end.y - start.y)));
      }
      const holes: string[] = [];
      circles.forEach((circle, i) => {
        const xy = gates[i];
        const { x, y } = project(xy);
        const radius = Math.abs(
          y -
            project([xy[0], xy[1] + (gates.length > 1 ? 115 : 140) / 111320]).y,
        );
        circle.setAttribute("cx", String(x));
        circle.setAttribute("cy", String(y));
        circle.setAttribute("r", String(radius));
        holes.push(
          "radial-gradient(circle " +
            radius +
            "px at " +
            x +
            "px " +
            y +
            "px, transparent 94%, black 100%)",
        );
      });
      if (mask) mask.style.maskImage = holes.join(",") || "none";
      orderedLines.forEach((line, i) => {
        const points = line.path.map(project);
        const d = points
          .map(
            ({ x, y }, j) =>
              (j ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1),
          )
          .join("");
        routePaths[i].setAttribute("d", d);
        let rest = 40,
          ticks = "";
        if (line.active && !line.dash)
          for (let j = 1; j < points.length; j++) {
            const a = points[j - 1],
              b = points[j],
              dx = b.x - a.x,
              dy = b.y - a.y,
              len = Math.hypot(dx, dy);
            if (!len) continue;
            const ux = dx / len,
              uy = dy / len;
            while (rest < len) {
              const x = a.x + rest * ux,
                y = a.y + rest * uy;
              if (x >= 0 && y >= 0 && x <= base.width && y <= base.height)
                ticks +=
                  "M" +
                  (x - 3 * ux - 2 * uy) +
                  " " +
                  (y - 3 * uy + 2 * ux) +
                  "L" +
                  x +
                  " " +
                  y +
                  "L" +
                  (x - 3 * ux + 2 * uy) +
                  " " +
                  (y - 3 * uy - 2 * ux);
              rest += 68;
            }
            rest -= len;
          }
        arrows[i].setAttribute("d", ticks);
      });
      buttons.forEach((el, i) => {
        const { x, y, kind } = measured[i],
          pos = placed[i];
        const group = links[i],
          line = group.firstElementChild!;
        const inside =
          x >= bounds.x &&
          x <= right(bounds) &&
          y >= bounds.y &&
          y <= bottom(bounds);
        const dot =
          inside &&
          kind !== "campus" &&
          kind !== "postInfo" &&
          (!!pos || kind !== "routeCost");
        el.style.visibility = pos ? "visible" : "hidden";
        group.style.display = dot ? "" : "none";
        if (dot)
          group.setAttribute("transform", "translate(" + x + " " + y + ")");
        if (!pos) {
          line.setAttribute("d", "");
          return;
        }
        el.style.transform = "translate3d(" + pos.x + "px," + pos.y + "px,0)";
        if (!dot) return;
        const dx = Math.max(pos.x + 4, Math.min(x, right(pos) - 4)) - x;
        const dy = Math.max(pos.y + 4, Math.min(y, bottom(pos) - 4)) - y;
        line.setAttribute(
          "d",
          Math.hypot(dx, dy) > 4 ? "M0 0L" + dx + " " + dy : "",
        );
      });
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    scheduleRef.current = schedule;
    const observer = new ResizeObserver(schedule);
    for (const el of [
      root,
      panel,
      ...buttons,
      ...stage.querySelectorAll(blockers + ",.aiDock,.mapTop"),
    ])
      observer.observe(el);
    if (illustration) observer.observe(illustration);
    draw();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });

  useLayoutEffect(() => {
    if (!map || fixture) return;
    const onMap = () => scheduleRef.current();
    events.forEach((evt) => map.on(evt, onMap));
    return () => {
      events.forEach((evt) => map.off(evt, onMap));
    };
  }, [map, fixture]);

  return (
    <div className="mapPlot" ref={plot}>
      {!fixture && !original && <div className="mapVeil" />}
      <svg className="mapInk" aria-hidden="true">
        {venue && (
          <rect
            className="venueBoundary"
            rx="16"
            fill="#007c9a"
            fillOpacity=".035"
            stroke="#4287a1"
            strokeOpacity=".7"
            strokeWidth="1.6"
            strokeDasharray="6 6"
          />
        )}
        {!fixture &&
          gates.map((_, i) => (
            <circle
              key={i}
              className="gateHalo"
              fill={gates.length > 1 ? "#20c9af" : "#ffdb45"}
              fillOpacity={original ? ".06" : ".17"}
              stroke={gates.length > 1 ? "#16887e" : "#da9f06"}
              strokeOpacity=".78"
              strokeWidth="1.8"
            />
          ))}
        {orderedLines.map((l, i) => (
          <g
            key={i}
            opacity={l.active ? 0.98 : 0.36}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          >
            <defs>
              <path id={"way-route-" + i} className="routePath" />
            </defs>
            <use
              href={"#way-route-" + i}
              stroke="#fff"
              strokeWidth={l.active ? 9 : 7}
              strokeOpacity=".94"
            />
            <use
              href={"#way-route-" + i}
              className="routeColor"
              style={{
                stroke: l.color,
                strokeWidth: l.active ? 5.5 : 4,
                strokeDasharray: l.dash ? "8 8" : "none",
              }}
            />
            <path className="routeArrows" stroke="white" strokeWidth="1.7" />
          </g>
        ))}
        {labels.map((m, i) => (
          <g
            className="pinLink"
            key={i}
            color={
              m.kind.endsWith(" save")
                ? "#0d7a5f"
                : m.kind.endsWith(" direct")
                  ? "#115dd8"
                  : tone(kindOf(m))
            }
          >
            <path
              stroke="currentColor"
              strokeWidth="1.35"
              fill="none"
              opacity=".85"
            />
            <circle
              r="4"
              fill="currentColor"
              stroke="white"
              strokeWidth="1.6"
            />
          </g>
        ))}
      </svg>
      {labels.map((m, i) => {
        const kind = kindOf(m),
          Icon = icons[kind],
          canSelect = !!m.id || picking;
        return (
          <button
            key={i}
            className={
              "pin " + m.kind + (focus && m.id === focus ? " focused" : "")
            }
            title={m.note || m.label}
            aria-label={m.note || m.label}
            disabled={!canSelect}
            onClick={() => onMark(m)}
          >
            {Icon && <Icon />}
            {kind === "post" || kind === "candidate" ? (
              m.label
            ) : (
              <span className="labelText">{m.label}</span>
            )}
            {kind === "postInfo" && m.noteSub && <small>{m.noteSub}</small>}
          </button>
        );
      })}
    </div>
  );
}
