export type DatasheetInputType =
  | 'NUMBER'
  | 'OK_NG'
  | 'TEXT'
  | 'MIXED'
  | 'CHECK'
  | 'CIRCLE';

export type DatasheetSummary = {
  id: number;
  name: string;
  revision: number;
  fileName: string;
  pageWidth: number | null;
  pageHeight: number | null;
  active: boolean;
};

export type DatasheetItemSlot = {
  id: number;
  label: string;
  slotIndex: number;
  pdfPage: number;
  posX: number;
  posY: number;
  posWidth: number | null;
  posHeight: number | null;
};

export type DatasheetItemRangeRule = {
  id?: number;
  dependsOnItemId: number;
  matchSlotIndex: number;
  minValue: number | null;
  maxValue: number | null;
};

export type DatasheetItem = {
  id: number;
  itemNo: number;
  groupName: string | null;
  label: string;
  inspectionItem: boolean;
  inputType: DatasheetInputType;
  unit: string | null;
  decimalPlaces: number | null;
  minValue: number | null;
  maxValue: number | null;
  allowNegative: boolean;
  required: boolean;
  skippable: boolean;
  /** OK 판정 시 다음 항목으로 자동 이동. 없으면 기존처럼 넘어간다. */
  advanceOnOk?: boolean;
  /** 기준 항목에서 이 슬롯이 선택됐을 때만 검사 대상 */
  activeWhenItemId?: number | null;
  activeWhenSlotIndex?: number | null;
  /** NG 팝업에서 고를 사유 */
  ngReasons?: string[];
  formula: string | null;
  /** 규격/방법 안내 */
  specDescription: string | null;
  pdfPage: number;
  posX: number;
  posY: number;
  posWidth: number | null;
  posHeight: number | null;
  /** 같은 값을 한 번 더 적을 위치. 없으면 null */
  pdfPage2?: number | null;
  posX2?: number | null;
  posY2?: number | null;
  posWidth2?: number | null;
  posHeight2?: number | null;
  sortOrder: number;
  array?: boolean;
  arraySize?: number | null;
  slots?: DatasheetItemSlot[];
  rangeRules?: DatasheetItemRangeRule[];
};

export type DatasheetDetail = {
  id: number;
  name: string;
  revision: number;
  fileName: string;
  pageWidth: number | null;
  pageHeight: number | null;
  active: boolean;
  items: DatasheetItem[];
};

/** PDF 하이라이트용 상대 좌표 (페이지 기준 0~100 %) */
export type DatasheetPdfRegion = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** 항목 또는 슬롯 단위 선택 */
export type DatasheetFieldSelection =
  | { kind: 'item'; itemId: number }
  | { kind: 'slot'; itemId: number; slotId: number };

/** PDF 절대 좌표 (좌하단 원점) */
export type DatasheetPdfPosition = {
  pdfPage: number;
  posX: number;
  posY: number;
  posWidth: number;
  posHeight: number;
};

export type DatasheetItemSlotUpsert = {
  id?: number | null;
  slotIndex: number;
  label: string;
  pdfPage: number;
  posX: number;
  posY: number;
  posWidth: number | null;
  posHeight: number | null;
};

export type DatasheetItemRangeRuleUpsert = {
  dependsOnItemId: number;
  matchSlotIndex: number;
  minValue?: number | null;
  maxValue?: number | null;
};

export type DatasheetItemUpsert = {
  groupName?: string | null;
  label: string;
  inspectionItem: boolean;
  array: boolean;
  arraySize?: number | null;
  inputType: DatasheetInputType;
  unit?: string | null;
  decimalPlaces?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  allowNegative: boolean;
  required: boolean;
  skippable: boolean;
  /** OK 판정 시 다음 항목으로 자동 이동 */
  advanceOnOk: boolean;
  /** 기준 항목에서 이 슬롯이 선택됐을 때만 검사. 없으면 항상 */
  activeWhenItemId?: number | null;
  activeWhenSlotIndex?: number | null;
  /** NG 팝업에서 고를 사유. 비어 있으면 사유를 묻지 않는다. */
  ngReasons: string[];
  formula?: string | null;
  specDescription?: string | null;
  sortOrder?: number | null;
  pdfPage: number;
  posX: number;
  posY: number;
  posWidth: number | null;
  posHeight: number | null;
  /** 같은 값을 한 번 더 적을 위치. 없으면 null */
  pdfPage2?: number | null;
  posX2?: number | null;
  posY2?: number | null;
  posWidth2?: number | null;
  posHeight2?: number | null;
  slots?: DatasheetItemSlotUpsert[];
  rangeRules?: DatasheetItemRangeRuleUpsert[];
};
