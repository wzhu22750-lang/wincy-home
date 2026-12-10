import type { ReplyInkData } from "@/lib/reply-format";

export type PenThickness = "fine" | "medium" | "bold";

export interface RawInkPoint {
  x: number;
  y: number;
  p: number;
  t: number;
  pointerType?: string;
}

const THICKNESS_RADIUS: Record<PenThickness, number> = {
  fine: 1.15,
  medium: 1.65,
  bold: 2.35,
};

function fmt(n: number): number {
  return Number(n.toFixed(1));
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function buildDotPath(x: number, y: number, r: number): string {
  const rx = fmt(r);
  return (
    `M ${fmt(x - rx)} ${fmt(y)} ` +
    `Q ${fmt(x - rx)} ${fmt(y - rx)} ${fmt(x)} ${fmt(y - rx)} ` +
    `Q ${fmt(x + rx)} ${fmt(y - rx)} ${fmt(x + rx)} ${fmt(y)} ` +
    `Q ${fmt(x + rx)} ${fmt(y + rx)} ${fmt(x)} ${fmt(y + rx)} ` +
    `Q ${fmt(x - rx)} ${fmt(y + rx)} ${fmt(x - rx)} ${fmt(y)} Z`
  );
}

export function rawPointsToSvgPath(
  rawPoints: RawInkPoint[],
  thickness: PenThickness = "medium",
): string {
  if (!rawPoints || rawPoints.length === 0) return "";
  const baseR = THICKNESS_RADIUS[thickness];

  // Filter micro-jitter while preserving stroke endpoints.
  const filtered: RawInkPoint[] = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length; i++) {
    const prev = filtered[filtered.length - 1];
    const curr = rawPoints[i];
    const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const isLast = i === rawPoints.length - 1;
    if (dist >= 1.0 || (isLast && dist >= 0.3)) {
      filtered.push(curr);
    }
  }

  // Compute cumulative arc length to detect single dots vs. strokes.
  const cumLen: number[] = [0];
  for (let i = 1; i < filtered.length; i++) {
    const seg = Math.hypot(
      filtered[i].x - filtered[i - 1].x,
      filtered[i].y - filtered[i - 1].y,
    );
    cumLen.push(cumLen[i - 1] + seg);
  }
  const totalLen = cumLen[cumLen.length - 1];

  if (filtered.length === 1 || totalLen < 1.8) {
    const pt = filtered[0];
    const hasStylusPressure = pt.pointerType === "pen" && pt.p > 0 && pt.p !== 0.5;
    const dotR = hasStylusPressure
      ? baseR * (0.65 + 0.75 * clamp(pt.p, 0.05, 1))
      : baseR * 1.05;
    return buildDotPath(pt.x, pt.y, dotR);
  }

  // Gently smooth interior coordinates for cleaner hard-pen curves.
  const smoothed = filtered.map((pt, i) => {
    if (i === 0 || i === filtered.length - 1) {
      return { ...pt };
    }
    const prev = filtered[i - 1];
    const next = filtered[i + 1];
    return {
      ...pt,
      x: prev.x * 0.25 + pt.x * 0.5 + next.x * 0.25,
      y: prev.y * 0.25 + pt.y * 0.5 + next.y * 0.25,
    };
  });

  // Compute raw radius per point from pressure (Apple Pencil) or velocity (mouse/touch).
  const rawRadii: number[] = [];
  for (let i = 0; i < smoothed.length; i++) {
    const curr = smoothed[i];
    const prev = smoothed[Math.max(0, i - 1)];
    const hasStylusPressure =
      curr.pointerType === "pen" && curr.p > 0 && Math.abs(curr.p - 0.5) > 0.001;

    let scale: number;
    if (hasStylusPressure) {
      scale = 0.52 + 0.96 * clamp(curr.p, 0.05, 1);
    } else if (i === 0) {
      scale = 0.95;
    } else {
      const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
      const dt = Math.max(4, curr.t - prev.t);
      const velocity = dist / dt;
      scale = clamp(1.18 - velocity * 0.26, 0.55, 1.18);
    }
    rawRadii.push(baseR * scale);
  }

  // Smooth radii and apply subtle entry + tapered exit (出锋).
  const radii = rawRadii.map((r, i) => {
    const prev = rawRadii[Math.max(0, i - 1)];
    const next = rawRadii[Math.min(rawRadii.length - 1, i + 1)];
    let smoothedR = prev * 0.25 + r * 0.5 + next * 0.25;

    const distFromStart = cumLen[i];
    if (totalLen > 12 && distFromStart < 6) {
      const startFactor = 0.78 + 0.22 * (distFromStart / 6);
      smoothedR *= startFactor;
    }

    const distToEnd = totalLen - cumLen[i];
    if (totalLen > 12 && distToEnd < 14) {
      const endFactor = 0.22 + 0.78 * clamp(distToEnd / 14, 0, 1);
      smoothedR *= endFactor;
    }

    return Math.max(0.32, smoothedR);
  });

  const left: Array<{ x: number; y: number }> = [];
  const right: Array<{ x: number; y: number }> = [];
  const tangents: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < smoothed.length; i++) {
    const a = smoothed[Math.max(0, i - 1)];
    const b = smoothed[Math.min(smoothed.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    tangents.push({ x: dx, y: dy });

    const nx = -dy;
    const ny = dx;
    const r = radii[i];
    left.push({ x: smoothed[i].x + nx * r, y: smoothed[i].y + ny * r });
    right.push({ x: smoothed[i].x - nx * r, y: smoothed[i].y - ny * r });
  }

  const p0 = smoothed[0];
  const pn = smoothed[smoothed.length - 1];
  const t0 = tangents[0];
  const tn = tangents[tangents.length - 1];
  const startTip = {
    x: p0.x - t0.x * radii[0],
    y: p0.y - t0.y * radii[0],
  };
  const endTip = {
    x: pn.x + tn.x * radii[radii.length - 1],
    y: pn.y + tn.y * radii[radii.length - 1],
  };

  const parts: string[] = [`M ${fmt(left[0].x)} ${fmt(left[0].y)}`];
  for (let i = 0; i < left.length - 1; i++) {
    const mx = (left[i].x + left[i + 1].x) / 2;
    const my = (left[i].y + left[i + 1].y) / 2;
    parts.push(`Q ${fmt(left[i].x)} ${fmt(left[i].y)} ${fmt(mx)} ${fmt(my)}`);
  }

  const lastL = left[left.length - 1];
  const lastR = right[right.length - 1];
  parts.push(`L ${fmt(lastL.x)} ${fmt(lastL.y)}`);
  parts.push(`Q ${fmt(endTip.x)} ${fmt(endTip.y)} ${fmt(lastR.x)} ${fmt(lastR.y)}`);

  for (let i = right.length - 1; i > 0; i--) {
    const mx = (right[i].x + right[i - 1].x) / 2;
    const my = (right[i].y + right[i - 1].y) / 2;
    parts.push(`Q ${fmt(right[i].x)} ${fmt(right[i].y)} ${fmt(mx)} ${fmt(my)}`);
  }

  parts.push(`L ${fmt(right[0].x)} ${fmt(right[0].y)}`);
  parts.push(`Q ${fmt(startTip.x)} ${fmt(startTip.y)} ${fmt(left[0].x)} ${fmt(left[0].y)} Z`);

  return parts.join(" ");
}

export function computeInkBoundsFromPaths(
  paths: string[],
  logicalWidth = 560,
): ReplyInkData | null {
  if (!Array.isArray(paths) || paths.length === 0) return null;

  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const d of paths) {
    const nums = d.match(/-?\d+(?:\.\d+)?/g);
    if (!nums) continue;
    for (let i = 1; i < nums.length; i += 2) {
      const y = Number(nums[i]);
      if (!Number.isFinite(y)) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return null;
  }

  const y = Math.max(0, Math.floor(minY - 14));
  const h = Math.max(48, Math.ceil(maxY + 14) - y);

  return {
    w: logicalWidth,
    y,
    h,
    paths,
  };
}
