import {
  fetchInspectionDetail,
  type InspectionSummaryResponse,
} from '@/features/inspection/create-inspection';
import { fetchDatasheetDetail, normalizeDatasheetItems } from '@/features/settings';
import type { DatasheetDetail } from '@/features/settings/model/datasheet-types';

import { buildArchiveView, buildInspectionColumn } from './archive-view';
import { buildInspectionsWorkbook, downloadWorkbook } from './export-excel';

const CONCURRENCY = 4;

/** 항목 수만큼 요청이 늘어나지 않도록 몇 건씩만 동시에 처리한다 */
async function mapLimit<T, R>(list: T[], limit: number, fn: (item: T) => Promise<R>) {
  const results: R[] = new Array(list.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) {
      const index = next++;
      results[index] = await fn(list[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * 보관함의 검사들을 엑셀 1개로 내보낸다.
 * 검사 1건은 1행이고, 같은 항목은 같은 열에 놓인다.
 */
export async function exportInspectionsExcel(
  inspections: InspectionSummaryResponse[],
  fileName: string,
) {
  const datasheets = new Map<number, Promise<DatasheetDetail>>();
  const loadDatasheet = (id: number) => {
    let promise = datasheets.get(id);
    if (!promise) {
      promise = fetchDatasheetDetail(id);
      datasheets.set(id, promise);
    }
    return promise;
  };

  const chunks = await mapLimit(inspections, CONCURRENCY, async (summary) => {
    const [detail, datasheet] = await Promise.all([
      fetchInspectionDetail(summary.id),
      loadDatasheet(summary.datasheetId),
    ]);
    const items = normalizeDatasheetItems(datasheet.items ?? []);
    const view = buildArchiveView(detail, items);
    return buildInspectionColumn({
      detail,
      view,
      datasheetName: datasheet.name,
      fileName: summary.fileName ?? `inspection_${summary.id}`,
    });
  });

  await downloadWorkbook(buildInspectionsWorkbook(fileName, chunks));
}
