import { INK } from "./palette";
import { chartFont, textWidth, wrapText } from "./text";

const PADDING = 24;
const SCALE = 2;

/** Downloads a chart as a PNG with its title and source line, ready to paste into a paper. */
export async function downloadChart(svg: SVGSVGElement, options: { title: string; subtitle?: string; source: string; fileName: string }) {
  const chartWidth = svg.width.baseVal.value;
  const chartHeight = svg.height.baseVal.value;
  const titleLines = wrapText(options.title, chartWidth, 3, 16, 600);
  const subtitleLines = options.subtitle ? wrapText(options.subtitle, chartWidth, 2, 12) : [];
  const sourceLines = wrapText(options.source, chartWidth, 3, 11);
  const head = titleLines.length * 21 + subtitleLines.length * 16 + 14;
  const width = chartWidth + PADDING * 2;
  const height = PADDING + head + chartHeight + 14 + sourceLines.length * 14 + PADDING;

  const chart = svg.cloneNode(true) as SVGSVGElement;
  chart.querySelectorAll("[data-hover]").forEach((node) => node.remove());
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const lines = (list: string[], y: number, step: number, attributes: string) =>
    list.map((line, i) => `<text x="${PADDING}" y="${y + i * step}" ${attributes}>${escape(line)}</text>`).join("");

  const family = chartFont().replace(/"/g, "'");
  const markup =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="${family}">` +
    `<style>${await embeddedFonts()}</style>` +
    `<rect width="100%" height="100%" fill="#ffffff"/>` +
    lines(titleLines, PADDING + 14, 21, `font-size="16" font-weight="600" fill="${INK.primary}"`) +
    lines(subtitleLines, PADDING + titleLines.length * 21 + 10, 16, `font-size="12" fill="${INK.secondary}"`) +
    `<g transform="translate(${PADDING} ${PADDING + head})">${new XMLSerializer().serializeToString(chart)}</g>` +
    lines(sourceLines, height - PADDING - (sourceLines.length - 1) * 14, 14, `font-size="11" fill="${INK.muted}"`) +
    `</svg>`;

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.scale(SCALE, SCALE);
  context.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not create the image");

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = options.fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** An SVG drawn as an image cannot see the page's web fonts, so the ones in use are inlined. */
async function embeddedFonts(): Promise<string> {
  const wanted = chartFont().split(",")[0].replace(/["']/g, "").trim();
  textWidth("0"); // make sure the font has been requested
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue; // cross-origin stylesheet
    }
    for (const rule of Array.from(list)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      if (rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim() !== wanted) continue;
      const range = rule.style.getPropertyValue("unicode-range");
      if (range && !/U\+0+-0*FF/i.test(range)) continue; // Latin subset is enough for survey labels
      const url = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"))?.[1];
      if (!url) continue;
      try {
        const response = await fetch(new URL(url, sheet.href ?? location.href));
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        const weight = rule.style.getPropertyValue("font-weight") || "400";
        rules.push(`@font-face{font-family:'${wanted}';font-weight:${weight};src:url(data:font/woff2;base64,${btoa(binary)}) format('woff2');}`);
      } catch {
        // Fall back to a system font in the image.
      }
    }
  }
  return rules.join("");
}
