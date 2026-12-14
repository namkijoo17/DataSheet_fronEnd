import {
  buildInspectionResultRows,
  buildNgEventInfo,
  fromAnswersResponse,
  fromBasicPayload,
  INSPECTION_MODES,
  isInspectionItem,
  NG_ACTION_OPTIONS,
  resolveUnitSlotIndex,
  summarizeResults,
  type InspectionDetailResponse,
} from '@/features/inspection/create-inspection';
import type { DatasheetItem } from '@/features/settings';

import type { Cell } from './export-excel';
import { formatDateTime } from './result-file';

export type NgHistoryEntry = {
  itemId: number;
  actionTitle: string;
  reason: string | null;
  occurredAt: string | null;
  info: ReturnType<typeof buildNgEventInfo>;
};

/** 저장된 검사 응답 + 데이터시트 항목으로 상세 화면용 데이터를 만든다 */
export function buildArchiveView(detail: InspectionDetailResponse, items: DatasheetItem[]) {
  const basic = fromBasicPayload(detail.basic);
  const answers = fromAnswersResponse(detail.answers);
  const unitSlotIndex = resolveUnitSlotIndex(items, basic.unit);
  const rows = buildInspectionResultRows({
    items,
    answers,
    unitSlotIndex,
    mode: detail.mode,
  });
  const summary = summarizeResults(rows);

  const inspectionItems = items.filter(isInspectionItem);
  const ngHistory: NgHistoryEntry[] = inspectionItems
    .flatMap((item) => {
      const answer = answers[item.id];
      if (!answer?.ngAction) return [];
      return [
        {
          itemId: item.id,
          actionTitle:
            NG_ACTION_OPTIONS.find((option) => option.id === answer.ngAction)?.title ??
            answer.ngAction,
          reason: answer.ngReason ?? null,
          occurredAt: answer.ngOccurredAt ?? null,
          info: buildNgEventInfo(item, answer, unitSlotIndex),
        },
      ];
    })
    .sort((a, b) => (a.occurredAt ?? '').localeCompare(b.occurredAt ?? ''));

  const recordedIds = new Set(ngHistory.map((entry) => entry.itemId));
  const unrecordedNgCount = rows.filter(
    (row) => row.judgment === 'NG' && !recordedIds.has(row.itemId),
  ).length;

  return { basic, rows, summary, ngHistory, unrecordedNgCount };
}

export type ArchiveView = ReturnType<typeof buildArchiveView>;

export function inspectionModeTitle(mode: InspectionDetailResponse['mode']) {
  return INSPECTION_MODES.find((entry) => entry.id === mode)?.title ?? mode;
}

/** 검사 1건의 항목들을 엑셀 행으로 바꾼다 (항목 1개 = 1행, 요약 없이 항목 내용만) */
export function buildItemRows(params: {
  detail: InspectionDetailResponse;
  view: ArchiveView;
  datasheetName: string;
  fileName: string;
}): Cell[][] {
  const { detail, view, datasheetName, fileName } = params;
  const { basic, rows, ngHistory } = view;
  const ngByItem = new Map(ngHistory.map((entry) => [entry.itemId, entry]));

  return rows.map((row, index) => {
    const ng = ngByItem.get(row.itemId);
    const rechecks = (detail.rechecks ?? []).filter((recheck) => recheck.itemId === row.itemId);
    // 같은 항목을 여러 번 재검사했으면 한 칸에 줄바꿈으로 이어 붙인다
    const joined = (pick: (recheck: (typeof rechecks)[number]) => string | null) =>
      rechecks.map((recheck) => pick(recheck) ?? '-').join('\n');

    return [
      fileName,
      datasheetName,
      inspectionModeTitle(detail.mode),
      basic.serialNo,
      basic.unit,
      basic.line,
      basic.inspectDate,
      basic.inspector,
      index + 1,
      row.label,
      row.standard,
      row.measured,
      row.finalValue,
      row.judgment,
      ng?.actionTitle ?? null,
      ng?.occurredAt ? formatDateTime(ng.occurredAt) : null,
      ng?.reason ?? null,
      rechecks.length > 0 ? joined((recheck) => recheck.reason) : null,
      rechecks.length > 0 ? joined((recheck) => recheck.previousSummary) : null,
      rechecks.length > 0 ? joined((recheck) => recheck.afterSummary) : null,
    ];
  });
}
