/**
 * Copies the tables inside an element as both HTML (Word, Google Docs) and tab-separated text (Excel).
 * Reads the rendered tables, so whatever is on screen is what gets pasted.
 */
export async function copyTables(container: HTMLElement): Promise<void> {
  const figures = Array.from(container.querySelectorAll<HTMLElement>("figure[data-table]"));
  const html = figures.map(figureHtml).join("<p>&nbsp;</p>");
  const text = figures.map(figureText).join("\n\n");
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      }),
    ]);
  } else {
    await navigator.clipboard.writeText(text);
  }
}

const clean = (element: Element) => (element.textContent ?? "").replace(/\s+/g, " ").trim();
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function notes(figure: HTMLElement): string[] {
  return Array.from(figure.querySelectorAll("[data-notes] p")).map(clean).filter(Boolean);
}

function figureHtml(figure: HTMLElement): string {
  const table = figure.querySelector("table")!;
  const font = "font-family:'Times New Roman',serif;font-size:11pt;";
  const rows = Array.from(table.rows);
  const body = rows
    .map((row, i) => {
      const lastHead = row.parentElement?.tagName === "THEAD" && rows[i + 1]?.parentElement?.tagName !== "THEAD";
      const firstFoot = row.parentElement?.tagName === "TFOOT" && rows[i - 1]?.parentElement?.tagName !== "TFOOT";
      const rule =
        (i === 0 ? "border-top:1.5pt solid #000;" : "") +
        (firstFoot ? "border-top:0.75pt solid #000;" : "") +
        (lastHead ? "border-bottom:0.75pt solid #000;" : "") +
        (i === rows.length - 1 ? "border-bottom:1.5pt solid #000;" : "");
      const cells = Array.from(row.cells).map((cell) => {
        const left = cell.tagName === "TH" && (cell.scope === "row" || cell.scope === "rowgroup" || (i === 0 && cell.cellIndex === 0));
        const align = left ? "left" : cell.colSpan > 1 && cell.scope === "colgroup" ? "center" : "right";
        const indent = cell.className.includes("!pl-7") ? "padding-left:16pt;" : "";
        const spans = `${cell.colSpan > 1 ? ` colspan="${cell.colSpan}"` : ""}${cell.rowSpan > 1 ? ` rowspan="${cell.rowSpan}"` : ""}`;
        return `<td${spans} style="${font}${rule}text-align:${align};padding:3pt 6pt;${indent}">${escape(clean(cell))}</td>`;
      });
      return `<tr>${cells.join("")}</tr>`;
    })
    .join("");
  const caption = table.caption ? `<p style="${font}"><b>${escape(clean(table.caption))}</b></p>` : "";
  const footer = notes(figure).map((note) => `<p style="${font}font-size:9pt;">${escape(note)}</p>`).join("");
  return `${caption}<table style="border-collapse:collapse;">${body}</table>${footer}`;
}

function figureText(figure: HTMLElement): string {
  const table = figure.querySelector("table")!;
  const grid: string[][] = [];
  Array.from(table.rows).forEach((row, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of Array.from(row.cells)) {
      while (grid[r][c] !== undefined) c++;
      for (let i = 0; i < cell.rowSpan; i++) {
        grid[r + i] ??= [];
        for (let j = 0; j < cell.colSpan; j++) grid[r + i][c + j] = i === 0 && j === 0 ? clean(cell) : "";
      }
      c += cell.colSpan;
    }
  });
  const caption = table.caption ? [clean(table.caption)] : [];
  // A leading minus sign must be a plain hyphen for Excel to read the cell as a number.
  const lines = grid.map((row) => Array.from(row, (value) => (value ?? "").replace(/\u2212/g, "-")).join("\t"));
  return [...caption, ...lines, ...notes(figure)].join("\n");
}
