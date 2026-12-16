import { toPdfRegion } from '@/features/settings';
import type {
  DatasheetDetail,
  DatasheetItem,
  DatasheetItemSlot,
  DatasheetPdfRegion,
} from '@/features/settings/model/datasheet-types';

import type { BasicInfoFormValues } from './basic-info-fields';
import { PART_NUMBER_SLOTS } from './basic-info-fields';
import type { InspectionAnswer, InspectionAnswers } from './inspection-answers';
import {
  formatRangeHint,
  judgeNumberDetail,
  resolveDisplayJudgment,
} from './inspection-answers';
import { isItemActive } from './active-when';
import { isNgSlotLabel, isOkSlotLabel } from './judgment-slot';
import { isInspectionItem } from './inspection-sequence';
import type { InspectionModeId } from '../model/inspection-modes';

export type OverlayKind = 'circle' | 'check' | 'text';

export type InspectionOverlay = {
  id: string;
  page: number;
  region: DatasheetPdfRegion;
  kind: OverlayKind;
  text?: string;
};

export type InspectionResultRow = {
  itemId: number;
  label: string;
  standard: string | null;
  specDescription: string | null;
  measured: string | null;
  finalValue: string | null;
  judgment: 'OK' | 'NG' | 'SKIP' | null;
  highlightNg: boolean;
};

function formatStandard(
  item: DatasheetItem,
  unitSlotIndex: number | null,
) {
  const range = formatRangeHint(item, unitSlotIndex);
  const spec = item.specDescription?.trim() || null;
  if (range && spec) return `${range} · ${spec}`;
  return range ?? spec;
}

function regionOf(
  position: Pick<
    DatasheetItem | DatasheetItemSlot,
    'pdfPage' | 'posX' | 'posY' | 'posWidth' | 'posHeight'
  >,
  detail: Pick<DatasheetDetail, 'pageWidth' | 'pageHeight'>,
) {
  return toPdfRegion(position, detail.pageWidth, detail.pageHeight);
}

/** 항목 위치와, 있으면 같은 값을 한 번 더 적을 위치 */
function itemPositions(item: DatasheetItem) {
  const positions: Array<
    Pick<DatasheetItem, 'pdfPage' | 'posX' | 'posY' | 'posWidth' | 'posHeight'>
  > = [item];
  if (item.pdfPage2 != null && item.posX2 != null && item.posY2 != null) {
    positions.push({
      pdfPage: item.pdfPage2,
      posX: item.posX2,
      posY: item.posY2,
      posWidth: item.posWidth2 ?? null,
      posHeight: item.posHeight2 ?? null,
    });
  }
  return positions;
}

function pushOnItem(
  marks: InspectionOverlay[],
  id: string,
  item: DatasheetItem,
  detail: Pick<DatasheetDetail, 'pageWidth' | 'pageHeight'>,
  kind: OverlayKind,
  text?: string,
) {
  itemPositions(item).forEach((position, index) => {
    pushMark(
      marks,
      index === 0 ? id : `${id}-pos2`,
      regionOf(position, detail),
      kind,
      text,
    );
  });
}

function findSlot(
  item: DatasheetItem,
  slotIndex: number | null | undefined,
): DatasheetItemSlot | null {
  if (slotIndex == null) return null;
  return (item.slots ?? []).find((s) => s.slotIndex === slotIndex) ?? null;
}

function findJudgmentSlot(
  item: DatasheetItem,
  judgment: 'OK' | 'NG',
): DatasheetItemSlot | null {
  const slots = item.slots ?? [];
  const matched = slots.find((slot) =>
    judgment === 'NG' ? isNgSlotLabel(slot.label) : isOkSlotLabel(slot.label),
  );
  if (matched) return matched;
  if (slots.length === 0) return null;
  if (judgment === 'OK') return slots[0];
  return slots[1] ?? slots[0];
}

function pushMark(
  marks: InspectionOverlay[],
  id: string,
  region: DatasheetPdfRegion | null,
  kind: OverlayKind,
  text?: string,
) {
  if (!region) return;
  marks.push({
    id,
    page: region.page,
    region,
    kind,
    text,
  });
}

function overlayForInspectionItem(
  item: DatasheetItem,
  answer: InspectionAnswer | undefined,
  detail: Pick<DatasheetDetail, 'pageWidth' | 'pageHeight'>,
  unitSlotIndex: number | null,
): InspectionOverlay[] {
  if (!answer) return [];
  const marks: InspectionOverlay[] = [];

  // SKIP 으로 표시한 항목은 칸에 'SKIP' 을 적는다.
  // 배열(OK/NG 칸)이면 NG 칸이 아닌 쪽(가능하면 OK)에 적어서 NG 로 오인되지 않게 한다.
  if (answer.skipped) {
    const slots = item.slots ?? [];
    const skipSlot = item.array
      ? slots.find((slot) => isOkSlotLabel(slot.label)) ??
        slots.find((slot) => !isNgSlotLabel(slot.label)) ??
        null
      : null;
    if (skipSlot) {
      pushMark(
        marks,
        `item-${item.id}-skip`,
        regionOf(skipSlot, detail),
        'text',
        'SKIP',
      );
    } else {
      pushOnItem(marks, `item-${item.id}-skip`, item, detail, 'text', 'SKIP');
    }
    return marks;
  }

  if (
    item.inputType === 'OK_NG' ||
    item.inputType === 'CHECK' ||
    item.inputType === 'CIRCLE'
  ) {
    const judgment =
      answer.judgment === 'OK' || answer.judgment === 'NG'
        ? answer.judgment
        : null;

    // CHECK 다중 선택(슬롯별 체크)
    if (item.inputType === 'CHECK' && answer.slotValues) {
      for (const slot of item.slots ?? []) {
        if (!answer.slotValues[slot.slotIndex]?.trim()) continue;
        pushMark(
          marks,
          `item-${item.id}-slot-${slot.slotIndex}`,
          regionOf(slot, detail),
          'check',
        );
      }
      if (marks.length > 0) return marks;
    }

    const slot =
      findSlot(item, answer.slotIndex) ??
      (judgment ? findJudgmentSlot(item, judgment) : null);

    if (slot) {
      const kind: OverlayKind =
        item.inputType === 'CHECK' ? 'check' : 'circle';
      pushMark(
        marks,
        `item-${item.id}-slot-${slot.slotIndex}`,
        regionOf(slot, detail),
        kind,
      );
      return marks;
    }

    if (judgment) {
      pushOnItem(
        marks,
        `item-${item.id}-judgment`,
        item,
        detail,
        item.inputType === 'CHECK' ? 'check' : 'circle',
      );
    }
    return marks;
  }

  if (item.inputType === 'NUMBER') {
    const raw = answer.value?.trim() ?? '';
    if (!raw) return marks;
    const judged = judgeNumberDetail(item, raw, unitSlotIndex);
    const display =
      judged.value != null
        ? String(judged.value)
        : raw;
    const withUnit = item.unit ? `${display}` : display;
    pushOnItem(marks, `item-${item.id}-value`, item, detail, 'text', withUnit);
    return marks;
  }

  if (item.array && (item.slots?.length ?? 0) > 0) {
    for (const slot of item.slots ?? []) {
      const value = answer.slotValues?.[slot.slotIndex]?.trim();
      if (!value) continue;
      pushMark(
        marks,
        `item-${item.id}-slot-${slot.slotIndex}`,
        regionOf(slot, detail),
        'text',
        value,
      );
    }
    return marks;
  }

  const value = answer.value?.trim();
  if (value) {
    pushOnItem(marks, `item-${item.id}-value`, item, detail, 'text', value);
  }
  return marks;
}

function matchBasicItem(
  items: DatasheetItem[],
  predicates: Array<(item: DatasheetItem) => boolean>,
) {
  for (const pred of predicates) {
    const found = items.find((item) => !isInspectionItem(item) && pred(item));
    if (found) return found;
  }
  return null;
}

function hasStoredValue(answer: InspectionAnswer | undefined) {
  if (!answer || answer.skipped) return false;
  if (answer.value?.trim()) return true;
  if (answer.slotIndex != null) return true;
  return Object.values(answer.slotValues ?? {}).some((value) => value?.trim());
}

/** 년/월/일처럼 슬롯마다 값이 있으면 각 칸에 적는다. 선택형은 기존 표시를 쓴다. */
function overlayForStoredAnswer(
  item: DatasheetItem,
  answer: InspectionAnswer,
  detail: Pick<DatasheetDetail, 'pageWidth' | 'pageHeight'>,
  unitSlotIndex: number | null,
): InspectionOverlay[] {
  const slots = item.slots ?? [];
  const slottedText =
    item.array &&
    slots.length > 0 &&
    answer.slotValues &&
    item.inputType !== 'CHECK' &&
    item.inputType !== 'CIRCLE' &&
    item.inputType !== 'OK_NG';
  if (slottedText) {
    const marks: InspectionOverlay[] = [];
    for (const slot of slots) {
      const value = answer.slotValues?.[slot.slotIndex]?.trim();
      if (!value) continue;
      pushMark(
        marks,
        `item-${item.id}-slot-${slot.slotIndex}`,
        regionOf(slot, detail),
        'text',
        value,
      );
    }
    if (marks.length > 0) return marks;
  }
  return overlayForInspectionItem(item, answer, detail, unitSlotIndex);
}

function overlaysForBasicInfo(
  items: DatasheetItem[],
  basic: BasicInfoFormValues,
  detail: Pick<DatasheetDetail, 'pageWidth' | 'pageHeight'>,
  answers: InspectionAnswers,
): InspectionOverlay[] {
  const marks: InspectionOverlay[] = [];

  const placeText = (item: DatasheetItem | null, id: string, text: string) => {
    if (!item || !text.trim()) return;
    if (hasStoredValue(answers[item.id])) return;
    if (item.array && (item.slots?.length ?? 0) > 0) {
      // 검사일 년/월/일 등
      const parts = text.includes('-')
        ? text.split('-')
        : text.includes('/')
          ? text.split('/')
          : [text];
      (item.slots ?? []).forEach((slot, index) => {
        const part = parts[index]?.trim();
        if (!part) return;
        pushMark(
          marks,
          `${id}-slot-${slot.slotIndex}`,
          regionOf(slot, detail),
          'text',
          part,
        );
      });
      return;
    }
    itemPositions(item).forEach((position, index) => {
      pushMark(
        marks,
        index === 0 ? id : `${id}-pos2`,
        regionOf(position, detail),
        'text',
        text.trim(),
      );
    });
  };

  const placeCheckOnMatchingSlot = (
    item: DatasheetItem | null,
    id: string,
    label: string,
  ) => {
    if (!item || !label.trim()) return;
    if (hasStoredValue(answers[item.id])) return;
    const slot = (item.slots ?? []).find(
      (s) => s.label === label || s.label.includes(label),
    );
    if (slot) {
      pushMark(
        marks,
        `${id}-slot-${slot.slotIndex}`,
        regionOf(slot, detail),
        item.inputType === 'CIRCLE' ? 'circle' : 'check',
      );
      return;
    }
    placeText(item, id, label);
  };

  placeText(
    matchBasicItem(items, [
      (i) => i.label.includes('기번'),
      (i) => i.label.toLowerCase().includes('serial'),
    ]),
    'basic-serial',
    basic.serialNo,
  );

  placeCheckOnMatchingSlot(
    matchBasicItem(items, [
      (i) => i.label.includes('유닛'),
      (i) => i.label.includes('유니트'),
      (i) => i.label.toLowerCase().includes('unit'),
    ]),
    'basic-unit',
    basic.unit,
  );

  placeText(
    matchBasicItem(items, [
      (i) => i.label.includes('라인'),
      (i) => i.label.toLowerCase().includes('line'),
    ]),
    'basic-line',
    basic.line,
  );

  placeText(
    matchBasicItem(items, [(i) => i.label.includes('검사일')]),
    'basic-date',
    basic.inspectDate,
  );

  placeText(
    matchBasicItem(items, [
      (i) => i.label.includes('검사자'),
      (i) => i.label.includes('담당'),
    ]),
    'basic-inspector',
    basic.inspector,
  );

  placeText(
    matchBasicItem(items, [(i) => i.label.includes('온도')]),
    'basic-temp',
    basic.temperature,
  );

  placeText(
    matchBasicItem(items, [(i) => i.label.includes('습도')]),
    'basic-humidity',
    basic.humidity,
  );

  for (const slotKey of PART_NUMBER_SLOTS) {
    const value = basic.parts[slotKey];
    if (!value.trim()) continue;
    const item = matchBasicItem(items, [
      (i) => i.label === slotKey,
      (i) => i.label.includes(slotKey),
    ]);
    placeText(item, `basic-part-${slotKey}`, value);
  }

  // WORKER1 등 검사자 보조 필드
  const worker = matchBasicItem(items, [
    (i) => i.label.toUpperCase().includes('WORKER'),
  ]);
  if (worker && basic.inspector.trim()) {
    placeText(worker, 'basic-worker', basic.inspector);
  }

  return marks;
}

export function resolveUnitSlotIndex(
  items: DatasheetItem[],
  unitLabel: string,
): number | null {
  const unitItem = items.find(
    (item) =>
      !isInspectionItem(item) &&
      item.array &&
      (item.inputType === 'CHECK' || item.inputType === 'CIRCLE') &&
      (item.label.includes('유닛') ||
        item.label.includes('유니트') ||
        item.label.toLowerCase().includes('unit')),
  );
  if (!unitItem || !unitLabel) return null;
  return (
    (unitItem.slots ?? []).find((s) => s.label === unitLabel)?.slotIndex ?? null
  );
}

export function buildInspectionOverlays(params: {
  items: DatasheetItem[];
  answers: InspectionAnswers;
  basic: BasicInfoFormValues;
  detail: Pick<DatasheetDetail, 'pageWidth' | 'pageHeight'>;
  /** 디버깅 모드에서는 고르지 않은 항목(skipped)을 'SKIP' 으로 적지 않고 비워 둔다 */
  mode?: InspectionModeId;
}): InspectionOverlay[] {
  const { items, answers, basic, detail, mode } = params;
  const unitSlotIndex = resolveUnitSlotIndex(items, basic.unit);
  const marks: InspectionOverlay[] = [
    ...overlaysForBasicInfo(items, basic, detail, answers),
  ];

  for (const item of items) {
    if (!isInspectionItem(item)) {
      const answer = answers[item.id];
      if (answer && hasStoredValue(answer)) {
        marks.push(...overlayForStoredAnswer(item, answer, detail, unitSlotIndex));
      }
      continue;
    }
    if (!isItemActive(item, items, answers)) continue;
    if (mode === 'DEBUG' && answers[item.id]?.skipped) continue;
    marks.push(
      ...overlayForInspectionItem(
        item,
        answers[item.id],
        detail,
        unitSlotIndex,
      ),
    );
  }

  return marks;
}

export function buildInspectionResultRows(params: {
  items: DatasheetItem[];
  answers: InspectionAnswers;
  unitSlotIndex: number | null;
  mode: InspectionModeId;
}): InspectionResultRow[] {
  const { items, answers, unitSlotIndex } = params;
  return items
    .filter(isInspectionItem)
    .sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.itemNo - b.itemNo;
    })
    // 디버깅 모드: 고르지 않은 항목은 SKIP 이 아니라 검사 대상에서 제외한다 (결과에 나타나지 않음)
    .filter((item) => isItemActive(item, items, answers))
    .filter((item) => !(params.mode === 'DEBUG' && answers[item.id]?.skipped))
    .map((item) => {
      const answer = answers[item.id];
      if (answer?.skipped) {
        return {
          itemId: item.id,
          label: item.label,
          standard: formatStandard(item, unitSlotIndex),
          specDescription: item.specDescription?.trim() || null,
          measured: 'SKIP',
          finalValue: 'SKIP',
          judgment: 'SKIP' as const,
          highlightNg: false,
        };
      }

      if (item.inputType === 'NUMBER') {
        const judged = judgeNumberDetail(
          item,
          answer?.value ?? '',
          unitSlotIndex,
        );
        const judgment = resolveDisplayJudgment(item, answer, unitSlotIndex);
        return {
          itemId: item.id,
          label: item.label,
          standard: formatStandard(item, unitSlotIndex),
          specDescription: item.specDescription?.trim() || null,
          measured: answer?.value?.trim() || null,
          finalValue:
            judged.value != null ? String(judged.value) : answer?.value ?? null,
          judgment,
          highlightNg: judgment === 'NG',
        };
      }

      const judgment = resolveDisplayJudgment(item, answer, unitSlotIndex);

      let measured: string | null = null;
      if (answer?.slotValues && Object.values(answer.slotValues).some(Boolean)) {
        measured = (item.slots ?? [])
          .filter((slot) => answer.slotValues?.[slot.slotIndex]?.trim())
          .map((slot) => slot.label || answer.slotValues?.[slot.slotIndex] || '')
          .filter(Boolean)
          .join(', ');
        if (!measured) {
          measured = Object.values(answer.slotValues)
            .filter(Boolean)
            .join(', ');
        }
      } else if (answer?.slotIndex != null) {
        measured =
          (item.slots ?? []).find((s) => s.slotIndex === answer.slotIndex)
            ?.label ?? null;
      } else if (answer?.value?.trim()) {
        measured = answer.value.trim();
      } else {
        measured = judgment;
      }

      return {
        itemId: item.id,
        label: item.label,
        standard: formatStandard(item, unitSlotIndex),
        specDescription: item.specDescription?.trim() || null,
        measured,
        finalValue: measured,
        judgment,
        highlightNg: judgment === 'NG',
      };
    });
}

export function summarizeResults(rows: InspectionResultRow[]) {
  let ok = 0;
  let ng = 0;
  let skip = 0;
  for (const row of rows) {
    if (row.judgment === 'OK') ok += 1;
    else if (row.judgment === 'NG') ng += 1;
    else if (row.judgment === 'SKIP') skip += 1;
  }
  return { ok, ng, skip, total: rows.length, done: ok + ng + skip };
}
