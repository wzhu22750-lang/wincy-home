"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  computeInkBoundsFromPaths,
  rawPointsToSvgPath,
  type PenThickness,
  type RawInkPoint,
} from "@/lib/ink-stroke";
import type { ReplyInkData } from "@/lib/reply-format";

const LOGICAL_WIDTH = 560;
const STEP_HEIGHT = 110;
const MIN_HEIGHT = 220;
const MAX_HEIGHT = 660;
const GRID_SPACING = 44;
const MAX_STROKES = 400;

type GuideMode = "ruled" | "grid" | "blank";

interface HandwritingPadProps {
  value: ReplyInkData | null;
  onChange: (next: ReplyInkData | null) => void;
}

function getRequiredHeight(value: ReplyInkData | null): number {
  if (!value) return MIN_HEIGHT;
  const needed = Math.ceil((value.y + value.h + 24) / STEP_HEIGHT) * STEP_HEIGHT;
  return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, needed));
}

export function HandwritingPad({ value, onChange }: HandwritingPadProps) {
  const [padHeight, setPadHeight] = useState<number>(() => getRequiredHeight(value));
  const [guideMode, setGuideMode] = useState<GuideMode>("ruled");
  const [thickness, setThickness] = useState<PenThickness>("medium");
  const [activePath, setActivePath] = useState("");

  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pointsRef = useRef<RawInkPoint[]>([]);

  useEffect(() => {
    const needed = getRequiredHeight(value);
    setPadHeight((prev) => (needed > prev ? needed : prev));
  }, [value]);

  const paths = value?.paths ?? [];

  function toLogicalPoint(
    clientX: number,
    clientY: number,
    pressure: number,
    timeStamp: number,
    pointerType: string,
  ): RawInkPoint | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    const x = Math.max(
      0,
      Math.min(LOGICAL_WIDTH, ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH),
    );
    const y = Math.max(
      0,
      Math.min(padHeight, ((clientY - rect.top) / rect.height) * padHeight),
    );
    return { x, y, p: pressure, t: timeStamp, pointerType };
  }

  function handlePointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (activePointerIdRef.current !== null) return;
    if (paths.length >= MAX_STROKES) return;

    const pt = toLogicalPoint(
      e.clientX,
      e.clientY,
      e.pressure,
      e.timeStamp,
      e.pointerType,
    );
    if (!pt) return;

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on unsupported browsers.
    }

    activePointerIdRef.current = e.pointerId;
    pointsRef.current = [pt];
    setActivePath(rawPointsToSvgPath(pointsRef.current, thickness));
  }

  function handlePointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const native = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : null;
    const events = coalesced && coalesced.length > 0 ? coalesced : [native];

    for (const ev of events) {
      const pt = toLogicalPoint(
        ev.clientX,
        ev.clientY,
        ev.pressure,
        ev.timeStamp,
        ev.pointerType || e.pointerType,
      );
      if (pt) {
        pointsRef.current.push(pt);
      }
    }

    setActivePath(rawPointsToSvgPath(pointsRef.current, thickness));
  }

  function finishStroke(e: ReactPointerEvent<SVGSVGElement>) {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors.
    }

    const pt = toLogicalPoint(
      e.clientX,
      e.clientY,
      e.pressure,
      e.timeStamp,
      e.pointerType,
    );
    if (pt) {
      pointsRef.current.push(pt);
    }

    const finalized = rawPointsToSvgPath(pointsRef.current, thickness);
    activePointerIdRef.current = null;
    pointsRef.current = [];
    setActivePath("");

    if (!finalized) return;
    const nextPaths = [...paths, finalized].slice(0, MAX_STROKES);
    onChange(computeInkBoundsFromPaths(nextPaths, LOGICAL_WIDTH));
  }

  function handleUndo() {
    if (paths.length === 0) return;
    const nextPaths = paths.slice(0, -1);
    onChange(nextPaths.length > 0 ? computeInkBoundsFromPaths(nextPaths, LOGICAL_WIDTH) : null);
  }

  function handleClear() {
    if (paths.length === 0) return;
    onChange(null);
  }

  const horizontalLines: number[] = [];
  for (let y = GRID_SPACING; y < padHeight; y += GRID_SPACING) {
    horizontalLines.push(y);
  }

  const verticalLines: number[] = [];
  if (guideMode === "grid") {
    for (let x = GRID_SPACING; x < LOGICAL_WIDTH; x += GRID_SPACING) {
      verticalLines.push(x);
    }
  }

  return (
    <div className="ink-pad-sheet">
      <div className="ink-pad-header">
        <div className="ink-pad-group">
          <div className="ink-pad-group" role="group" aria-label="笔锋粗细">
            <span className="ink-pad-label">笔幅</span>
            {(
              [
                ["fine", "细"],
                ["medium", "中"],
                ["bold", "粗"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`ink-text-opt ${thickness === key ? "is-active" : ""}`}
                onClick={() => setThickness(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="ink-divider" aria-hidden="true">
            |
          </span>

          <div className="ink-pad-group" role="group" aria-label="信纸底纹">
            <span className="ink-pad-label">底纹</span>
            {(
              [
                ["ruled", "横线"],
                ["grid", "方格"],
                ["blank", "空白"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`ink-text-opt ${guideMode === key ? "is-active" : ""}`}
                onClick={() => setGuideMode(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="ink-pad-group">
          <button
            type="button"
            className="ink-text-action"
            disabled={paths.length === 0}
            onClick={handleUndo}
          >
            撤销
          </button>
          <button
            type="button"
            className="ink-text-action"
            disabled={padHeight >= MAX_HEIGHT}
            onClick={() =>
              setPadHeight((prev) => Math.min(MAX_HEIGHT, prev + STEP_HEIGHT))
            }
          >
            加高
          </button>
          <button
            type="button"
            className="ink-text-action"
            disabled={paths.length === 0}
            onClick={handleClear}
          >
            清空
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        className="ink-pad-surface"
        viewBox={`0 0 ${LOGICAL_WIDTH} ${padHeight}`}
        style={{ aspectRatio: `${LOGICAL_WIDTH} / ${padHeight}` }}
        role="application"
        aria-label="硬笔手写回信画板"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
      >
        {guideMode !== "blank"
          ? horizontalLines.map((y) => (
              <line
                key={`h-${y}`}
                x1={0}
                y1={y}
                x2={LOGICAL_WIDTH}
                y2={y}
                stroke="#e4e4e4"
                strokeWidth={1}
                pointerEvents="none"
              />
            ))
          : null}
        {guideMode === "grid"
          ? verticalLines.map((x) => (
              <line
                key={`v-${x}`}
                x1={x}
                y1={0}
                x2={x}
                y2={padHeight}
                stroke="#eaeaea"
                strokeWidth={1}
                pointerEvents="none"
              />
            ))
          : null}

        {paths.map((d, idx) => (
          <path key={idx} d={d} fill="currentColor" pointerEvents="none" />
        ))}
        {activePath ? (
          <path d={activePath} fill="currentColor" pointerEvents="none" />
        ) : null}
      </svg>
    </div>
  );
}
