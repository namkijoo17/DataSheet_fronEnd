import { saveBlob } from './result-file';

export type Cell = string | number | null | undefined;

/** 엑셀 시트 1장 = 표 1개 (머리글 + 행) */
export type TableSheet = {
  name: string;
  headers: string[];
  /** 열 너비(글자 수). 없으면 12 */
  widths?: number[];
  rows: Cell[][];
  /** OK/NG/SKIP 글자색. rows와 같은 칸 배치이며, 값이 있는 칸만 칠한다 */
  judgments?: (string | null)[][];
};

/** 검사 1건 = 엑셀 1행 */
export type InspectionExportColumn = {
  /** 기번이 있으면 기번, 없으면 파일명. 행을 구분할 때 쓴다 */
  title: string;
  meta: Cell[];
  items: { key: string; label: string; value: Cell; judgment: string | null }[];
};

/** 검사 공통 정보. InspectionExportColumn.meta 순서와 같다 */
export const INSPECTION_META_LABELS = [
  '파일명',
  '데이터시트',
  '검사 모드',
  '기번',
  '유닛',
  '라인',
  '검사일',
  '검사자',
];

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

    sheet.rows.forEach((values, rowIndex) => {
      const row = worksheet.addRow(values.map(cellValue));
      row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };
      });
      const judgments = sheet.judgments?.[rowIndex] ?? [];
      judgments.forEach((judgment, columnIndex) => {
        const color = judgment ? JUDGMENT_COLORS[judgment] : undefined;
        if (!color) return;
        row.getCell(columnIndex + 1).font = { bold: true, color: { argb: color } };
      });
    });

    worksheet.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];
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

/** 검사 1건을 1행으로 눕힌 '검사 결과' 시트를 만든다. 같은 항목은 같은 열이다 */
export function buildInspectionsWorkbook(
  fileName: string,
  columns: InspectionExportColumn[],
): WorkbookSpec {
  const itemKeys: string[] = [];
  const itemLabels = new Map<string, string>();
  for (const column of columns) {
    for (const item of column.items) {
      if (itemLabels.has(item.key)) continue;
      itemLabels.set(item.key, item.label);
      itemKeys.push(item.key);
    }
  }

  const headers = [...INSPECTION_META_LABELS, ...itemKeys.map((key) => itemLabels.get(key) ?? key)];
  const rows: Cell[][] = [];
  const judgments: (string | null)[][] = [];

  for (const column of columns) {
    const values: Cell[] = INSPECTION_META_LABELS.map((_, index) => column.meta[index] ?? null);
    const rowJudgments: (string | null)[] = INSPECTION_META_LABELS.map(() => null);
    for (const key of itemKeys) {
      const item = column.items.find((entry) => entry.key === key);
      values.push(item?.value ?? null);
      rowJudgments.push(item?.judgment ?? null);
    }
    rows.push(values);
    judgments.push(rowJudgments);
  }

  return {
    fileName,
    sheets: [
      {
        name: '검사 결과',
        headers,
        widths: headers.map((_, index) => (index < INSPECTION_META_LABELS.length ? 16 : 18)),
        rows,
        judgments,
      },
    ],
  };
}

