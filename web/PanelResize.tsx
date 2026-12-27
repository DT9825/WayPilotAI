import { useLayoutEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";

const storageKey = "waypilot.panelWidth";
const minWidth = 340;
function maxWidth() {
  return Math.max(
    minWidth,
    Math.min(640, Math.floor(window.innerWidth * 0.48)),
  );
}
function clamp(value: number) {
  return Math.round(Math.max(minWidth, Math.min(maxWidth(), value)));
}

// The stage owns the custom property. Map controls, the attribution and the panel
// can all follow the divider without re-rendering the activity or its forms.
export function PanelResize() {
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; width: number; id: number } | null>(null);
  const [width, setWidth] = useState(() => {
    try {
      return Number(localStorage.getItem(storageKey)) || 0;
    } catch {
      return 0;
    }
  });
  const [current, setCurrent] = useState(0);
  const [max, setMax] = useState(maxWidth);
  const [active, setActive] = useState(false);

  useLayoutEffect(() => {
    const el = handle.current!;
    const stage = el.parentElement!;
    function apply() {
      setMax(maxWidth());
      if (innerWidth > 760 && width)
        stage.style.setProperty("--side", clamp(width) + "px");
      else stage.style.removeProperty("--side");
    }
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [width]);

  useLayoutEffect(() => {
    const el = handle.current!;
    const panel = el.parentElement!.querySelector<HTMLElement>(".panel")!;
    const observer = new ResizeObserver(() => {
      setCurrent(panel.offsetWidth);
      el.style.top = panel.offsetTop + panel.offsetHeight / 2 + "px";
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  function persist(value: number) {
    try {
      if (value) localStorage.setItem(storageKey, String(value));
      else localStorage.removeItem(storageKey);
    } catch {
      /* Storage may be disabled in a private window. */
    }
  }
  function change(value: number) {
    const next = value ? clamp(value) : 0;
    setWidth(next);
    persist(next);
  }
  return (
    <div
      ref={handle}
      className={"panelResize" + (active ? " dragging" : "")}
      role="separator"
      aria-label="调整工作面板宽度"
      aria-controls="work-panel"
      aria-orientation="vertical"
      aria-valuemin={minWidth}
      aria-valuemax={max}
      aria-valuenow={current || minWidth}
      aria-valuetext={current + " 像素"}
      tabIndex={0}
      title="左右拖动调整宽度 · 双击恢复默认"
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          x: event.clientX,
          width: current,
          id: event.pointerId,
        };
        setActive(true);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        setWidth(clamp(start.width + event.clientX - start.x));
      }}
      onLostPointerCapture={(event) => {
        if (event.pointerId !== drag.current?.id) return;
        drag.current = null;
        setActive(false);
        persist(width);
      }}
      onDoubleClick={() => change(0)}
      onKeyDown={(event) => {
        const delta = event.shiftKey ? 50 : 10;
        const values: Record<string, number> = {
          ArrowLeft: current - delta,
          ArrowRight: current + delta,
          Home: minWidth,
          End: max,
          Enter: 0,
        };
        if (Object.hasOwn(values, event.key)) {
          event.preventDefault();
          change(values[event.key]);
        }
      }}
    >
      <GripVertical />
    </div>
  );
}
