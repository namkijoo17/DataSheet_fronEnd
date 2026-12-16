'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';

import { useAuthStore } from '@/features/auth/session/auth-store';
import {
  normalizeDatasheetItems,
  useDatasheetDetail,
  type DatasheetItem,
  type DatasheetSummary,
} from '@/features/settings';
import { cn } from '@/shared/lib/utils';
import { Input } from '@/shared/ui/input';

import {
  isBasicFieldFilled,
  listBasicItems,
  projectBasicInfo,
  seedBasicFields,
  todayInspectDate,
  type BasicInfoFormValues,
} from '../lib/basic-info-fields';
import type { InspectionAnswer } from '../lib/inspection-answers';
import { InspectorChangeDialog } from './inspector-change-dialog';

type BasicInfoFormProps = {
  datasheet: DatasheetSummary;
  values: BasicInfoFormValues;
  onChange: (values: BasicInfoFormValues) => void;
  onBack: () => void;
  onNext: () => void;
};

export function BasicInfoForm({ datasheet, values, onChange, onBack, onNext }: BasicInfoFormProps) {
  const user = useAuthStore((state) => state.user);
  const [inspectorDialogOpen, setInspectorDialogOpen] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  const seededKey = useRef<string | null>(null);
  const { data, isPending } = useDatasheetDetail(datasheet.id);

  const items = useMemo(
    () => listBasicItems(normalizeDatasheetItems(data?.items ?? [])),
    [data],
  );

  useEffect(() => {
    if (items.length === 0) return;
    const key = `${datasheet.id}:${items.map((item) => item.id).join(',')}`;
    if (seededKey.current === key) return;
    seededKey.current = key;
    if (Object.keys(values.fields).length > 0) return;
    const inspectDate = values.inspectDate || todayInspectDate();
    const fields = seedBasicFields(items, user?.name ?? values.inspector, inspectDate);
    onChange(
      projectBasicInfo(items, {
        ...values,
        inspectDate,
        inspector: values.inspector || user?.name || '',
        fields,
      }),
    );
    // 시트가 바뀌었을 때만 검사일·담당 초기값을 채운다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasheet.id, items, user?.name]);

  const inspectorItem = items.find(
    (item) => item.label.includes('담당') || item.label.includes('검사자'),
  );
  const inspectorValue = inspectorItem
    ? (values.fields[inspectorItem.id]?.value ?? '')
    : values.inspector;
  const inspectorChanged = Boolean(
    user?.name?.trim() &&
      inspectorValue.trim() &&
      inspectorValue.trim() !== user.name.trim(),
  );

  const write = (item: DatasheetItem, answer: InspectionAnswer) => {
    onChange(
      projectBasicInfo(items, {
        ...values,
        fields: { ...values.fields, [item.id]: answer },
      }),
    );
  };

  const missing = items.filter(
    (item) => item.required && !isBasicFieldFilled(item, values.fields[item.id]),
  );
  const requiredCount = items.filter((item) => item.required).length;
  const groups = groupBasicItems(items);

  const goNext = () => {
    if (missing.length > 0) {
      setShowMissing(true);
      return;
    }
    if (inspectorChanged && !values.inspectorChangeReason.trim()) {
      setInspectorDialogOpen(true);
      return;
    }
    onNext();
  };

  return (
    <div className="flex h-svh min-h-0 flex-col bg-[#f4f6f8]">
      <header className="flex shrink-0 items-center gap-2 border-b border-[#e8eaed] bg-white px-3 py-3">
        <button
          type="button"
          onClick={onBack}
          className="flex size-10 items-center justify-center rounded-lg text-[#1f1f1f] hover:bg-[#f5f6f7]"
          aria-label="뒤로"
        >
          <ChevronLeft className="size-6" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-[#1f1f1f]">신규 검사</h1>
          <p className="truncate text-[11px] text-[#8b8f96]">{datasheet.name}</p>
        </div>
        <p className="shrink-0 text-right text-xs text-[#8b8f96]">
          <span className="font-semibold text-[#1f1f1f]">1</span> 제품 선택 · 2 모드 · 3 검사
        </p>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {isPending && (
          <p className="text-center text-xs text-[#8b8f96]">데이터시트 정보 확인 중...</p>
        )}
        {!isPending && items.length === 0 && (
          <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-[#8b8f96]">
            이 시트에 기본정보 항목이 없습니다. 설정에서 기본정보로 추가하면 여기에 나옵니다.
          </p>
        )}

        {groups.map((group) =>
          group.kind === 'pair' ? (
            <div
              key={group.items.map((item) => item.id).join('-')}
              className={cn('grid gap-2', group.items.length > 1 && 'grid-cols-2')}
            >
              {group.items.map((item) => (
                <BasicItemInput
                  key={item.id}
                  item={item}
                  variant="pair"
                  answer={values.fields[item.id]}
                  missing={showMissing && missing.some((entry) => entry.id === item.id)}
                  autoFocus={item.id === items[0]?.id}
                  inspectorChanged={inspectorItem?.id === item.id && inspectorChanged}
                  changeReason={values.inspectorChangeReason}
                  onChange={(answer) => write(item, answer)}
                  onChangeInspector={() => setInspectorDialogOpen(true)}
                />
              ))}
            </div>
          ) : (
            group.items.map((item) => (
              <BasicItemInput
                key={item.id}
                item={item}
                variant={group.kind}
                answer={values.fields[item.id]}
                missing={showMissing && missing.some((entry) => entry.id === item.id)}
                autoFocus={item.id === items[0]?.id}
                inspectorChanged={inspectorItem?.id === item.id && inspectorChanged}
                changeReason={values.inspectorChangeReason}
                onChange={(answer) => write(item, answer)}
                onChangeInspector={() => setInspectorDialogOpen(true)}
              />
            ))
          ),
        )}
      </div>

      <div className="shrink-0 border-t border-[#e8eaed] bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {requiredCount > 0 && (
          <p className="mb-2 text-center text-xs text-[#8b8f96]">
            필수 {requiredCount - missing.length}/{requiredCount}
            {showMissing && missing.length > 0 ? ` · ${missing.map((item) => item.label).join(', ')}` : ''}
          </p>
        )}
        <button
          type="button"
          onClick={goNext}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-[#3c3c3c] text-base font-bold text-white transition-colors hover:bg-[#2f2f2f]"
        >
          다음 · 검사 모드 선택
        </button>
      </div>

      <InspectorChangeDialog
        open={inspectorDialogOpen}
        onOpenChange={setInspectorDialogOpen}
        inspector={inspectorValue}
        reason={values.inspectorChangeReason}
        defaultInspector={user?.name ?? ''}
        onSubmit={({ inspector, reason }) => {
          if (!inspectorItem) {
            onChange(projectBasicInfo(items, { ...values, inspector, inspectorChangeReason: reason }));
            return;
          }
          onChange(
            projectBasicInfo(items, {
              ...values,
              inspectorChangeReason: reason,
              fields: {
                ...values.fields,
                [inspectorItem.id]: {
                  ...values.fields[inspectorItem.id],
                  value: inspector,
                },
              },
            }),
          );
        }}
      />
    </div>
  );
}

type FieldKind = 'choice' | 'slots' | 'pair' | 'row' | 'wide';

function fieldKind(item: DatasheetItem): FieldKind {
  const slots = item.slots ?? [];
  if (
    (item.inputType === 'CHECK' || item.inputType === 'CIRCLE' || item.inputType === 'OK_NG') &&
    slots.length > 0
  ) {
    return 'choice';
  }
  if (item.array && slots.length > 0) return 'slots';
  if (item.label.includes('기번')) return 'wide';
  if (item.inputType === 'NUMBER' || item.label.length <= 6) return 'pair';
  return 'wide';
}

function groupBasicItems(items: DatasheetItem[]) {
  const groups: Array<{ kind: FieldKind; items: DatasheetItem[] }> = [];
  for (const item of items) {
    const kind = fieldKind(item);
    const last = groups[groups.length - 1];
    if (kind === 'pair' && last?.kind === 'pair' && last.items.length < 2) {
      last.items.push(item);
      continue;
    }
    groups.push({ kind, items: [item] });
  }
  return groups.map((group) =>
    group.kind === 'pair' && group.items.length === 1 ? { ...group, kind: 'row' as const } : group,
  );
}

function BasicItemInput({
  item,
  variant,
  answer,
  missing,
  autoFocus,
  inspectorChanged,
  changeReason,
  onChange,
  onChangeInspector,
}: {
  item: DatasheetItem;
  variant: FieldKind;
  answer: InspectionAnswer | undefined;
  missing: boolean;
  autoFocus: boolean;
  inspectorChanged: boolean;
  changeReason: string;
  onChange: (answer: InspectionAnswer) => void;
  onChangeInspector: () => void;
}) {
  const slots = item.slots ?? [];
  const isInspector = item.label.includes('담당') || item.label.includes('검사자');
  const shell = cn(
    'rounded-2xl bg-white',
    missing && 'ring-2 ring-[#f59e0b]',
  );

  const heading = (
    <div className="flex items-center justify-between gap-2">
      <p className={cn('font-bold text-[#1f1f1f]', variant === 'pair' ? 'text-[11px] text-[#8b8f96]' : 'text-sm')}>
        {item.label}
      </p>
      <span className="flex items-center gap-2">
        {missing && <span className="text-[10px] font-semibold text-[#b45309]">필수</span>}
        {isInspector ? (
          <button
            type="button"
            className="text-xs font-semibold text-[#5f6368]"
            onClick={onChangeInspector}
          >
            변경
          </button>
        ) : item.unit && variant !== 'pair' ? (
          <span className="text-xs text-[#8b8f96]">{item.unit}</span>
        ) : null}
      </span>
    </div>
  );

  if (variant === 'choice' && slots.length > 0) {
    return (
      <section className={cn(shell, 'px-4 py-3')}>
        {heading}
        <div className="mt-2 flex gap-2">
          {slots.map((slot) => {
            const multi = item.inputType === 'CHECK';
            const active = multi
              ? Boolean(answer?.slotValues?.[slot.slotIndex]?.trim())
              : answer?.slotIndex === slot.slotIndex;
            return (
              <button
                key={slot.slotIndex}
                type="button"
                onClick={() => {
                  if (multi) {
                    const nextValues = { ...answer?.slotValues };
                    if (nextValues[slot.slotIndex]?.trim()) delete nextValues[slot.slotIndex];
                    else nextValues[slot.slotIndex] = slot.label || 'Y';
                    onChange({ ...answer, slotValues: nextValues, slotIndex: null });
                    return;
                  }
                  onChange({
                    ...answer,
                    slotIndex: slot.slotIndex,
                    slotValues: undefined,
                    judgment: slot.label.toUpperCase().includes('NG') ? 'NG' : 'OK',
                  });
                }}
                className={cn(
                  'h-11 min-w-0 flex-1 rounded-xl px-2 text-sm font-semibold transition-colors',
                  active
                    ? 'bg-[#3c3c3c] text-white'
                    : 'border border-[#d8dce3] bg-white text-[#1f1f1f]',
                )}
              >
                {slot.label || `슬롯${slot.slotIndex + 1}`}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  if (variant === 'slots' && slots.length > 0) {
    return (
      <section className={cn(shell, 'px-4 py-3')}>
        {heading}
        <div className="mt-3 flex items-end gap-2">
          {slots.map((slot) => (
            <label key={slot.slotIndex} className="min-w-0 flex-1">
              <input
                value={answer?.slotValues?.[slot.slotIndex] ?? ''}
                onChange={(e) =>
                  onChange({
                    ...answer,
                    slotValues: {
                      ...answer?.slotValues,
                      [slot.slotIndex]: e.target.value,
                    },
                  })
                }
                inputMode={item.inputType === 'NUMBER' ? 'numeric' : 'text'}
                aria-label={slot.label}
                className="h-12 w-full rounded-xl border border-[#e4e7ec] bg-[#f5f6f7] text-center text-lg font-bold text-[#1f1f1f] outline-none"
              />
              {item.label.includes('검사일') ? null : (
                <span className="mt-1 block text-center text-[11px] font-semibold text-[#8b8f96]">
                  {slot.label}
                </span>
              )}
            </label>
          ))}
        </div>
      </section>
    );
  }

  if (variant === 'row') {
    return (
      <section className={cn(shell, 'px-4 py-3')}>
        <div className="flex items-center gap-3">
          <p className="w-24 shrink-0 text-sm font-bold text-[#1f1f1f]">{item.label}</p>
          <input
            value={answer?.value ?? ''}
            autoFocus={autoFocus}
            onChange={(e) => onChange({ ...answer, value: e.target.value })}
            inputMode={item.inputType === 'NUMBER' ? 'decimal' : 'text'}
            placeholder="입력"
            className="min-w-0 flex-1 bg-transparent text-right text-base font-semibold text-[#1f1f1f] outline-none placeholder:font-medium placeholder:text-[#c5c9d0]"
          />
          {item.unit ? <span className="text-xs text-[#8b8f96]">{item.unit}</span> : null}
          {isInspector && (
            <button
              type="button"
              className="shrink-0 text-xs font-semibold text-[#5f6368]"
              onClick={onChangeInspector}
            >
              변경
            </button>
          )}
          {missing && <span className="shrink-0 text-[10px] font-semibold text-[#b45309]">필수</span>}
        </div>
        {inspectorChanged && (
          <p className="mt-1 text-[11px] text-[#8b8f96]">
            {changeReason.trim()
              ? `변경 사유: ${changeReason}`
              : '로그인 계정과 다릅니다. 변경을 눌러 사유를 입력하세요.'}
          </p>
        )}
      </section>
    );
  }

  if (variant === 'pair') {
    return (
      <section className={cn(shell, 'px-3 py-3')}>
        <div className="mb-1 flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold text-[#8b8f96]">{item.label}</p>
          {missing ? (
            <span className="text-[10px] font-semibold text-[#b45309]">필수</span>
          ) : isInspector ? (
            <button
              type="button"
              className="text-[11px] font-semibold text-[#5f6368]"
              onClick={onChangeInspector}
            >
              변경
            </button>
          ) : item.unit ? (
            <span className="text-[11px] text-[#8b8f96]">{item.unit}</span>
          ) : null}
        </div>
        <input
          value={answer?.value ?? ''}
          autoFocus={autoFocus}
          onChange={(e) => onChange({ ...answer, value: e.target.value })}
          inputMode={item.inputType === 'NUMBER' ? 'decimal' : 'text'}
          placeholder="—"
          className="w-full bg-transparent text-lg font-bold text-[#1f1f1f] outline-none placeholder:text-[#c5c9d0]"
        />
        {inspectorChanged && (
          <p className="mt-1 line-clamp-2 text-[11px] text-[#8b8f96]">
            {changeReason.trim()
              ? `변경 사유: ${changeReason}`
              : '로그인 계정과 다릅니다. 변경을 눌러 사유를 입력하세요.'}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-2">
      {heading}
      <Input
        value={answer?.value ?? ''}
        autoFocus={autoFocus}
        onChange={(e) => onChange({ ...answer, value: e.target.value })}
        inputMode={item.inputType === 'NUMBER' ? 'decimal' : 'text'}
        placeholder="입력"
        className={cn(
          'h-12 rounded-xl border-[#d8dce3] bg-white px-4 text-base font-semibold',
          missing && 'border-[#f59e0b] ring-2 ring-[#f59e0b]',
        )}
      />
      {item.specDescription?.trim() && (
        <p className="text-[11px] text-[#8b8f96]">{item.specDescription}</p>
      )}
    </section>
  );
}

export { emptyBasicInfoValues } from '../lib/basic-info-fields';
