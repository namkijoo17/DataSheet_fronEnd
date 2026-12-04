'use client';

import { useState } from 'react';
import Link from 'next/link';

import type { InProgressInspection } from '../model/mock-data';

type InProgressListProps = {
  items: InProgressInspection[];
  loading?: boolean;
  errorMessage?: string | null;
  /** 진행 중·보류 검사 삭제 */
  onDelete?: (inspectionId: number) => Promise<void>;
};

export function InProgressList({
  items,
  loading = false,
  errorMessage,
  onDelete,
}: InProgressListProps) {
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDelete = async (item: InProgressInspection) => {
    if (!onDelete || deletingId != null) return;
    const label = item.onHold ? '보류 중인 검사' : '진행 중인 검사';
    if (
      !window.confirm(
        `${label}를 삭제할까요?\n기번: ${item.id}\n삭제하면 입력한 내용도 함께 사라집니다.`,
      )
    ) {
      return;
    }
    setDeletingId(item.inspectionId);
    try {
      await onDelete(item.inspectionId);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '검사를 삭제하지 못했습니다.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-[#1f1f1f] md:text-xl">
        진행 중인 검사
      </h2>

      {(loading || errorMessage || items.length === 0) && (
        <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-[#8b8f96]">
          {loading
            ? '불러오는 중...'
            : errorMessage ?? '진행 중인 검사가 없습니다.'}
        </p>
      )}

      <ul className="overflow-hidden rounded-2xl bg-white empty:hidden">
        {items.map((item, index) => {
          const progress =
            item.totalCount > 0
              ? Math.round((item.completedCount / item.totalCount) * 100)
              : 0;
          const deleting = deletingId === item.inspectionId;

          return (
            <li
              key={item.inspectionId}
              className={[
                index > 0 ? 'border-t border-[#eceef1]' : '',
                'px-4 py-4 md:px-5',
                item.onHold ? 'border-l-4 border-l-[#f59e0b] bg-[#fffaf0]' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="flex items-center gap-3 md:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-lg font-bold text-[#1f1f1f] md:text-xl">
                      {item.id}
                    </p>
                    {item.onHold && (
                      <span className="shrink-0 rounded-full bg-[#fff4e0] px-2.5 py-0.5 text-xs font-bold text-[#b45309] md:text-sm">
                        보류
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-1 truncate text-sm md:text-base ${
                      item.onHold ? 'font-semibold text-[#b45309]' : 'text-[#8b8f96]'
                    }`}
                  >
                    {item.model} · {item.mode} · {item.statusLabel}
                  </p>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e8eaed]">
                      <div
                        className="h-full rounded-full bg-[#5f6368]"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-sm font-medium text-[#5f6368] tabular-nums">
                      {item.completedCount} / {item.totalCount}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                  {onDelete && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDelete(item)}
                      className="inline-flex h-11 items-center justify-center rounded-xl border border-[#f1c0c0] bg-white px-4 text-sm font-semibold text-[#b91c1c] transition-colors hover:bg-[#fef2f2] disabled:opacity-50 md:h-12 md:px-5 md:text-base"
                    >
                      {deleting ? '삭제 중…' : '삭제'}
                    </button>
                  )}
                  <Link
                    href={item.href ?? `/inspections/${item.inspectionId}`}
                    className="inline-flex h-11 items-center justify-center rounded-xl border border-[#1f1f1f] bg-white px-4 text-sm font-semibold text-[#1f1f1f] transition-colors hover:bg-[#f5f6f7] md:h-12 md:px-5 md:text-base"
                  >
                    {item.onHold ? '보류 이어하기' : '이어하기'}
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
