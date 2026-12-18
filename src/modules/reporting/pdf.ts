/**
 * Innowit One Workspace — Zero-dependency PDF report writer
 *
 * Hand-built PDF 1.7 object graph using the standard Helvetica / Helvetica-Bold
 * Type1 fonts (no embedding, no external library, no browser screenshot).
 *
 * The document is written entirely in the ASCII range so that character counts
 * equal byte counts, which keeps the xref table offsets exact. Every text run is
 * sanitised before it reaches a content stream.
 *
 * Formatting rules: A4 portrait, 40pt side margins, repeating table headers on
 * every page, and a "Page X of Y" footer produced in a second pass once the total
 * page count is known.
 */

import type {
  ExecutiveReportModel,
  ReportAlign,
  ReportBarColor,
  ReportChart,
  ReportColumn,
  ReportRow,
  ReportTable,
} from './reportModel';
import { toPdfDate } from './reportModel';

// ============================================================================
// Page geometry and palette
// ============================================================================

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
/** Last usable y (measured from the top) before the footer band. */
const CONTENT_BOTTOM = PAGE_HEIGHT - 58;
const ROW_HEIGHT = 15;
const CELL_PADDING = 4;
const SIZE_BODY = 8.5;
const SIZE_SMALL = 7.5;
const SIZE_MICRO = 7;

type Rgb = [number, number, number];

const COLOR = {
  ink: [0.09, 0.11, 0.16] as Rgb,
  muted: [0.39, 0.45, 0.55] as Rgb,
  rule: [0.80, 0.85, 0.90] as Rgb,
  teal: [0.0, 0.702, 0.784] as Rgb,
  orange: [0.909, 0.388, 0.102] as Rgb,
  green: [0.063, 0.725, 0.506] as Rgb,
  amber: [0.961, 0.62, 0.043] as Rgb,
  red: [0.878, 0.212, 0.086] as Rgb,
  darkBand: [0.106, 0.141, 0.212] as Rgb,
  slate: [0.42, 0.47, 0.55] as Rgb,
  zebra: [0.973, 0.976, 0.984] as Rgb,
  totalBand: [0.918, 0.937, 0.957] as Rgb,
  white: [1, 1, 1] as Rgb,
  noteBg: [0.996, 0.965, 0.933] as Rgb,
} satisfies Record<string, Rgb>;

function barColor(name: ReportBarColor): Rgb {
  switch (name) {
    case 'teal':
      return COLOR.teal;
    case 'orange':
      return COLOR.orange;
    case 'green':
      return COLOR.green;
    case 'amber':
      return COLOR.amber;
    case 'red':
      return COLOR.red;
    case 'dark':
      return COLOR.darkBand;
    case 'slate':
    default:
      return COLOR.slate;
  }
}

// ============================================================================
// Standard font metrics (Adobe AFM widths, per 1000 units, ASCII 32..126)
// ============================================================================

const HELVETICA_WIDTHS: number[] = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const HELVETICA_BOLD_WIDTHS: number[] = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

// Fail loudly on a mistyped metric table rather than emitting skewed columns.
if (HELVETICA_WIDTHS.length !== 95 || HELVETICA_BOLD_WIDTHS.length !== 95) {
  throw new Error('PDF font width tables are malformed (expected 95 ASCII entries each).');
}

function measureText(text: string, size: number, bold: boolean): number {
  const table = bold ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  let units = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const index = code - 32;
    units += index >= 0 && index < table.length ? table[index] : 500;
  }
  return (units / 1000) * size;
}

// ============================================================================
// Text sanitisation and escaping
// ============================================================================

const TRANSLITERATIONS: Record<string, string> = {
  '\u2013': '-',
  '\u2014': '-',
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2026': '...',
  '\u00A0': ' ',
  '\u00B7': '.',
  '\u20AC': 'EUR',
  '\u00A3': 'GBP',
  '\u00B0': 'deg',
  '\u00B1': '+/-',
  '\u00D7': 'x',
};

/** Reduce arbitrary text to printable ASCII so byte counts stay exact. */
export function toPdfAscii(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      out += value[i];
      continue;
    }
    if (code === 9 || code === 10 || code === 13) {
      out += ' ';
      continue;
    }
    const translated = TRANSLITERATIONS[value[i]];
    out += translated !== undefined ? translated : '?';
  }
  return out;
}

function escapePdfString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function num(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

// ============================================================================
// Low-level document writer
// ============================================================================

export interface PdfTextOptions {
  size?: number;
  bold?: boolean;
  color?: Rgb;
  align?: ReportAlign;
  /** Width of the box; required for right/center alignment and truncation. */
  width?: number;
  truncate?: boolean;
}

interface PdfMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  createdAt: Date;
}

class PdfDocument {
  private pages: string[][] = [];
  private current: string[] = [];

  constructor(private readonly metadata: PdfMetadata) {}

  get pageCount(): number {
    return this.pages.length;
  }

  beginPage(): number {
    this.current = [];
    this.pages.push(this.current);
    return this.pages.length;
  }

  activatePage(index: number): void {
    if (index < 0 || index >= this.pages.length) {
      throw new Error(`PDF page index ${index} is out of range.`);
    }
    this.current = this.pages[index];
  }

  private push(op: string): void {
    this.current.push(op);
  }

  fillRect(x: number, yTop: number, width: number, height: number, color: Rgb): void {
    const y = PAGE_HEIGHT - yTop - height;
    this.push(
      `${num(color[0])} ${num(color[1])} ${num(color[2])} rg ${num(x)} ${num(y)} ${num(width)} ${num(
        height
      )} re f`
    );
  }

  strokeLine(
    x1: number,
    yTop1: number,
    x2: number,
    yTop2: number,
    color: Rgb,
    width = 0.6
  ): void {
    this.push(
      `${num(color[0])} ${num(color[1])} ${num(color[2])} RG ${num(width)} w ${num(x1)} ${num(
        PAGE_HEIGHT - yTop1
      )} m ${num(x2)} ${num(PAGE_HEIGHT - yTop2)} l S`
    );
  }

  text(x: number, yTop: number, value: string, options: PdfTextOptions = {}): void {
    const size = options.size ?? SIZE_BODY;
    const bold = options.bold ?? false;
    const color = options.color ?? COLOR.ink;
    const align = options.align ?? 'left';
    const shouldTruncate = options.truncate ?? options.width !== undefined;

    let content = toPdfAscii(value);
    let available = options.width;

    if (available !== undefined && available < 0) available = 0;

    if (available !== undefined && shouldTruncate) {
      const limit = Math.max(0, available - CELL_PADDING);
      content = this.truncate(content, size, bold, limit);
    }

    if (content.length === 0) return;

    const textWidth = measureText(content, size, bold);
    let xLeft = x;
    if (align === 'right') {
      xLeft = available !== undefined ? x + available - textWidth : x - textWidth;
    } else if (align === 'center') {
      xLeft = available !== undefined ? x + (available - textWidth) / 2 : x - textWidth / 2;
    }

    const baselineFromBottom = PAGE_HEIGHT - (yTop + size * 0.8);
    this.push(
      `${num(color[0])} ${num(color[1])} ${num(color[2])} rg BT /${
        bold ? 'F2' : 'F1'
      } ${num(size)} Tf ${num(xLeft)} ${num(baselineFromBottom)} Td (${escapePdfString(
        content
      )}) Tj ET`
    );
  }

  private truncate(value: string, size: number, bold: boolean, maxWidth: number): string {
    if (maxWidth <= 0) return '';
    if (measureText(value, size, bold) <= maxWidth) return value;
    const ellipsis = '...';
    const ellipsisWidth = measureText(ellipsis, size, bold);
    if (ellipsisWidth > maxWidth) return '';
    let low = 0;
    let high = value.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (measureText(value.slice(0, mid), size, bold) + ellipsisWidth <= maxWidth) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return `${value.slice(0, low)}${ellipsis}`;
  }

  toBytes(): Uint8Array {
    if (this.pages.length === 0) {
      throw new Error('Cannot serialise a PDF with no pages.');
    }

    const objects: string[] = [];
    const kids = this.pages.map((_, index) => `${6 + index * 2} 0 R`).join(' ');

    objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[1] = `<< /Type /Pages /Count ${this.pages.length} /Kids [ ${kids} ] >>`;
    objects[2] =
      '<< /Title (' +
      escapePdfString(toPdfAscii(this.metadata.title)) +
      ') /Author (' +
      escapePdfString(toPdfAscii(this.metadata.author)) +
      ') /Subject (' +
      escapePdfString(toPdfAscii(this.metadata.subject)) +
      ') /Keywords (' +
      escapePdfString(toPdfAscii(this.metadata.keywords)) +
      ') /Creator (Innowit One Workspace) /Producer (Innowit One Report Engine) /CreationDate (' +
      toPdfDate(this.metadata.createdAt) +
      ') >>';
    objects[3] =
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[4] =
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

    this.pages.forEach((ops, index) => {
      const content = ops.join('\n');
      objects[5 + index * 2] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE_WIDTH)} ${num(PAGE_HEIGHT)}] ` +
        '/Resources << /Font << /F1 4 0 R /F2 5 0 R >> /ProcSet [/PDF /Text] >> ' +
        `/Contents ${7 + index * 2} 0 R >>`;
      objects[6 + index * 2] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
    });

    let out = '%PDF-1.7\n';
    const offsets: number[] = new Array(objects.length);

    for (let i = 0; i < objects.length; i += 1) {
      offsets[i] = out.length;
      out += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }

    const xrefOffset = out.length;
    out += `xref\n0 ${objects.length + 1}\n`;
    out += '0000000000 65535 f \n';
    for (let i = 0; i < offsets.length; i += 1) {
      out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\n`;
    out += `startxref\n${xrefOffset}\n%%EOF\n`;

    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i += 1) {
      const code = out.charCodeAt(i);
      // Guard: never emit a multi-byte character, it would invalidate the xref.
      bytes[i] = code >= 32 && code <= 126 ? code : code === 10 || code === 13 ? code : 63;
    }
    return bytes;
  }
}

// ============================================================================
// Layout engine
// ============================================================================

interface RenderState {
  y: number;
  model: ExecutiveReportModel;
}

function newContentPage(doc: PdfDocument, state: RenderState): void {
  doc.beginPage();
  if (doc.pageCount > 1) {
    doc.text(MARGIN_X, 26, `${state.model.title}`, {
      size: SIZE_MICRO,
      color: COLOR.muted,
      width: CONTENT_WIDTH / 2,
    });
    doc.text(MARGIN_X, 26, `Period: ${state.model.periodLabel}`, {
      size: SIZE_MICRO,
      color: COLOR.muted,
      align: 'right',
      width: CONTENT_WIDTH,
    });
    doc.strokeLine(MARGIN_X, 36, MARGIN_X + CONTENT_WIDTH, 36, COLOR.rule, 0.5);
    state.y = 48;
  } else {
    state.y = MARGIN_X;
  }
}

/** Returns true when a page break happened. */
function ensureSpace(doc: PdfDocument, state: RenderState, height: number): boolean {
  if (state.y + height <= CONTENT_BOTTOM) return false;
  newContentPage(doc, state);
  return true;
}

function drawParagraph(
  doc: PdfDocument,
  state: RenderState,
  text: string,
  options: { size?: number; bold?: boolean; color?: Rgb; width?: number; lineGap?: number } = {}
): void {
  const size = options.size ?? SIZE_BODY;
  const bold = options.bold ?? false;
  const color = options.color ?? COLOR.muted;
  const width = options.width ?? CONTENT_WIDTH;
  const lineGap = options.lineGap ?? 3;
  const clean = toPdfAscii(text);
  const words = clean.split(/\s+/).filter((word) => word.length > 0);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line.length === 0 ? word : `${line} ${word}`;
    if (measureText(candidate, size, bold) <= width - CELL_PADDING || line.length === 0) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line.length > 0) lines.push(line);

  for (const entry of lines) {
    if (ensureSpace(doc, state, size + lineGap)) {
      // Page break inside a paragraph: continue drawing on the fresh page.
    }
    doc.text(MARGIN_X, state.y, entry, { size, bold, color });
    state.y += size + lineGap;
  }
}

function drawSectionHeading(
  doc: PdfDocument,
  state: RenderState,
  label: string,
  title: string,
  subtitle?: string
): void {
  doc.text(MARGIN_X, state.y, label.toUpperCase(), {
    size: SIZE_MICRO,
    bold: true,
    color: COLOR.orange,
    width: CONTENT_WIDTH,
  });
  doc.text(MARGIN_X, state.y + 8, title, {
    size: 11,
    bold: true,
    color: COLOR.ink,
    width: CONTENT_WIDTH,
  });
  state.y += 22;
  if (subtitle) {
    doc.text(MARGIN_X, state.y, subtitle, {
      size: SIZE_SMALL,
      color: COLOR.muted,
      width: CONTENT_WIDTH,
    });
    state.y += 11;
  }
  doc.strokeLine(MARGIN_X, state.y, MARGIN_X + CONTENT_WIDTH, state.y, COLOR.rule, 0.5);
  state.y += 7;
}

function computeColumnWidths(columns: ReportColumn[]): number[] {
  const totalWeight = columns.reduce((acc, column) => acc + column.width, 0) || 1;
  return columns.map((column) => (column.width / totalWeight) * CONTENT_WIDTH);
}

/**
 * Presentation-only transform: insert thousands separators into pure numeric
 * cells. Non-numeric cells (percentages, "n/a", labels) pass through untouched,
 * so the CSV keeps the raw `1234567.89` form while the PDF reads `1,234,567.89`.
 */
function groupNumericCell(value: string): string {
  if (!/^-?\d+(\.\d+)?$/.test(value)) return value;
  const negative = value.startsWith('-');
  const body = negative ? value.slice(1) : value;
  const [integerPart, decimalPart] = body.split('.');
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${grouped}${decimalPart !== undefined ? `.${decimalPart}` : ''}`;
}

function drawTableHeaderRow(
  doc: PdfDocument,
  state: RenderState,
  columns: ReportColumn[],
  widths: number[]
): void {
  doc.fillRect(MARGIN_X, state.y, CONTENT_WIDTH, 15, COLOR.darkBand);
  let x = MARGIN_X;
  columns.forEach((column, index) => {
    const width = widths[index];
    const align: ReportAlign = column.align;
    doc.text(x, state.y + 4.2, column.label.toUpperCase(), {
      size: SIZE_MICRO,
      bold: true,
      color: COLOR.white,
      align,
      width,
    });
    x += width;
  });
  state.y += 15;
}

function drawTableRow(
  doc: PdfDocument,
  state: RenderState,
  row: ReportRow,
  columns: ReportColumn[],
  widths: number[],
  zebra: boolean
): void {
  const isTotal = row.isTotal === true;
  if (isTotal) {
    doc.fillRect(MARGIN_X, state.y, CONTENT_WIDTH, ROW_HEIGHT, COLOR.totalBand);
    doc.strokeLine(MARGIN_X, state.y, MARGIN_X + CONTENT_WIDTH, state.y, COLOR.slate, 0.7);
  } else if (zebra) {
    doc.fillRect(MARGIN_X, state.y, CONTENT_WIDTH, ROW_HEIGHT, COLOR.zebra);
  }

  let x = MARGIN_X;
  columns.forEach((column, index) => {
    const width = widths[index];
    const value = groupNumericCell(row.cells[index] ?? '');
    doc.text(x, state.y + 3.6, value, {
      size: SIZE_BODY,
      bold: isTotal,
      color: COLOR.ink,
      align: column.align,
      width,
    });
    x += width;
  });

  state.y += ROW_HEIGHT;
  doc.strokeLine(
    MARGIN_X,
    state.y,
    MARGIN_X + CONTENT_WIDTH,
    state.y,
    isTotal ? COLOR.slate : COLOR.rule,
    isTotal ? 0.7 : 0.35
  );
}

function drawTable(doc: PdfDocument, state: RenderState, table: ReportTable): void {
  const widths = computeColumnWidths(table.columns);

  ensureSpace(doc, state, 52);
  drawSectionHeading(doc, state, table.label, table.title, table.subtitle);
  drawTableHeaderRow(doc, state, table.columns, widths);

  if (table.rows.length === 0) {
    doc.text(MARGIN_X, state.y + 4, table.emptyMessage, {
      size: SIZE_BODY,
      color: COLOR.muted,
      width: CONTENT_WIDTH,
    });
    state.y += ROW_HEIGHT + 6;
    return;
  }

  table.rows.forEach((row, index) => {
    if (ensureSpace(doc, state, ROW_HEIGHT + 24)) {
      drawSectionHeading(
        doc,
        state,
        table.label,
        `${table.title} (continued)`,
        undefined
      );
      drawTableHeaderRow(doc, state, table.columns, widths);
    }
    drawTableRow(doc, state, row, table.columns, widths, index % 2 === 1);
  });

  if (table.totalsRow) {
    if (ensureSpace(doc, state, ROW_HEIGHT + 24)) {
      drawSectionHeading(doc, state, table.label, `${table.title} (continued)`, undefined);
      drawTableHeaderRow(doc, state, table.columns, widths);
    }
    drawTableRow(doc, state, table.totalsRow, table.columns, widths, false);
  }

  state.y += 14;
}

function drawChart(doc: PdfDocument, state: RenderState, chart: ReportChart): void {
  const barsPerGroup = Math.max(1, ...chart.groups.map((group) => group.bars.length));
  const groupHeight = barsPerGroup * 10 + 8;

  ensureSpace(doc, state, 56 + groupHeight);
  drawSectionHeading(doc, state, chart.label, chart.title, chart.subtitle);

  if (chart.groups.length === 0) {
    doc.text(MARGIN_X, state.y + 4, chart.emptyMessage, {
      size: SIZE_BODY,
      color: COLOR.muted,
      width: CONTENT_WIDTH,
    });
    state.y += ROW_HEIGHT + 6;
    return;
  }

  // Legend derived from the first group's bar definitions.
  let legendX = MARGIN_X;
  const seen = new Set<string>();
  chart.groups[0].bars.forEach((bar) => {
    if (seen.has(bar.label)) return;
    seen.add(bar.label);
    doc.fillRect(legendX, state.y + 1, 7, 7, barColor(bar.color));
    doc.text(legendX + 10, state.y, bar.label, { size: SIZE_MICRO, color: COLOR.muted });
    legendX += 14 + measureText(bar.label, SIZE_MICRO, false) + 14;
  });
  state.y += 14;

  let maxValue = 0;
  chart.groups.forEach((group) => {
    group.bars.forEach((bar) => {
      maxValue = Math.max(maxValue, Math.abs(bar.value));
    });
  });
  if (maxValue <= 0) maxValue = 1;

  const labelWidth = 60;
  const valueWidth = 92;
  const barStart = MARGIN_X + labelWidth;
  const barMaxWidth = Math.max(24, CONTENT_WIDTH - labelWidth - valueWidth - 8);

  chart.groups.forEach((group) => {
    if (ensureSpace(doc, state, groupHeight + 16)) {
      drawSectionHeading(doc, state, chart.label, `${chart.title} (continued)`, undefined);
    }
    let y = state.y;
    group.bars.forEach((bar, index) => {
      if (index === 0) {
        doc.text(MARGIN_X, y, group.label, {
          size: SIZE_SMALL,
          bold: true,
          color: COLOR.ink,
          width: labelWidth,
        });
      }
      const ratio = Math.abs(bar.value) / maxValue;
      const barWidth = Math.max(1.2, ratio * barMaxWidth);
      doc.fillRect(barStart, y + 0.8, barWidth, 6.4, barColor(bar.color));
      doc.text(MARGIN_X, y, groupNumericCell(bar.display), {
        size: SIZE_SMALL,
        color: COLOR.ink,
        align: 'right',
        width: CONTENT_WIDTH,
      });
      y += 10;
    });
    state.y = y + 8;
  });

  if (chart.footnote) {
    doc.text(MARGIN_X, state.y, chart.footnote, {
      size: SIZE_MICRO,
      color: COLOR.muted,
      width: CONTENT_WIDTH,
    });
    state.y += 12;
  }
  state.y += 10;
}

function drawCover(doc: PdfDocument, state: RenderState, model: ExecutiveReportModel): void {
  doc.fillRect(MARGIN_X, 36, CONTENT_WIDTH, 4, COLOR.teal);
  doc.fillRect(MARGIN_X, 40, 96, 2, COLOR.orange);

  doc.text(MARGIN_X, 52, 'INNOWIT ONE BUSINESS SUITE', {
    size: 8.5,
    bold: true,
    color: COLOR.teal,
  });
  doc.text(MARGIN_X, 64, model.title, { size: 19, bold: true, color: COLOR.ink, width: CONTENT_WIDTH });

  state.y = 90;
  drawParagraph(doc, state, model.subtitle, { size: 9, color: COLOR.muted, lineGap: 2 });

  state.y += 6;
  doc.strokeLine(MARGIN_X, state.y, MARGIN_X + CONTENT_WIDTH, state.y, COLOR.rule, 0.7);
  state.y += 12;

  const half = CONTENT_WIDTH / 2 + 6;
  const leftX = MARGIN_X;
  const rightX = MARGIN_X + half;
  const rows: Array<[string, string, string, string]> = [
    ['Organization', model.organizationName, 'Generated At', model.generatedAtDisplay],
    ['KRA PIN', model.organizationPin, 'Active Period', model.periodLabel],
    ['Reporting Currency', model.currency, 'Period Window', model.periodWindowLabel],
    ['Prepared For', `${model.preparedFor} (${model.preparedRole})`, 'Scope', 'Live workspace session'],
  ];

  rows.forEach(([leftLabel, leftValue, rightLabel, rightValue]) => {
    doc.text(leftX, state.y, leftLabel.toUpperCase(), {
      size: SIZE_MICRO,
      color: COLOR.muted,
      width: half - 10,
    });
    doc.text(rightX, state.y, rightLabel.toUpperCase(), {
      size: SIZE_MICRO,
      color: COLOR.muted,
      width: half - 10,
    });
    doc.text(leftX, state.y + 9, leftValue, {
      size: 9,
      bold: true,
      color: COLOR.ink,
      width: half - 12,
    });
    doc.text(rightX, state.y + 9, rightValue, {
      size: 9,
      bold: true,
      color: COLOR.ink,
      width: half - 12,
    });
    state.y += 30;
  });

  doc.text(MARGIN_X, state.y, 'DATA SCOPE', {
    size: SIZE_MICRO,
    color: COLOR.muted,
    width: CONTENT_WIDTH,
  });
  state.y += 9;
  drawParagraph(doc, state, model.dataScope.join('  |  '), {
    size: SIZE_SMALL,
    color: COLOR.slate,
    lineGap: 2,
  });

  if (model.note) {
    state.y += 8;
    const boxHeight = 22;
    ensureSpace(doc, state, boxHeight + 8);
    doc.fillRect(MARGIN_X, state.y, CONTENT_WIDTH, boxHeight, COLOR.noteBg);
    doc.fillRect(MARGIN_X, state.y, 2.5, boxHeight, COLOR.orange);
    doc.text(MARGIN_X + 10, state.y + 7, `NOTE  ${model.note}`, {
      size: SIZE_SMALL,
      color: COLOR.ink,
      width: CONTENT_WIDTH - 20,
    });
    state.y += boxHeight + 6;
  }

  state.y += 16;
}

function drawFooter(
  doc: PdfDocument,
  model: ExecutiveReportModel,
  pageIndex: number,
  totalPages: number
): void {
  const y = PAGE_HEIGHT - 32;
  doc.strokeLine(MARGIN_X, y - 4, MARGIN_X + CONTENT_WIDTH, y - 4, COLOR.rule, 0.5);
  doc.text(MARGIN_X, y, `Generated ${model.generatedAtDisplay}`, {
    size: SIZE_MICRO,
    color: COLOR.muted,
    width: CONTENT_WIDTH / 2,
  });
  doc.text(MARGIN_X, y, `${model.organizationName} | PIN ${model.organizationPin}`, {
    size: SIZE_MICRO,
    color: COLOR.muted,
    align: 'center',
    width: CONTENT_WIDTH,
  });
  doc.text(MARGIN_X, y, `Page ${pageIndex + 1} of ${totalPages}`, {
    size: SIZE_MICRO,
    bold: true,
    color: COLOR.ink,
    align: 'right',
    width: CONTENT_WIDTH,
  });
}

// ============================================================================
// Public entry point
// ============================================================================

/**
 * Render the executive report model to a complete PDF byte array.
 * The result starts with `%PDF-1.7` and ends with `%%EOF`.
 */
export function renderExecutiveReportPdf(model: ExecutiveReportModel): Uint8Array {
  const doc = new PdfDocument({
    title: model.title,
    author: model.organizationName,
    subject: `${model.title} | Period: ${model.periodLabel} | Generated ${model.generatedAtDisplay}`,
    keywords: `executive report, ${model.organizationName}, ${model.currency}, ${model.periodKey}`,
    createdAt: new Date(model.generatedAtIso.replace(' ', 'T')),
  });

  const state: RenderState = { y: MARGIN_X, model };

  newContentPage(doc, state);
  drawCover(doc, state, model);

  model.blocks.forEach((block) => {
    if (block.kind === 'table') {
      drawTable(doc, state, block.table);
    } else {
      drawChart(doc, state, block.chart);
    }
  });

  ensureSpace(doc, state, 46);
  doc.strokeLine(MARGIN_X, state.y, MARGIN_X + CONTENT_WIDTH, state.y, COLOR.rule, 0.5);
  state.y += 8;
  drawParagraph(
    doc,
    state,
    'Prepared from live in-application workspace data. Figures reflect the active period filter and are management information, not audited financial statements.',
    { size: SIZE_MICRO, color: COLOR.muted, lineGap: 2 }
  );

  const totalPages = doc.pageCount;
  for (let index = 0; index < totalPages; index += 1) {
    doc.activatePage(index);
    drawFooter(doc, model, index, totalPages);
  }

  return doc.toBytes();
}
