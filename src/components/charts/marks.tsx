import { INK } from "./palette";
import { textWidth, wrapText } from "./text";

/** Horizontal bar: square at the baseline, rounded at the data end. */
export function HBar({ x, y, width, height, fill, opacity }: { x: number; y: number; width: number; height: number; fill: string; opacity?: number }) {
  const w = Math.max(width, 0);
  const r = Math.min(4, w, height / 2);
  return <path d={`M${x},${y}h${w - r}q${r},0 ${r},${r}v${height - 2 * r}q0,${r} ${-r},${r}h${-(w - r)}z`} fill={fill} fillOpacity={opacity} />;
}

export function Label({
  x,
  y,
  lines,
  anchor = "start",
  size = 12,
  weight = 400,
  fill = INK.secondary,
  full,
  middle = false,
}: {
  x: number;
  y: number;
  lines: string[];
  anchor?: "start" | "middle" | "end";
  size?: number;
  weight?: number;
  fill?: string;
  /** Complete text, shown as a native tooltip when the label had to be shortened. */
  full?: string;
  /** Centre the block vertically on y instead of starting at y. */
  middle?: boolean;
}) {
  const lineHeight = size * 1.25;
  const first = middle ? y - ((lines.length - 1) * lineHeight) / 2 + size * 0.35 : y + size;
  return (
    <text x={x} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={fill}>
      {full && lines.join(" ") !== full ? <title>{full}</title> : null}
      {lines.map((line, i) => (
        <tspan key={i} x={x} y={first + i * lineHeight}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export interface LegendItem {
  label: string;
  color: string;
  shape?: "square" | "dot" | "hollow" | "line";
}

/** Lays legend entries out in wrapping rows; returns the height used. */
export function legendLayout(items: LegendItem[], width: number, x0 = 0) {
  const placed: { x: number; y: number; item: LegendItem; text: string }[] = [];
  let x = x0;
  let y = 0;
  for (const item of items) {
    const text = wrapText(item.label, width - x0 - 24, 1)[0];
    const w = 18 + textWidth(text) + 18;
    if (x > x0 && x + w - 18 > width) {
      x = x0;
      y += 20;
    }
    placed.push({ x, y, item, text });
    x += w;
  }
  return { placed, height: items.length ? y + 20 : 0 };
}

export function Legend({ layout, y }: { layout: ReturnType<typeof legendLayout>; y: number }) {
  return (
    <g transform={`translate(0 ${y})`}>
      {layout.placed.map(({ x, y: rowY, item, text }) => (
        <g key={item.label} transform={`translate(${x} ${rowY})`}>
          {item.shape === "dot" ? <circle cx={6} cy={8} r={5} fill={item.color} /> : null}
          {item.shape === "hollow" ? <circle cx={6} cy={8} r={4} fill={INK.surface} stroke={item.color} strokeWidth={2} /> : null}
          {item.shape === "line" ? <path d="M0,8h12" stroke={item.color} strokeWidth={2} /> : null}
          {!item.shape || item.shape === "square" ? <rect x={0} y={2} width={12} height={12} rx={3} fill={item.color} /> : null}
          <text x={18} y={12} fontSize={12} fill={INK.secondary}>
            {text}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Vertical hairline gridlines with tick labels underneath. */
export function XAxis({
  scale,
  values,
  labels,
  top,
  bottom,
  title,
  titleX,
}: {
  scale: (value: number) => number;
  values: number[];
  labels: string[];
  top: number;
  bottom: number;
  title?: string;
  titleX?: number;
}) {
  return (
    <g>
      {values.map((value) => (
        <path key={value} d={`M${Math.round(scale(value)) + 0.5},${top}V${bottom}`} stroke={INK.grid} />
      ))}
      {values.map((value, i) => (
        <text key={value} x={scale(value)} y={bottom + 16} textAnchor="middle" fontSize={11} fill={INK.muted} className="tabular">
          {labels[i]}
        </text>
      ))}
      {title ? (
        <text x={titleX} y={bottom + 36} textAnchor="middle" fontSize={12} fill={INK.secondary}>
          {title}
        </text>
      ) : null}
    </g>
  );
}
