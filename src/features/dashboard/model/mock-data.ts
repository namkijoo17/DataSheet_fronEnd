export type InProgressInspection = {
  /** 화면 표시용 (기번 등) */
  id: string;
  /** 서버 검사 ID (삭제·이어하기에 사용) */
  inspectionId: number;
  model: string;
  mode: string;
  statusLabel: string;
  /** 보류된 검사 (목록에 '보류' 배지로 표시) */
  onHold?: boolean;
  completedCount: number;
  totalCount: number;
  /** 이어하기 링크 (기본: /inspections/{inspectionId}) */
  href?: string;
};

export const MOCK_IN_PROGRESS_INSPECTIONS: InProgressInspection[] = [
  {
    id: 'K-2026-00128',
    inspectionId: 128,
    model: 'MU-100C',
    mode: '기본 검사',
    statusLabel: '보류 14:45',
    completedCount: 10,
    totalCount: 18,
  },
  {
    id: 'K-2026-00115',
    inspectionId: 115,
    model: 'FI-70',
    mode: '부품출하',
    statusLabel: '진행 13:20',
    completedCount: 4,
    totalCount: 12,
  },
  {
    id: 'K-2026-00098',
    inspectionId: 98,
    model: 'CH-252',
    mode: '기본 검사',
    statusLabel: '어제 17:10',
    completedCount: 16,
    totalCount: 20,
  },
];
