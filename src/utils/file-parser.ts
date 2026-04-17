/**
 * 通用文件解析工具
 * 支持 TXT（管道符分隔）、CSV（逗号分隔）、Excel 格式
 */
import * as xlsx from 'xlsx';

export interface ParsedData {
  headers: string[];
  rows: string[][];
}

/**
 * 根据文件内容自动识别格式并解析
 */
export function parseFileContent(content: string, filename: string): ParsedData {
  const ext = filename.toLowerCase().split('.').pop();

  // Excel 文件需要 Buffer 处理，这里先处理文本格式
  if (ext === 'csv') {
    return parseCSV(content);
  } else if (ext === 'xlsx' || ext === 'xls') {
    // Excel 格式在 parseExcelBuffer 中处理
    return { headers: [], rows: [] };
  } else {
    // 默认按管道符分隔的 TXT 处理
    return parsePipeDelimited(content);
  }
}

/**
 * 解析管道符分隔的文本
 */
export function parsePipeDelimited(content: string): ParsedData {
  const lines = content.trim().split('\n');
  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = splitLine(lines[0], '|');
  const rows: string[][] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line) {
      rows.push(splitLine(line, '|'));
    }
  }

  return { headers, rows };
}

/**
 * 解析 CSV（逗号分隔）
 */
export function parseCSV(content: string): ParsedData {
  const lines = content.trim().split('\n');
  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseCSVLine(lines[0]);
  const rows: string[][] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line) {
      rows.push(parseCSVLine(line));
    }
  }

  return { headers, rows };
}

/**
 * 解析 Excel 文件（Buffer）
 */
export function parseExcelBuffer(buffer: Buffer): ParsedData {
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = xlsx.utils.sheet_to_json<string[]>(sheet, { header: 1 });

  if (data.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = data[0].map(h => String(h || '').trim());
  const rows = data.slice(1).map(row => row.map(cell => String(cell || '').trim()));

  return { headers, rows };
}

/**
 * 检查是否是 Excel 文件
 */
export function isExcelFile(filename: string): boolean {
  const ext = filename.toLowerCase().split('.').pop();
  return ext === 'xlsx' || ext === 'xls';
}

/**
 * 分割行（处理引号内的分隔符）
 */
function splitLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());

  return result;
}

/**
 * 解析 CSV 行（处理引号）
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        // 转义的引号
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());

  return result;
}
