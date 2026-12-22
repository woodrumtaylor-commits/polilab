"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

export interface TipRow {
  label: string;
  value: string;
  color?: string;
}

/** An area of the chart that shows details on hover, tap or keyboard focus. */
export interface Hit {
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  rows: TipRow[];
  /** Corner radius of the highlight outline. */
  radius?: number;
}

export interface ChartLayout {
  height: number;
  body: ReactNode;
  hits: Hit[];
}

/**
 * Shared shell of every chart: measures the available width, draws the SVG at true pixel size,
 * and provides one tooltip that works with mouse, touch and the arrow keys.
 */
export function ChartFrame({
  name,
  description,
  layout,
  nearest = false,
}: {
  /** Short accessible name, e.g. "Bar chart of Presidential approval". */
  name: string;
  /** Text alternative: the chart's content in a sentence or two. */
  description: string;
  layout: (width: number) => ChartLayout;
  /** Pick the closest mark within reach instead of the mark under the pointer (dense scatterplots). */
  nearest?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const descriptionId = useId();

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setWidth(Math.floor(element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { height, body, hits } = width > 0 ? layout(width) : { height: 240, body: null, hits: [] };
  const hit = active !== null ? hits[active] : undefined;

  function find(event: PointerEvent<SVGSVGElement>): number | null {
    const bounds = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - bounds.left;
    const py = event.clientY - bounds.top;
    if (nearest) {
      let best: number | null = null;
      let distance = 24;
      hits.forEach((candidate, i) => {
        const d = Math.hypot(candidate.x + candidate.width / 2 - px, candidate.y + candidate.height / 2 - py) - candidate.width / 2;
        if (d < distance) {
          distance = d;
          best = i;
        }
      });
      return best;
    }
    const index = hits.findIndex((h) => px >= h.x - 1 && px <= h.x + h.width + 1 && py >= h.y - 1 && py <= h.y + h.height + 1);
    return index === -1 ? null : index;
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step && hits.length) {
      event.preventDefault();
      setActive((current) => (current === null ? (step > 0 ? 0 : hits.length - 1) : (current + step + hits.length) % hits.length));
    } else if (event.key === "Escape") {
      setActive(null);
    }
  }

  return (
    <div ref={box} className="relative w-full min-w-0">
      <p id={descriptionId} className="sr-only">
        {description} Use the arrow keys to move between marks.
      </p>
      {width > 0 ? (
        <svg
          data-chart=""
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={name}
          aria-describedby={descriptionId}
          tabIndex={0}
          className="block touch-pan-y rounded-md font-sans"
          onPointerMove={(event) => setActive(find(event))}
          onPointerDown={(event) => setActive(find(event))}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {body}
          {hit ? (
            <rect
              data-hover=""
              x={hit.x - 1.5}
              y={hit.y - 1.5}
              width={hit.width + 3}
              height={hit.height + 3}
              rx={hit.radius ?? 5}
              fill="none"
              stroke="#0f172a"
              strokeOpacity={0.55}
              strokeWidth={1.5}
            />
          ) : null}
        </svg>
      ) : (
        <div style={{ height }} />
      )}
      {hit ? <Tooltip hit={hit} chartWidth={width} /> : null}
      <p className="sr-only" aria-live="polite">
        {hit ? `${hit.title}: ${hit.rows.map((row) => `${row.label} ${row.value}`).join(", ")}` : ""}
      </p>
    </div>
  );
}

const TIP_WIDTH = 230;

function Tooltip({ hit, chartWidth }: { hit: Hit; chartWidth: number }) {
  const centre = hit.x + hit.width / 2;
  const left = Math.max(0, Math.min(chartWidth - TIP_WIDTH, centre - TIP_WIDTH / 2));
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-20 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
      style={{ left, top: hit.y - 10, width: TIP_WIDTH, transform: hit.y > 110 ? "translateY(-100%)" : `translateY(${hit.height + 20}px)` }}
    >
      <p className="mb-1 font-medium text-slate-600">{hit.title}</p>
      {hit.rows.map((row) => (
        <p key={row.label} className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-baseline gap-1.5 text-slate-600">
            {row.color ? <span className="h-0.5 w-3 shrink-0 self-center rounded" style={{ background: row.color }} /> : null}
            <span className="min-w-0">{row.label}</span>
          </span>
          <span className="tabular shrink-0 font-semibold text-slate-900">{row.value}</span>
        </p>
      ))}
    </div>
  );
}
