import type { DatasheetItem } from '@/features/settings';

import type { InspectionAnswer, InspectionAnswers } from './inspection-answers';

/** 기준 항목에서 현재 선택된 슬롯. 체크는 여러 개, 원/OK_NG는 하나 */
export function selectedSlotIndexes(
  item: DatasheetItem,
  answer: InspectionAnswer | undefined,
): number[] {
  if (!answer || answer.skipped) return [];
  if (item.inputType === 'CHECK') {
    return (item.slots ?? [])
      .filter((slot) => Boolean(answer.slotValues?.[slot.slotIndex]?.trim()))
      .map((slot) => slot.slotIndex);
  }
  if (answer.slotIndex == null) return [];
  return [answer.slotIndex];
}

/**
 * 검사 조건이 없으면 항상 대상.
 * 조건이 있으면 기준 항목에서 그 슬롯이 선택된 때만 대상.
 */
export function isItemActive(
  item: DatasheetItem,
  items: DatasheetItem[],
  answers: InspectionAnswers,
): boolean {
  if (item.activeWhenItemId == null || item.activeWhenSlotIndex == null) return true;
  const source = items.find((entry) => entry.id === item.activeWhenItemId);
  if (!source) return true;
  return selectedSlotIndexes(source, answers[source.id]).includes(item.activeWhenSlotIndex);
}

/** 조건이 꺼진 항목의 답변은 지운다. 바뀐 게 없으면 같은 객체를 돌려준다. */
export function dropInactiveAnswers(
  items: DatasheetItem[],
  answers: InspectionAnswers,
): InspectionAnswers {
  let changed = false;
  const next: InspectionAnswers = { ...answers };
  for (const item of items) {
    if (answers[item.id] == null) continue;
    if (isItemActive(item, items, answers)) continue;
    delete next[item.id];
    changed = true;
  }
  return changed ? next : answers;
}
