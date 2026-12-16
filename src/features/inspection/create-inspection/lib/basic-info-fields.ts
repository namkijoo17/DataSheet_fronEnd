import type { DatasheetItem } from '@/features/settings';

import type { InspectionAnswer } from './inspection-answers';
import { isInspectionItem } from './inspection-sequence';

/** 시트와 무관하게 고정되는 기본정보 필드 키 */
export const BASIC_INFO_FIELD = {
  serialNo: 'serialNo',
  unit: 'unit',
  line: 'line',
  inspectDate: 'inspectDate',
  inspector: 'inspector',
  temperature: 'temperature',
  humidity: 'humidity',
} as const;

export type BasicInfoFieldKey =
  (typeof BASIC_INFO_FIELD)[keyof typeof BASIC_INFO_FIELD];

/** 부품 번호 슬롯 (고정 6칸) */
export const PART_NUMBER_SLOTS = [
  'TempNo',
  'LCDNo1',
  'PCBNo1',
  'PCBNo2',
  'PCBNo3',
  'PCBNo4',
] as const;

export type PartNumberSlot = (typeof PART_NUMBER_SLOTS)[number];

/** 유닛트 기본 선택지 (시트에 슬롯이 없을 때) */
export const DEFAULT_UNIT_OPTIONS = ['MU-100C', 'MU-100C-CI', 'CH-252'] as const;

export type BasicInfoFormValues = {
  serialNo: string;
  unit: string;
  line: string;
  inspectDate: string;
  inspector: string;
  /** 검사자를 기본(로그인 계정)과 다르게 변경한 경우의 사유 */
  inspectorChangeReason: string;
  temperature: string;
  humidity: string;
  parts: Record<PartNumberSlot, string>;
  /** 데이터시트 기본정보 항목 id → 입력값 */
  fields: Record<number, InspectionAnswer>;
};

/** 오늘 날짜(YYYY-MM-DD). 이벤트/요청 시점에만 호출할 것 — 프리렌더 경로에서 쓰지 않음 */
export function todayInspectDate() {
  return new Date().toISOString().slice(0, 10);
}

export function emptyBasicInfoValues(
  inspector = '',
  inspectDate = '',
): BasicInfoFormValues {
  return {
    serialNo: '',
    unit: '',
    line: '',
    inspectDate,
    inspector,
    inspectorChangeReason: '',
    temperature: '',
    humidity: '',
    parts: {
      TempNo: '',
      LCDNo1: '',
      PCBNo1: '',
      PCBNo2: '',
      PCBNo3: '',
      PCBNo4: '',
    },
    fields: {},
  };
}

/** 설정에서 기본정보로 둔 항목. 검사 순서에는 들어가지 않는다. */
export function listBasicItems(items: DatasheetItem[]) {
  return items
    .filter((item) => !isInspectionItem(item))
    .sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.itemNo - b.itemNo;
    });
}

export function isBasicFieldFilled(
  item: DatasheetItem,
  answer: InspectionAnswer | undefined,
) {
  if (!answer || answer.skipped) return false;
  if (item.inputType === 'CIRCLE' || item.inputType === 'OK_NG') {
    return answer.slotIndex != null;
  }
  if (item.inputType === 'CHECK') {
    return (item.slots ?? []).some((slot) =>
      Boolean(answer.slotValues?.[slot.slotIndex]?.trim()),
    );
  }
  if (item.array && (item.slots?.length ?? 0) > 0) {
    return (item.slots ?? []).every((slot) =>
      Boolean(answer.slotValues?.[slot.slotIndex]?.trim()),
    );
  }
  return Boolean(answer.value?.trim());
}

function findBasicItem(
  items: DatasheetItem[],
  predicates: Array<(item: DatasheetItem) => boolean>,
) {
  const basic = listBasicItems(items);
  for (const pred of predicates) {
    const found = basic.find(pred);
    if (found) return found;
  }
  return null;
}

function answerText(answer: InspectionAnswer | undefined) {
  return answer?.value?.trim() ?? '';
}

function dateFromAnswer(item: DatasheetItem | null, answer: InspectionAnswer | undefined) {
  if (!item || !answer) return '';
  const slots = item.slots ?? [];
  if (item.array && slots.length > 0 && answer.slotValues) {
    const read = (needle: string) =>
      slots
        .find((slot) => slot.label.includes(needle))
        ?.slotIndex;
    const yearIndex = read('년');
    const monthIndex = read('월');
    const dayIndex = read('일');
    if (yearIndex != null && monthIndex != null && dayIndex != null) {
      const year = answer.slotValues[yearIndex]?.trim();
      const month = answer.slotValues[monthIndex]?.trim();
      const day = answer.slotValues[dayIndex]?.trim();
      if (year && month && day) {
        return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      }
    }
  }
  return answerText(answer);
}

/** 기본정보 입력을 기번·검사일처럼 목록/파일명에 쓰는 칸으로 옮긴다. */
export function projectBasicInfo(
  items: DatasheetItem[],
  values: BasicInfoFormValues,
): BasicInfoFormValues {
  const serialItem = findBasicItem(items, [
    (item) => item.label === '기번',
    (item) => item.label.includes('기번') && !item.label.includes('페이지'),
    (item) => item.label.toLowerCase().includes('serial'),
  ]);
  const unitItem = findBasicItem(items, [
    (item) => item.label.includes('유닛') || item.label.includes('유니트'),
    (item) => item.label.toLowerCase().includes('unit'),
  ]);
  const lineItem = findBasicItem(items, [
    (item) => item.label.includes('라인'),
    (item) => item.label.toLowerCase().includes('line'),
  ]);
  const dateItem = findBasicItem(items, [(item) => item.label.includes('검사일')]);
  const inspectorItem = findBasicItem(items, [
    (item) => item.label.includes('검사자'),
    (item) => item.label.includes('담당'),
  ]);
  const tempItem = findBasicItem(items, [(item) => item.label.includes('온도')]);
  const humidityItem = findBasicItem(items, [(item) => item.label.includes('습도')]);

  const unitAnswer = unitItem ? values.fields[unitItem.id] : undefined;
  let unit = '';
  if (unitItem && unitAnswer) {
    if (unitAnswer.slotIndex != null) {
      unit =
        unitItem.slots?.find((slot) => slot.slotIndex === unitAnswer.slotIndex)?.label ??
        '';
    } else if (unitAnswer.slotValues) {
      unit =
        unitItem.slots?.find((slot) => unitAnswer.slotValues?.[slot.slotIndex]?.trim())
          ?.label ?? '';
    } else {
      unit = answerText(unitAnswer);
    }
  }

  const parts = { ...values.parts };
  for (const slot of PART_NUMBER_SLOTS) {
    const item = findBasicItem(items, [
      (entry) => entry.label === slot,
      (entry) => entry.label.includes(slot),
    ]);
    parts[slot] = item ? answerText(values.fields[item.id]) : '';
  }

  const inspector = inspectorItem
    ? answerText(values.fields[inspectorItem.id])
    : values.inspector;

  return {
    ...values,
    serialNo: serialItem ? answerText(values.fields[serialItem.id]) : values.serialNo,
    unit: unitItem ? unit : values.unit,
    line: lineItem ? answerText(values.fields[lineItem.id]) : values.line,
    inspectDate: dateItem
      ? dateFromAnswer(dateItem, values.fields[dateItem.id])
      : values.inspectDate,
    inspector,
    temperature: tempItem ? answerText(values.fields[tempItem.id]) : values.temperature,
    humidity: humidityItem
      ? answerText(values.fields[humidityItem.id])
      : values.humidity,
    parts,
  };
}

/** 검사일과 담당은 오늘 날짜, 로그인 사용자로 미리 채운다. */
export function seedBasicFields(
  items: DatasheetItem[],
  inspector: string,
  inspectDate: string,
): Record<number, InspectionAnswer> {
  const fields: Record<number, InspectionAnswer> = {};
  const [year = '', month = '', day = ''] = inspectDate.split('-');
  for (const item of listBasicItems(items)) {
    if (item.label.includes('검사일')) {
      const slots = item.slots ?? [];
      if (item.array && slots.length > 0) {
        const slotValues: Record<number, string> = {};
        for (const slot of slots) {
          if (slot.label.includes('년')) slotValues[slot.slotIndex] = year;
          else if (slot.label.includes('월')) slotValues[slot.slotIndex] = String(Number(month) || '');
          else if (slot.label.includes('일')) slotValues[slot.slotIndex] = String(Number(day) || '');
        }
        fields[item.id] = { value: inspectDate, slotValues };
      } else {
        fields[item.id] = { value: inspectDate };
      }
      continue;
    }
    if (item.label.includes('담당') || item.label.includes('검사자')) {
      fields[item.id] = { value: inspector };
    }
  }
  return fields;
}

export function isBasicInfoComplete(
  values: BasicInfoFormValues,
  defaultInspector = '',
) {
  if (!values.serialNo.trim()) return false;
  if (!values.unit.trim()) return false;
  if (!values.inspectDate.trim()) return false;
  if (!values.inspector.trim()) return false;
  // 기본 검사자(로그인 계정)와 다르면 변경 사유 필수
  if (
    defaultInspector.trim() &&
    values.inspector.trim() !== defaultInspector.trim() &&
    !values.inspectorChangeReason.trim()
  ) {
    return false;
  }
  return PART_NUMBER_SLOTS.every((slot) => values.parts[slot].trim());
}

export function countFilledParts(values: BasicInfoFormValues) {
  const filled = PART_NUMBER_SLOTS.filter((slot) =>
    values.parts[slot].trim(),
  ).length;
  return { filled, total: PART_NUMBER_SLOTS.length };
}
