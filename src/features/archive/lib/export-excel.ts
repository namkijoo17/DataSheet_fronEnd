import { saveBlob } from './result-file';

export type Cell = string | number | null | undefined;

/** 엑셀 시트 1장 = 표 1개 (머리글 + 행) */
export type TableSheet = {
  name: string;
  headers: string[];
  /** 열 너비(글자 수). 없으면 12 */
  widths?: number[];
  rows: Cell[][];
  /** OK/NG/SKIP 글자색을 입힐 열 번호(0부터) */
  judgmentColumn?: number;
};

export type WorkbookSpec = {
  fileName: string;
  sheets: TableSheet[];
};

const HEADER_FILL = 'FF3C3C3C';
const BORDER = { style: 'thin', color: { argb: 'FFD8DCE3' } } as const;
const JUDGMENT_COLORS: Record<string, string> = {
  OK: 'FF166534',
  NG: 'FFB91C1C',
  SKIP: 'FF5F6368',
};

/** 엑셀 시트 이름 규칙(31자, 특수문자 불가)에 맞춘다 */
function safeSheetName(name: string) {
  return name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet';
}

function cellValue(value: Cell) {
  return value == null || value === '' ? null : value;
}

/** 시트를 만들어 .xlsx 로 저장한다 (exceljs 는 내보낼 때만 불러온다) */
export async function downloadWorkbook(spec: WorkbookSpec) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();

  for (const sheet of spec.sheets) {
    const worksheet = workbook.addWorksheet(safeSheetName(sheet.name));

    worksheet.columns = sheet.headers.map((header, index) => ({
      header,
      width: sheet.widths?.[index] ?? 12,
    }));
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
      cell.border = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };
    });

    for (const values of sheet.rows) {
      const row = worksheet.addRow(values.map(cellValue));
      row.alignment = { vertical: 'top', wrapText: true };
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };
      });
      if (sheet.judgmentColumn != null) {
        const cell = row.getCell(sheet.judgmentColumn + 1);
        const color = JUDGMENT_COLORS[String(cell.value ?? '')];
        if (color) cell.font = { bold: true, color: { argb: color } };
      }
    }

    worksheet.views = [{ state: 'frozen', ySplit: 1 }];
    if (sheet.rows.length > 0) {
      worksheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1 + sheet.rows.length, column: sheet.headers.length },
      };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveBlob(blob, spec.fileName);
}

/** 결과 PDF 이름(.pdf)을 엑셀 이름(.xlsx)으로 바꾼다 */
export function xlsxFileNameFrom(name: string) {
  return `${name.replace(/\.pdf$/i, '')}.xlsx`;
}

/** 검사 항목 1개 = 1행. 검사 정보 + 항목 내용 + NG 처리 + 재검사 이력 */
export const ITEM_SHEET_HEADERS = [
  '파일명',
  '데이터시트',
  '검사 모드',
  '기번',
  '유닛',
  '라인',
  '검사일',
  '검사자',
  '번호',
  '항목',
  '규격',
  '측정값',
  '최종값',
  '판정',
  'NG 처리',
  'NG 발생 시각',
  'NG 사유',
  '재검사 사유',
  '재검사 이전 값',
  '재검사 이후 값',
];

const ITEM_SHEET_WIDTHS = [30, 24, 16, 14, 8, 8, 12, 12, 7, 28, 26, 16, 16, 9, 24, 17, 20, 24, 22, 22];

/** 판정 열 번호(0부터) */
const ITEM_SHEET_JUDGMENT_COLUMN = 13;

/** 항목 행들을 '검사 결과' 시트 1장짜리 엑셀로 만든다 */
export function buildItemsWorkbook(fileName: string, rows: Cell[][]): WorkbookSpec {
  return {
    fileName,
    sheets: [
      {
        name: '검사 결과',
        headers: ITEM_SHEET_HEADERS,
        widths: ITEM_SHEET_WIDTHS,
        judgmentColumn: ITEM_SHEET_JUDGMENT_COLUMN,
        rows,
      },
    ],
  };
}
