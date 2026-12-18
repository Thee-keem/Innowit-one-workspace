/**
 * Innowit One Workspace — RFC 4180 CSV reader
 *
 * Used to round-trip exported CSV files in verification (and available for future
 * import features). Handles double-quoted fields, embedded commas, embedded
 * CRLF/LF newlines, doubled quotes and a leading UTF-8 BOM.
 */

export interface ParsedCsvSection {
  title: string;
  headers: string[];
  rows: string[][];
}

const BOM_CODE = 0xfeff;

/** Parse an RFC 4180 document into a matrix of string cells. */
export function parseCsv(text: string): string[][] {
  const input = text.charCodeAt(0) === BOM_CODE ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        inQuotes = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      index += 1;
      continue;
    }

    if (char === ',') {
      row.push(field);
      field = '';
      index += 1;
      continue;
    }

    if (char === '\r' || char === '\n') {
      if (char === '\r' && input[index + 1] === '\n') index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      index += 1;
      continue;
    }

    field += char;
    index += 1;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

/** True for a blank separator row emitted between CSV blocks. */
function isBlankRow(row: string[]): boolean {
  return row.length === 1 && row[0] === '';
}

/**
 * Split a parsed matrix into titled blocks.
 * Each block is: title row (single cell), header row, then data rows.
 */
export function parseCsvSections(text: string): ParsedCsvSection[] {
  const rows = parseCsv(text);
  const blocks: string[][][] = [];
  let current: string[][] = [];

  rows.forEach((row) => {
    if (isBlankRow(row)) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      return;
    }
    current.push(row);
  });
  if (current.length > 0) blocks.push(current);

  return blocks.map((block) => {
    if (block.length < 2) {
      throw new Error('CSV block is missing a header row.');
    }
    const [titleRow, headerRow, ...dataRows] = block;
    return {
      title: titleRow.join(','),
      headers: headerRow,
      rows: dataRows,
    };
  });
}
