import { isItemActive } from '@/features/inspection/create-inspection/lib/active-when';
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

import { INSPECTION_META_LABELS, type InspectionExportColumn } from './export-excel';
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
      if (!isItemActive(item, items, answers)) return [];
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

/** 검사 1건을 엑셀 1행으로 만든다. 항목 값은 한 칸에 한 줄로 넣는다 */
export function buildInspectionColumn(params: {
  detail: InspectionDetailResponse;
  view: ArchiveView;
  datasheetName: string;
  fileName: string;
}): InspectionExportColumn {
  const { detail, view, datasheetName, fileName } = params;
  const { basic, rows, ngHistory } = view;
  const ngByItem = new Map(ngHistory.map((entry) => [entry.itemId, entry]));
  const labelCount = new Map<string, number>();

  const metaByLabel = new Map<string, string | null>([
    ['파일명', fileName],
    ['데이터시트', datasheetName],
    ['검사 모드', inspectionModeTitle(detail.mode)],
    ['기번', basic.serialNo],
    ['유닛', basic.unit],
    ['라인', basic.line],
    ['검사일', basic.inspectDate],
    ['검사자', basic.inspector],
  ]);

  return {
    title: basic.serialNo?.trim() || fileName,
    meta: INSPECTION_META_LABELS.map((label) => metaByLabel.get(label) ?? null),
    items: rows.map((row) => {
      const base = row.label.trim() || '항목';
      const count = (labelCount.get(base) ?? 0) + 1;
      labelCount.set(base, count);
      const ng = ngByItem.get(row.itemId);
      const rechecks = (detail.rechecks ?? []).filter((recheck) => recheck.itemId === row.itemId);
      const parts = [oneLine(row.finalValue ?? row.measured)];
      if (ng?.actionTitle) parts.push(oneLine(ng.actionTitle));
      if (ng?.reason) parts.push(oneLine(ng.reason));
      if (ng?.occurredAt) parts.push(formatDateTime(ng.occurredAt));
      if (rechecks.length > 0) {
        const history = rechecks
          .map((recheck) => {
            const change = `${oneLine(recheck.previousSummary) || '-'}→${oneLine(recheck.afterSummary) || '-'}`;
            const reason = oneLine(recheck.reason);
            return reason ? `${change}(${reason})` : change;
          })
          .join(' / ');
        parts.push(`재검사 ${history}`);
      }
      return {
        key: count === 1 ? base : `${base} (${count})`,
        label: count === 1 ? base : `${base} (${count})`,
        value: parts.filter(Boolean).join(' / ') || null,
        judgment: row.judgment,
      };
    }),
  };
}

function oneLine(value: string | null | undefined) {
  return value?.replace(/\s*\n\s*/g, ' ').trim() ?? '';
}
