/** Text measuring and wrapping for SVG labels (SVG has no automatic wrapping). Browser only. */

let context: CanvasRenderingContext2D | null = null;
let family = "";

export function chartFont(): string {
  if (!family) family = getComputedStyle(document.body).fontFamily || "sans-serif";
  return family;
}

export function textWidth(text: string, size = 12, weight = 400): number {
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) return text.length * size * 0.56;
  context.font = `${weight} ${size}px ${chartFont()}`;
  return context.measureText(text).width;
}

/** Breaks a label into at most `maxLines` lines that fit, with an ellipsis when it still does not. */
export function wrapText(text: string, maxWidth: number, maxLines = 2, size = 12, weight = 400): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (!line || textWidth(candidate, size, weight) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (lines.length === maxLines - 1) {
      return [...lines, truncate([line, ...words.slice(i)].join(" "), maxWidth, size, weight)];
    }
    lines.push(line);
    line = words[i];
  }
  return [...lines, truncate(line, maxWidth, size, weight)];
}

function truncate(text: string, maxWidth: number, size: number, weight: number): string {
  if (textWidth(text, size, weight) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && textWidth(`${cut}…`, size, weight) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}
