import JSZip from 'jszip';

const MAX_EXTRACTED_CHARS = 48_000;

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      idx = idx * 26 + (code - 64);
    }
  }
  return Math.max(0, idx - 1);
}

function escapeCell(raw: string): string {
  return raw.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export async function extractDocxText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new Error(
      `Could not read ${file.name}. Legacy binary .doc or password-protected files are unsupported; please save as .docx or .pdf.`,
    );
  }

  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error(`${file.name} does not contain readable Word document XML (word/document.xml).`);
  }

  const xmlText = await docFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  if (xmlDoc.querySelector('parsererror')) {
    throw new Error(`Failed to parse Word XML structure inside ${file.name}.`);
  }

  const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0] || xmlDoc.documentElement;
  const blocks: string[] = [];

  const extractParagraphText = (pEl: Element): string => {
    const parts: string[] = [];
    const walker = xmlDoc.createTreeWalker(pEl, NodeFilter.SHOW_ELEMENT);
    let node: Node | null = walker.currentNode;
    while (node) {
      const el = node as Element;
      const local = el.localName;
      if (local === 't' || local === 'delText' || local === 'instrText') {
        if (el.textContent) parts.push(el.textContent);
      } else if (local === 'tab') {
        parts.push('\t');
      } else if (local === 'br' || local === 'cr') {
        parts.push('\n');
      }
      node = walker.nextNode();
    }
    return parts.join('').replace(/[ \t]+\n/g, '\n').trim();
  };

  const childNodes = Array.from(body.children);
  for (const child of childNodes) {
    if (child.localName === 'p') {
      const text = extractParagraphText(child);
      if (text) blocks.push(text);
    } else if (child.localName === 'tbl') {
      const rows = Array.from(child.getElementsByTagNameNS('*', 'tr')).filter(
        (tr) => tr.parentElement === child,
      );
      const tableLines: string[] = [];
      let maxCols = 0;
      const matrix = rows.slice(0, 120).map((row) => {
        const cells = Array.from(row.children).filter((c) => c.localName === 'tc');
        const values = cells.map((cell) => {
          const ps = Array.from(cell.getElementsByTagNameNS('*', 'p'));
          const joined = ps.map(extractParagraphText).filter(Boolean).join(' / ');
          return escapeCell(joined);
        });
        if (values.length > maxCols) maxCols = values.length;
        return values;
      });
      if (matrix.length > 0 && maxCols > 0) {
        const header = matrix[0].concat(Array(Math.max(0, maxCols - matrix[0].length)).fill(''));
        tableLines.push(`| ${header.join(' | ')} |`);
        tableLines.push(`| ${Array(maxCols).fill('---').join(' | ')} |`);
        for (let r = 1; r < matrix.length; r++) {
          const padded = matrix[r].concat(Array(Math.max(0, maxCols - matrix[r].length)).fill(''));
          tableLines.push(`| ${padded.join(' | ')} |`);
        }
        blocks.push(tableLines.join('\n'));
      }
    }
  }

  const combined = blocks.join('\n\n').trim();
  if (!combined) {
    throw new Error(`${file.name} appears empty or contains only embedded images without text.`);
  }
  return combined.slice(0, MAX_EXTRACTED_CHARS);
}

export async function extractXlsxText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new Error(
      `Could not open ${file.name} as an Excel workbook (.xlsx). Legacy binary .xls files should be saved as .xlsx or .csv.`,
    );
  }

  const parser = new DOMParser();

  // Shared string table
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = await ssFile.async('string');
    const ssDoc = parser.parseFromString(ssXml, 'application/xml');
    const siNodes = Array.from(ssDoc.getElementsByTagNameNS('*', 'si'));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagNameNS('*', 't'));
      sharedStrings.push(tNodes.map((n) => n.textContent || '').join(''));
    }
  }

  // Sheet names from workbook.xml
  const sheetNames: string[] = [];
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    const wbXml = await wbFile.async('string');
    const wbDoc = parser.parseFromString(wbXml, 'application/xml');
    const sheets = Array.from(wbDoc.getElementsByTagNameNS('*', 'sheet'));
    for (const sh of sheets) {
      const name = sh.getAttribute('name');
      if (name) sheetNames.push(name);
    }
  }

  const worksheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/\d+/)?.[0] || 0);
      const nb = Number(b.match(/\d+/)?.[0] || 0);
      return na - nb;
    })
    .slice(0, 6);

  if (worksheetPaths.length === 0) {
    throw new Error(`${file.name} does not contain readable worksheets (xl/worksheets/sheet*.xml).`);
  }

  const sections: string[] = [];
  for (let sIdx = 0; sIdx < worksheetPaths.length; sIdx++) {
    const sheetFile = zip.file(worksheetPaths[sIdx]);
    if (!sheetFile) continue;
    const sheetXml = await sheetFile.async('string');
    const sheetDoc = parser.parseFromString(sheetXml, 'application/xml');
    const rows = Array.from(sheetDoc.getElementsByTagNameNS('*', 'row')).slice(0, 220);
    if (rows.length === 0) continue;

    const parsedRows: string[][] = [];
    let maxCol = 0;

    for (const row of rows) {
      const cells = Array.from(row.children).filter((c) => c.localName === 'c');
      const rowValues: string[] = [];
      for (const cell of cells) {
        const ref = cell.getAttribute('r') || '';
        const colMatch = ref.match(/^[A-Z]+/i);
        const colIdx = colMatch ? columnLettersToIndex(colMatch[0].toUpperCase()) : rowValues.length;
        const typeAttr = cell.getAttribute('t');
        let value = '';
        if (typeAttr === 'inlineStr') {
          const tNodes = Array.from(cell.getElementsByTagNameNS('*', 't'));
          value = tNodes.map((n) => n.textContent || '').join('');
        } else {
          const vEl = cell.getElementsByTagNameNS('*', 'v')[0];
          const rawVal = vEl?.textContent || '';
          if (typeAttr === 's') {
            const idx = Number(rawVal);
            value = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : rawVal;
          } else if (typeAttr === 'b') {
            value = rawVal === '1' ? 'TRUE' : 'FALSE';
          } else {
            value = rawVal;
          }
        }
        rowValues[colIdx] = escapeCell(value);
        if (colIdx + 1 > maxCol) maxCol = colIdx + 1;
      }
      if (rowValues.some((v) => v && v.length > 0)) {
        parsedRows.push(rowValues);
      }
    }

    if (parsedRows.length === 0 || maxCol === 0) continue;
    const boundedCols = Math.min(maxCol, 24);
    const sheetTitle = sheetNames[sIdx] || `Sheet ${sIdx + 1}`;
    const lines: string[] = [`## Sheet: ${sheetTitle}`];
    const headerRow = Array.from({ length: boundedCols }, (_, i) => parsedRows[0][i] || `Col ${i + 1}`);
    lines.push(`| ${headerRow.join(' | ')} |`);
    lines.push(`| ${Array(boundedCols).fill('---').join(' | ')} |`);
    for (let r = 1; r < parsedRows.length; r++) {
      const rowArr = Array.from({ length: boundedCols }, (_, i) => parsedRows[r][i] || '');
      lines.push(`| ${rowArr.join(' | ')} |`);
    }
    sections.push(lines.join('\n'));
  }

  const combined = sections.join('\n\n').trim();
  if (!combined) {
    throw new Error(`${file.name} has no non-empty cells to analyze.`);
  }
  return combined.slice(0, MAX_EXTRACTED_CHARS);
}
