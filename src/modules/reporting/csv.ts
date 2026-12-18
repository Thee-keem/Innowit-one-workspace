/**
 * Innowit One Workspace — CSV export
 *
 * RFC 4180 compliant writer:
 *  - CRLF record separators
 *  - fields containing `"`, `,`, CR or LF are double-quoted with `""` escaping
 *  - leading/trailing whitespace is preserved by quoting
 *  - UTF-8 BOM prefix so Excel detects the encoding and renders Unicode correctly
 *
 * The document is emitted as a set of named blocks (metadata plus one block per
 * report table). Each block carries its own header row, which is validated to be
 * exactly as wide as every data row in that block, so consumers can parse the file
 * with any RFC 4180 reader and rely on rectangular blocks.
 */

import type { ExecutiveReportModel, ReportTable } from './reportModel';

export const CSV_BOM = '\uFEFF';
export const CSV_EOL = '\r\n';
export const CSV_MIME_TYPE = 'text/csv;charset=utf-8';

export interface CsvSection {
  title: string;
  headers: string[];
  rows: string[][];
}

/** Escape a single field according to RFC 4180. */
export function escapeCsvField(value: string): string {
  const raw = value ?? '';
  if (raw.length === 0) return '';
  const needsQuoting = /[",\r\n]/.test(raw) || raw !== raw.trim();
  if (!needsQuoting) return raw;
  return `"${raw.replace(/"/g, '""')}"`;
}

function assertRectangular(section: CsvSection): void {
  if (section.headers.length === 0) {
    throw new Error(`CSV section "${section.title}" has no header columns.`);
  }
  section.rows.forEach((row, index) => {
    if (row.length !== section.headers.length) {
      throw new Error(
        `CSV section "${section.title}" row ${index + 1} has ${row.length} cells but the header has ${section.headers.length}.`
      );
    }
  });
}

/** Serialise one block: title row, header row, then data rows. */
export function serializeCsvSection(section: CsvSection): string {
  assertRectangular(section);
  const lines: string[] = [];
  lines.push(escapeCsvField(section.title));
  lines.push(section.headers.map(escapeCsvField).join(','));
  section.rows.forEach((row) => {
    lines.push(row.map(escapeCsvField).join(','));
  });
  return lines.join(CSV_EOL);
}

/** Serialise all blocks with blank-line separators and a UTF-8 BOM prefix. */
export function serializeCsvDocument(sections: CsvSection[]): string {
  if (sections.length === 0) {
    throw new Error('Cannot serialise a CSV document with no sections.');
  }
  const body = sections.map(serializeCsvSection).join(`${CSV_EOL}${CSV_EOL}`);
  return `${CSV_BOM}${body}${CSV_EOL}`;
}

function tableSection(table: ReportTable): CsvSection {
  const rows = table.rows.map((row) => [...row.cells]);
  if (table.totalsRow) {
    rows.push([...table.totalsRow.cells]);
  }
  if (rows.length === 0) {
    rows.push([table.emptyMessage, ...table.columns.slice(1).map(() => '')]);
  }
  return {
    title: `${table.label} - ${table.title}`,
    headers: table.columns.map((column) => column.label),
    rows,
  };
}

/** Build the ordered block list for the executive report. */
export function buildExecutiveReportCsvSections(model: ExecutiveReportModel): CsvSection[] {
  const tables = model.blocks
    .filter((block): block is { kind: 'table'; table: ReportTable } => block.kind === 'table')
    .map((block) => block.table);

  const metadata: CsvSection = {
    title: 'Report Metadata',
    headers: ['Field', 'Value'],
    rows: [
      ['Report Title', model.title],
      ['Organization', model.organizationName],
      ['KRA PIN', model.organizationPin],
      ['Reporting Currency', model.currency],
      ['Active Period', model.periodLabel],
      ['Period From', model.periodFromIso],
      ['Period To', model.periodToIso],
      ['Period Window', model.periodWindowLabel],
      ['Generated At', model.generatedAtIso],
      ['Prepared For', model.preparedFor],
      ['Prepared Role', model.preparedRole],
      ['Report Format', 'CSV (RFC 4180, UTF-8 with BOM)'],
      ['Data Scope', model.dataScope.join('; ')],
    ],
  };

  const sections: CsvSection[] = [metadata, ...tables.map(tableSection)];

  if (model.note) {
    sections.push({ title: 'Notes', headers: ['Note'], rows: [[model.note]] });
  }

  return sections;
}

/** Full CSV string (BOM included). Encode with TextEncoder before download. */
export function renderExecutiveReportCsv(model: ExecutiveReportModel): string {
  return serializeCsvDocument(buildExecutiveReportCsvSections(model));
}
