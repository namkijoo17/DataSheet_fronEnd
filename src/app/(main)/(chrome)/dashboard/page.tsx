'use client';

import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';

import {
  InProgressList,
  StartInspectionCta,
  SummaryStats,
  useDashboardStats,
  type InProgressInspection,
} from '@/features/dashboard';
import {
  discardInspection,
  INSPECTION_MODES,
  inProgressInspectionsQueryKey,
  useInProgressInspections,
} from '@/features/inspection/create-inspection';

dayjs.locale('ko');

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const inProgress = useInProgressInspections();
  const stats = useDashboardStats(inProgress.data);

  const inProgressItems = useMemo<InProgressInspection[]>(
    () =>
      (inProgress.data ?? []).map((inspection) => ({
        id: inspection.serialNo || `검사 #${inspection.id}`,
        inspectionId: inspection.id,
        model: inspection.datasheetName,
        mode:
          INSPECTION_MODES.find((mode) => mode.id === inspection.mode)?.title ?? inspection.mode,
        onHold: inspection.status === 'ON_HOLD',
        statusLabel: `${inspection.status === 'ON_HOLD' ? '보류' : '저장'} ${dayjs(inspection.updatedAt).format('M/D HH:mm')}`,
        completedCount: inspection.answeredCount,
        totalCount: inspection.totalCount,
        href: `/inspections/${inspection.id}`,
      })),
    [inProgress.data],
  );

  const handleDelete = async (inspectionId: number) => {
    await discardInspection(inspectionId);
    await queryClient.invalidateQueries({ queryKey: inProgressInspectionsQueryKey });
  };

  return (
    <div className="space-y-6 md:space-y-8">
      <StartInspectionCta />
      <SummaryStats summary={stats} />
      <InProgressList
        items={inProgressItems}
        loading={inProgress.isPending}
        errorMessage={inProgress.isError ? '진행 중인 검사를 불러오지 못했습니다.' : null}
        onDelete={handleDelete}
      />
    </div>
  );
}
