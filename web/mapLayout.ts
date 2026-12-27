import type { XY } from "../domain/model";
import { meters } from "../domain/space";

export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type MapMark = {
  xy: XY;
  kind: string;
  label: string;
  id?: string;
  note?: string;
  noteSub?: string;
};
export type RouteLine = {
  path: XY[];
  color: string;
  dash: boolean;
  active: boolean;
};
export type Label = Box & { kind: string; selected: boolean };
export const right = (b: Box) => b.x + b.w;
export const bottom = (b: Box) => b.y + b.h;
export function overlap(a: Box, b: Box, gap = 5) {
  return (
    a.x < right(b) + gap &&
    b.x < right(a) + gap &&
    a.y < bottom(b) + gap &&
    b.y < bottom(a) + gap
  );
}
function priority(label: Label) {
  const { kind, selected } = label;
  if (kind === "post" || kind === "candidate") return selected ? 0 : 1;
  if (kind === "gate" || kind === "wrong") return 2;
  if (selected) return 3;
  if (kind === "routeCost") return 5;
  if (kind === "postInfo" || kind === "campus") return 6;
  return 4;
}

// All distances here are CSS pixels, never metres. Only the callout moves.
// Stable ordering keeps equal-priority labels from swapping while panning.
export function placeLabels(
  labels: Label[],
  bounds: Box,
  blockers: Box[] = [],
) {
  const taken = [...blockers];
  const result: Array<Box | null> = labels.map(() => null);
  const ordered = labels
    .map((label, i) => ({ label, i }))
    .sort((a, b) => priority(a.label) - priority(b.label));
  const small = bounds.w < 550 || bounds.h < 360;
  for (const { label, i } of ordered) {
    const { x, y, w, h, kind } = label;
    if (
      x < bounds.x ||
      x > right(bounds) ||
      y < bounds.y ||
      y > bottom(bounds) ||
      w > bounds.w ||
      h > bounds.h
    )
      continue;
    const onSpot = kind === "post" || kind === "candidate" || kind === "campus";
    const above = kind === "gate" || kind === "wrong" || kind === "routeCost";
    const offsets: XY[] = onSpot ? [[0, 0]] : [];
    const limit =
      kind === "campus"
        ? 0
        : kind === "post" || kind === "candidate"
          ? 64
          : small
            ? 102
            : 142;
    for (let r = onSpot ? 7 : 10; r <= limit; r += small ? 14 : 18) {
      const side = above ? -1 : 1;
      const dy = side * (h / 2 + r);
      const dx = w / 2 + r;
      offsets.push(
        [0, dy],
        [0, -dy],
        [dx, 0],
        [-dx, 0],
        [-w * 0.38, dy],
        [w * 0.38, dy],
        [-w * 0.38, -dy],
        [w * 0.38, -dy],
        [dx, dy],
        [-dx, dy],
        [dx, -dy],
        [-dx, -dy],
      );
    }
    for (const [dx, dy] of offsets) {
      const pos: Box = {
        x: Math.round(
          Math.min(Math.max(bounds.x, x + dx - w / 2), right(bounds) - w),
        ),
        y: Math.round(
          Math.min(Math.max(bounds.y, y + dy - h / 2), bottom(bounds) - h),
        ),
        w,
        h,
      };
      if (taken.some((b) => overlap(b, pos, small ? 4 : 6))) continue;
      result[i] = pos;
      taken.push(pos);
      break;
    }
  }
  return result;
}

// A focus envelope, not a survey or an official campus boundary.
// Retain only nearby entrance anchors. A remote wrong destination would
// otherwise turn the entire district into the venue.
export function venueBounds(center: XY | undefined, gates: XY[], wrong?: XY) {
  if (!center || !gates.length) return;
  const close = gates.filter((p) => meters(center, p) < 2400);
  if (!close.length) return;
  const points = [center, ...close];
  if (
    wrong &&
    meters(center, wrong) <
      Math.min(
        1800,
        Math.max(650, ...close.map((p) => meters(p, center) * 2.25)),
      )
  )
    points.push(wrong);
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const west = Math.min(...xs),
    east = Math.max(...xs),
    south = Math.min(...ys),
    north = Math.max(...ys);
  const latUnit = 1 / 111320,
    lngUnit = latUnit / Math.cos((center[1] * Math.PI) / 180);
  const dx = (east - west) / lngUnit,
    dy = (north - south) / latUnit;
  const padX = Math.max(56, Math.min(260, dy * 0.34) - dx * 0.18) * lngUnit;
  const padY = Math.max(54, Math.min(240, dx * 0.27) - dy * 0.16) * latUnit;
  return {
    nw: [west - padX, north + padY] as XY,
    se: [east + padX, south - padY] as XY,
  };
}
