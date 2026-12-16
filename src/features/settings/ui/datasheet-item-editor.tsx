'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

import { toPdfRegion } from '../lib/pdf-region';
import type {
  DatasheetInputType,
  DatasheetItem,
  DatasheetItemRangeRuleUpsert,
  DatasheetItemSlotUpsert,
  DatasheetItemUpsert,
  DatasheetPdfPosition,
  DatasheetPdfRegion,
} from '../model/datasheet-types';

const RANGE_SOURCE_TYPES: DatasheetInputType[] = ['CIRCLE', 'CHECK', 'OK_NG'];

const GROUP_OPTIONS = ['기본정보', '검사 항목'] as const;
type GroupOption = (typeof GROUP_OPTIONS)[number];

const INPUT_TYPE_OPTIONS: { value: DatasheetInputType; label: string }[] = [
  { value: 'TEXT', label: '일반 텍스트' },
  { value: 'NUMBER', label: '숫자' },
  { value: 'OK_NG', label: '합격/불합격' },
  { value: 'CHECK', label: '체크박스' },
  { value: 'CIRCLE', label: '동그라미' },
  { value: 'MIXED', label: '영문/숫자' },
];

function resolveGroup(item: DatasheetItem): GroupOption {
  if (item.groupName === '기본정보' || item.groupName === '검사 항목') {
    return item.groupName;
  }
  return item.inspectionItem ? '검사 항목' : '기본정보';
}

export type DatasheetItemEditorHandle = {
  applyPosition: (position: DatasheetPdfPosition) => void;
};

type RangeRuleForm = {
  matchSlotIndex: number;
  slotLabel: string;
  minValue: string;
  maxValue: string;
};

type DatasheetItemEditorProps = {
  item: DatasheetItem | null;
  /** 같은 시트의 다른 항목 (기종 기준 선택용) */
  siblingItems?: DatasheetItem[];
  creating: boolean;
  saving: boolean;
  pageWidth?: number | null;
  pageHeight?: number | null;
  onCancelCreate: () => void;
  onSave: (body: DatasheetItemUpsert) => Promise<void>;
  onDelete: () => Promise<void>;
  onDraftRegionChange?: (
    region: DatasheetPdfRegion | null,
    label: string | null,
    extra?: { region: DatasheetPdfRegion; label: string } | null,
  ) => void;
};

type FormState = {
  label: string;
  groupName: string;
  inputType: DatasheetInputType;
  inspectionItem: boolean;
  array: boolean;
  unit: string;
  decimalPlaces: string;
  minValue: string;
  maxValue: string;
  allowNegative: boolean;
  required: boolean;
  skippable: boolean;
  advanceOnOk: boolean;
  ngReasons: string[];
  specDescription: string;
  pdfPage: number;
  posX: number;
  posY: number;
  posWidth: number;
  posHeight: number;
  /** 같은 값을 다른 칸에도 적기 */
  secondPosition: boolean;
  /** PDF 드래그가 덮어쓸 위치 */
  positionTarget: 1 | 2;
  pdfPage2: number | null;
  posX2: number | null;
  posY2: number | null;
  posWidth2: number | null;
  posHeight2: number | null;
  slots: DatasheetItemSlotUpsert[];
  /** 배열일 때 PDF 드래그 대상 슬롯 */
  activeSlotIndex: number;
  dependsOnItemId: number | null;
  rangeRules: RangeRuleForm[];
  activeWhenItemId: number | null;
  activeWhenSlotIndex: number | null;
};

function emptyForm(): FormState {
  return {
    label: '',
    groupName: '기본정보',
    inputType: 'TEXT',
    inspectionItem: false,
    array: false,
    unit: '',
    decimalPlaces: '',
    minValue: '',
    maxValue: '',
    allowNegative: false,
    required: true,
    skippable: false,
    advanceOnOk: true,
    ngReasons: [],
    specDescription: '',
    pdfPage: 1,
    posX: 40,
    posY: 780,
    posWidth: 40,
    posHeight: 18,
    secondPosition: false,
    positionTarget: 1,
    pdfPage2: null,
    posX2: null,
    posY2: null,
    posWidth2: null,
    posHeight2: null,
    slots: [],
    activeSlotIndex: 0,
    dependsOnItemId: null,
    rangeRules: [],
    activeWhenItemId: null,
    activeWhenSlotIndex: null,
  };
}

function buildRangeRulesFromSource(
  source: DatasheetItem,
  previous: RangeRuleForm[] = [],
): RangeRuleForm[] {
  return (source.slots ?? []).map((slot) => {
    const prev = previous.find((r) => r.matchSlotIndex === slot.slotIndex);
    return {
      matchSlotIndex: slot.slotIndex,
      slotLabel: slot.label,
      minValue: prev?.minValue ?? '',
      maxValue: prev?.maxValue ?? '',
    };
  });
}

function fromItem(item: DatasheetItem, siblings: DatasheetItem[]): FormState {
  const groupName = resolveGroup(item);
  const rules = item.rangeRules ?? [];
  const dependsOnItemId = rules[0]?.dependsOnItemId ?? null;
  const source =
    dependsOnItemId == null
      ? null
      : siblings.find((s) => s.id === dependsOnItemId) ?? null;

  const rangeRules: RangeRuleForm[] =
    source != null
      ? (source.slots ?? []).map((slot) => {
          const matched = rules.find((r) => r.matchSlotIndex === slot.slotIndex);
          return {
            matchSlotIndex: slot.slotIndex,
            slotLabel: slot.label,
            minValue:
              matched?.minValue == null ? '' : String(matched.minValue),
            maxValue:
              matched?.maxValue == null ? '' : String(matched.maxValue),
          };
        })
      : rules.map((r) => ({
          matchSlotIndex: r.matchSlotIndex,
          slotLabel: `슬롯${r.matchSlotIndex + 1}`,
          minValue: r.minValue == null ? '' : String(r.minValue),
          maxValue: r.maxValue == null ? '' : String(r.maxValue),
        }));

  return {
    label: item.label,
    groupName,
    inputType: item.inputType,
    inspectionItem: groupName === '검사 항목',
    array: Boolean(item.array),
    unit: item.unit ?? '',
    decimalPlaces:
      item.decimalPlaces == null ? '' : String(item.decimalPlaces),
    minValue: item.minValue == null ? '' : String(item.minValue),
    maxValue: item.maxValue == null ? '' : String(item.maxValue),
    allowNegative: item.allowNegative,
    required: item.required,
    skippable: item.skippable,
    advanceOnOk: item.advanceOnOk !== false,
    ngReasons: item.ngReasons ?? [],
    specDescription: item.specDescription ?? '',
    pdfPage: item.pdfPage,
    posX: item.posX,
    posY: item.posY,
    posWidth: item.posWidth ?? 40,
    posHeight: item.posHeight ?? 18,
    secondPosition:
      item.pdfPage2 != null && item.posX2 != null && item.posY2 != null,
    positionTarget: 1,
    pdfPage2: item.pdfPage2 ?? null,
    posX2: item.posX2 ?? null,
    posY2: item.posY2 ?? null,
    posWidth2: item.posWidth2 ?? null,
    posHeight2: item.posHeight2 ?? null,
    slots: (item.slots ?? []).map((slot) => ({
      id: slot.id,
      slotIndex: slot.slotIndex,
      label: slot.label,
      pdfPage: slot.pdfPage,
      posX: slot.posX,
      posY: slot.posY,
      posWidth: slot.posWidth,
      posHeight: slot.posHeight,
    })),
    activeSlotIndex: 0,
    dependsOnItemId,
    rangeRules,
    activeWhenItemId: item.activeWhenItemId ?? null,
    activeWhenSlotIndex: item.activeWhenSlotIndex ?? null,
  };
}

function toNumberOrNull(value: string) {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function defaultSlotsForType(
  inputType: DatasheetInputType,
  base: Pick<FormState, 'pdfPage' | 'posX' | 'posY' | 'posWidth' | 'posHeight'>,
): DatasheetItemSlotUpsert[] {
  if (inputType === 'OK_NG') {
    return [
      {
        slotIndex: 0,
        label: 'OK',
        pdfPage: base.pdfPage,
        posX: base.posX,
        posY: base.posY,
        posWidth: base.posWidth,
        posHeight: base.posHeight,
      },
      {
        slotIndex: 1,
        label: 'NG',
        pdfPage: base.pdfPage,
        posX: base.posX + base.posWidth + 8,
        posY: base.posY,
        posWidth: base.posWidth,
        posHeight: base.posHeight,
      },
    ];
  }
  return [
    {
      slotIndex: 0,
      label: '슬롯1',
      pdfPage: base.pdfPage,
      posX: base.posX,
      posY: base.posY,
      posWidth: base.posWidth,
      posHeight: base.posHeight,
    },
  ];
}

export const DatasheetItemEditor = forwardRef<
  DatasheetItemEditorHandle,
  DatasheetItemEditorProps
>(function DatasheetItemEditor(
  {
    item,
    siblingItems = [],
    creating,
    saving,
    pageWidth,
    pageHeight,
    onCancelCreate,
    onSave,
    onDelete,
    onDraftRegionChange,
  },
  ref,
) {
  const [form, setForm] = useState<FormState>(() =>
    !creating && item ? fromItem(item, siblingItems) : emptyForm(),
  );
  const [error, setError] = useState<string | null>(null);
  const [hasDrawn, setHasDrawn] = useState(() => !creating && item != null);
  const [drawnSecond, setDrawnSecond] = useState(
    () =>
      !creating &&
      item?.pdfPage2 != null &&
      item.posX2 != null &&
      item.posY2 != null,
  );
  const [drawnSlotIndexes, setDrawnSlotIndexes] = useState<Set<number>>(() =>
    !creating && item
      ? new Set((item.slots ?? []).map((_, index) => index))
      : new Set(),
  );
  const [syncedSource, setSyncedSource] = useState({ creating, item });
  const formRef = useRef(form);

  useEffect(() => {
    formRef.current = form;
  }, [form]);

  const rangeSourceItems = siblingItems.filter(
    (entry) =>
      entry.array &&
      RANGE_SOURCE_TYPES.includes(entry.inputType) &&
      (item == null || entry.id !== item.id),
  );

  // 추가/선택 항목이 바뀌면 폼을 다시 맞춤
  if (syncedSource.creating !== creating || syncedSource.item !== item) {
    setSyncedSource({ creating, item });
    if (creating) {
      setForm(emptyForm());
      setError(null);
      setHasDrawn(false);
      setDrawnSecond(false);
      setDrawnSlotIndexes(new Set());
    } else if (item) {
      setForm(fromItem(item, siblingItems));
      setError(null);
      setHasDrawn(true);
      setDrawnSecond(
        item.pdfPage2 != null && item.posX2 != null && item.posY2 != null,
      );
      setDrawnSlotIndexes(
        new Set((item.slots ?? []).map((_, index) => index)),
      );
    }
  }

  useEffect(() => {
    if (!onDraftRegionChange) return;
    if (!creating && !item) {
      onDraftRegionChange(null, null);
      return;
    }

    const primary = {
      pdfPage: form.pdfPage,
      posX: form.posX,
      posY: form.posY,
      posWidth: form.posWidth,
      posHeight: form.posHeight,
    };
    const secondary =
      form.secondPosition &&
      form.pdfPage2 != null &&
      form.posX2 != null &&
      form.posY2 != null
        ? {
            pdfPage: form.pdfPage2,
            posX: form.posX2,
            posY: form.posY2,
            posWidth: form.posWidth2,
            posHeight: form.posHeight2,
          }
        : null;
    const editingSecond =
      !form.array && form.secondPosition && form.positionTarget === 2;
    const target = form.array
      ? form.slots[form.activeSlotIndex]
      : editingSecond
        ? secondary
        : primary;

    const slotLabel = form.array
      ? form.slots[form.activeSlotIndex]?.label
      : undefined;
    const label = form.array
      ? `${form.label || '새 항목'} · ${slotLabel ?? `슬롯${form.activeSlotIndex + 1}`}`
      : `${form.label || '새 항목'}${form.secondPosition ? ` · 위치 ${form.positionTarget}` : ''}`;
    const region = target ? toPdfRegion(target, pageWidth, pageHeight) : null;
    const other = form.array ? null : editingSecond ? primary : secondary;
    const extraRegion = other ? toPdfRegion(other, pageWidth, pageHeight) : null;
    onDraftRegionChange(
      region,
      label,
      extraRegion
        ? { region: extraRegion, label: editingSecond ? '위치 1' : '위치 2' }
        : null,
    );
  }, [
    creating,
    item,
    form,
    pageWidth,
    pageHeight,
    onDraftRegionChange,
  ]);

  useImperativeHandle(ref, () => ({
    applyPosition(position) {
      const prev = formRef.current;

      if (!prev.array && prev.secondPosition && prev.positionTarget === 2) {
        setDrawnSecond(true);
        setForm({
          ...prev,
          pdfPage2: position.pdfPage,
          posX2: position.posX,
          posY2: position.posY,
          posWidth2: position.posWidth,
          posHeight2: position.posHeight,
        });
        return;
      }

      setHasDrawn(true);

      if (prev.array && prev.slots.length > 0) {
        const index = Math.min(
          Math.max(prev.activeSlotIndex, 0),
          prev.slots.length - 1,
        );
        setDrawnSlotIndexes((drawn) => new Set(drawn).add(index));
        const slots = prev.slots.map((slot, i) =>
          i === index
            ? {
                ...slot,
                pdfPage: position.pdfPage,
                posX: position.posX,
                posY: position.posY,
                posWidth: position.posWidth,
                posHeight: position.posHeight,
              }
            : slot,
        );
        const first = slots[0];
        setForm({
          ...prev,
          slots,
          activeSlotIndex: index,
          pdfPage: first?.pdfPage ?? position.pdfPage,
          posX: first?.posX ?? position.posX,
          posY: first?.posY ?? position.posY,
          posWidth: first?.posWidth ?? position.posWidth,
          posHeight: first?.posHeight ?? position.posHeight,
        });
        return;
      }

      setForm({
        ...prev,
        pdfPage: position.pdfPage,
        posX: position.posX,
        posY: position.posY,
        posWidth: position.posWidth,
        posHeight: position.posHeight,
      });
    },
  }));

  if (!creating && !item) {
    return (
      <div className="rounded-2xl border border-[#e8eaed] bg-white px-4 py-8 text-center text-sm text-[#8b8f96]">
        편집할 항목을 선택하거나 새 항목을 추가하세요.
      </div>
    );
  }

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!form.label.trim()) {
      setError('라벨을 입력하세요.');
      return;
    }
    if (form.array && form.slots.length === 0) {
      setError('배열 항목에는 슬롯이 필요합니다.');
      return;
    }
    if (creating && !hasDrawn) {
      setError('저장 전에 PDF에서 좌표 박스를 드래그하세요.');
      return;
    }
    if (
      !form.array &&
      form.secondPosition &&
      (!drawnSecond ||
        form.pdfPage2 == null ||
        form.posX2 == null ||
        form.posY2 == null)
    ) {
      setError('위치 2를 선택한 뒤 PDF에서 박스를 드래그하세요.');
      update('positionTarget', 2);
      return;
    }
    if (form.activeWhenItemId != null && form.activeWhenSlotIndex == null) {
      setError('검사 조건의 슬롯을 선택하세요.');
      return;
    }
    if (creating && form.array) {
      const missing = form.slots.findIndex(
        (_, index) => !drawnSlotIndexes.has(index),
      );
      if (missing >= 0) {
        setError(
          `슬롯 ${missing + 1}(${form.slots[missing]?.label || ''}) 좌표를 지정하세요.`,
        );
        update('activeSlotIndex', missing);
        return;
      }
    }

    const rangeRules: DatasheetItemRangeRuleUpsert[] =
      form.inputType === 'NUMBER' && form.dependsOnItemId != null
        ? form.rangeRules.map((rule) => ({
            dependsOnItemId: form.dependsOnItemId as number,
            matchSlotIndex: rule.matchSlotIndex,
            minValue: toNumberOrNull(rule.minValue),
            maxValue: toNumberOrNull(rule.maxValue),
          }))
        : [];

    const body: DatasheetItemUpsert = {
      label: form.label.trim(),
      groupName: form.groupName.trim() || null,
      inputType: form.inputType,
      inspectionItem: form.inspectionItem,
      array: form.array,
      arraySize: form.array ? form.slots.length : null,
      unit: form.unit.trim() || null,
      decimalPlaces: toNumberOrNull(form.decimalPlaces),
      minValue: toNumberOrNull(form.minValue),
      maxValue: toNumberOrNull(form.maxValue),
      allowNegative: form.allowNegative,
      required: form.required,
      skippable: form.skippable,
      advanceOnOk: form.advanceOnOk,
      activeWhenItemId: form.activeWhenItemId,
      activeWhenSlotIndex:
        form.activeWhenItemId == null ? null : form.activeWhenSlotIndex,
      ngReasons: form.ngReasons.map((reason) => reason.trim()).filter(Boolean),
      specDescription: form.specDescription.trim() || null,
      pdfPage: form.pdfPage,
      posX: form.posX,
      posY: form.posY,
      posWidth: form.posWidth,
      posHeight: form.posHeight,
      pdfPage2: !form.array && form.secondPosition ? form.pdfPage2 : null,
      posX2: !form.array && form.secondPosition ? form.posX2 : null,
      posY2: !form.array && form.secondPosition ? form.posY2 : null,
      posWidth2: !form.array && form.secondPosition ? form.posWidth2 : null,
      posHeight2: !form.array && form.secondPosition ? form.posHeight2 : null,
      slots: form.array ? form.slots : [],
      rangeRules,
    };

    try {
      setError(null);
      await onSave(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장에 실패했습니다.');
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#e8eaed] bg-white">
      <div className="shrink-0 border-b border-[#eceef1] px-4 py-3">
        <h2 className="text-base font-bold text-[#1f1f1f]">
          {creating ? '항목 추가' : '항목 편집'}
        </h2>
        <p className="mt-1 text-sm text-[#8b8f96]">
          {creating
            ? 'PDF에서 좌표를 드래그한 뒤 저장하세요.'
            : '속성을 수정하거나 PDF에서 좌표를 다시 지정하세요.'}
        </p>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-y-contain px-4 py-3">
        <Field label="라벨">
          <Input
            value={form.label}
            onChange={(e) => update('label', e.target.value)}
            placeholder="예: 기번"
          />
        </Field>
        <Field label="규격설명">
          <Input
            value={form.specDescription}
            onChange={(e) => update('specDescription', e.target.value)}
            placeholder="예: 본문 4항 참조"
          />
        </Field>
        <Field label="그룹">
          <select
            value={form.groupName}
            onChange={(e) => {
              const groupName = e.target.value as GroupOption;
              setForm((prev) => ({
                ...prev,
                groupName,
                inspectionItem: groupName === '검사 항목',
              }));
            }}
            className="flex h-9 w-full rounded-lg border border-[#d8dce3] bg-white px-3 text-sm text-[#1f1f1f]"
          >
            {GROUP_OPTIONS.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>
        </Field>
        <Field label="입력 타입">
          <select
            value={form.inputType}
            onChange={(e) => {
              const inputType = e.target.value as DatasheetInputType;
              setForm((prev) => {
                const next = { ...prev, inputType };
                if (inputType === 'OK_NG') {
                  next.array = true;
                  next.secondPosition = false;
                  next.positionTarget = 1;
                  next.slots = defaultSlotsForType(inputType, prev);
                  next.activeSlotIndex = 0;
                }
                return next;
              });
            }}
            className="flex h-9 w-full rounded-lg border border-[#d8dce3] bg-white px-3 text-sm text-[#1f1f1f]"
          >
            {INPUT_TYPE_OPTIONS.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Toggle
            label="배열"
            checked={form.array}
            onChange={(v) => {
              setForm((prev) => ({
                ...prev,
                array: v,
                secondPosition: v ? false : prev.secondPosition,
                positionTarget: v ? 1 : prev.positionTarget,
                slots: v
                  ? prev.slots.length > 0
                    ? prev.slots
                    : defaultSlotsForType(prev.inputType, prev)
                  : [],
                activeSlotIndex: 0,
              }));
            }}
          />
          <Toggle
            label="필수"
            checked={form.required}
            onChange={(v) => update('required', v)}
          />
          <Toggle
            label="스킵 가능"
            checked={form.skippable}
            onChange={(v) => update('skippable', v)}
          />
          <Toggle
            label="다음 항목 자동"
            checked={form.advanceOnOk}
            onChange={(v) => update('advanceOnOk', v)}
          />
          <Toggle
            label="음수 허용"
            checked={form.allowNegative}
            onChange={(v) => update('allowNegative', v)}
          />
        </div>

        <div className="space-y-2 rounded-xl border border-[#e8eaed] p-3">
          <p className="text-sm font-semibold text-[#1f1f1f]">이 슬롯일 때만 검사</p>
          <p className="text-xs text-[#8b8f96]">
            기준 항목에서 고른 슬롯과 같을 때만 검사 순서에 넣고 필수로 봅니다.
          </p>
          <Field label="기준 항목">
            <select
              value={form.activeWhenItemId ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw) {
                  setForm((prev) => ({
                    ...prev,
                    activeWhenItemId: null,
                    activeWhenSlotIndex: null,
                  }));
                  return;
                }
                const id = Number(raw);
                const source = rangeSourceItems.find((entry) => entry.id === id);
                setForm((prev) => ({
                  ...prev,
                  activeWhenItemId: id,
                  activeWhenSlotIndex: source?.slots?.[0]?.slotIndex ?? null,
                }));
              }}
              className="flex h-9 w-full rounded-lg border border-[#d8dce3] bg-white px-3 text-sm text-[#1f1f1f]"
            >
              <option value="">항상 검사</option>
              {rangeSourceItems.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                </option>
              ))}
            </select>
          </Field>
          {form.activeWhenItemId != null && (
            <Field label="슬롯">
              <select
                value={form.activeWhenSlotIndex ?? ''}
                onChange={(e) =>
                  update(
                    'activeWhenSlotIndex',
                    e.target.value === '' ? null : Number(e.target.value),
                  )
                }
                className="flex h-9 w-full rounded-lg border border-[#d8dce3] bg-white px-3 text-sm text-[#1f1f1f]"
              >
                {(
                  rangeSourceItems.find((entry) => entry.id === form.activeWhenItemId)
                    ?.slots ?? []
                ).map((slot) => (
                  <option key={slot.slotIndex} value={slot.slotIndex}>
                    {slot.label || `슬롯${slot.slotIndex + 1}`}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <div className="space-y-2 rounded-xl border border-[#e8eaed] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[#1f1f1f]">NG 사유</p>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({ ...prev, ngReasons: [...prev.ngReasons, ''] }))
              }
              className="text-xs font-semibold text-[#1f1f1f]"
            >
              추가
            </button>
          </div>
          <p className="text-xs text-[#8b8f96]">
            NG가 되면 이 목록에서 사유를 고릅니다. 비우면 사유를 묻지 않습니다.
          </p>
          {form.ngReasons.map((reason, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                value={reason}
                maxLength={100}
                placeholder="예: 치수 초과"
                onChange={(e) => {
                  const next = [...form.ngReasons];
                  next[index] = e.target.value;
                  update('ngReasons', next);
                }}
              />
              <button
                type="button"
                onClick={() =>
                  update(
                    'ngReasons',
                    form.ngReasons.filter((_, i) => i !== index),
                  )
                }
                className="shrink-0 text-xs font-semibold text-[#8b8f96]"
              >
                삭제
              </button>
            </div>
          ))}
        </div>

        {(form.inputType === 'NUMBER' || form.unit) && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="단위">
              <Input
                value={form.unit}
                onChange={(e) => update('unit', e.target.value)}
              />
            </Field>
            <Field label="소수 자릿수">
              <Input
                value={form.decimalPlaces}
                onChange={(e) => update('decimalPlaces', e.target.value)}
                inputMode="numeric"
              />
            </Field>
            <Field label="기본 최소">
              <Input
                value={form.minValue}
                onChange={(e) => update('minValue', e.target.value)}
                inputMode="decimal"
                placeholder="기종 미선택 시"
              />
            </Field>
            <Field label="기본 최대">
              <Input
                value={form.maxValue}
                onChange={(e) => update('maxValue', e.target.value)}
                inputMode="decimal"
                placeholder="기종 미선택 시"
              />
            </Field>
          </div>
        )}

        {form.inputType === 'NUMBER' && (
          <div className="space-y-2 rounded-xl border border-[#e8eaed] p-3">
            <p className="text-sm font-semibold text-[#1f1f1f]">
              기종별 범위
            </p>
            <p className="text-xs text-[#8b8f96]">
              동그라미/체크 항목을 먼저 추가한 뒤, 여기서 기준을 고르세요.
            </p>
            <Field label="기준 항목">
              <select
                value={form.dependsOnItemId ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (!raw) {
                    setForm((prev) => ({
                      ...prev,
                      dependsOnItemId: null,
                      rangeRules: [],
                    }));
                    return;
                  }
                  const id = Number(raw);
                  const source = rangeSourceItems.find((s) => s.id === id);
                  setForm((prev) => ({
                    ...prev,
                    dependsOnItemId: id,
                    rangeRules: source
                      ? buildRangeRulesFromSource(source, prev.rangeRules)
                      : [],
                  }));
                }}
                className="flex h-9 w-full rounded-lg border border-[#d8dce3] bg-white px-3 text-sm text-[#1f1f1f]"
              >
                <option value="">사용 안 함 (기본 min/max)</option>
                {rangeSourceItems.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.label}
                  </option>
                ))}
              </select>
            </Field>
            {form.dependsOnItemId != null && form.rangeRules.length === 0 && (
              <p className="text-xs text-[#9a3412]">
                기준 항목에 슬롯이 없습니다.
              </p>
            )}
            {form.rangeRules.map((rule, index) => (
              <div
                key={rule.matchSlotIndex}
                className="grid grid-cols-2 gap-2 rounded-lg bg-[#f5f6f7] p-2"
              >
                <p className="col-span-2 text-xs font-semibold text-[#5f6368]">
                  {rule.slotLabel || `슬롯${rule.matchSlotIndex + 1}`}
                </p>
                <Field label="최소">
                  <Input
                    value={rule.minValue}
                    onChange={(e) => {
                      const next = [...form.rangeRules];
                      next[index] = { ...rule, minValue: e.target.value };
                      update('rangeRules', next);
                    }}
                    inputMode="decimal"
                  />
                </Field>
                <Field label="최대">
                  <Input
                    value={rule.maxValue}
                    onChange={(e) => {
                      const next = [...form.rangeRules];
                      next[index] = { ...rule, maxValue: e.target.value };
                      update('rangeRules', next);
                    }}
                    inputMode="decimal"
                  />
                </Field>
              </div>
            ))}
          </div>
        )}

        {!form.array && (
          <div className="space-y-2 rounded-xl border border-[#e8eaed] px-3 py-3">
            <label className="flex items-start gap-2 text-sm font-semibold text-[#1f1f1f]">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.secondPosition}
                onChange={(e) => {
                  const on = e.target.checked;
                  if (!on) setDrawnSecond(false);
                  setForm((prev) => ({
                    ...prev,
                    secondPosition: on,
                    positionTarget: on ? 2 : 1,
                    pdfPage2: on ? prev.pdfPage2 : null,
                    posX2: on ? prev.posX2 : null,
                    posY2: on ? prev.posY2 : null,
                    posWidth2: on ? prev.posWidth2 : null,
                    posHeight2: on ? prev.posHeight2 : null,
                  }));
                }}
              />
              같은 값을 다른 위치에도 적기
            </label>
            <p className="text-[11px] leading-relaxed text-[#8b8f96]">
              한 번 입력한 값이 두 칸에 같이 들어갑니다. 위치 2를 고른 뒤 PDF에서 박스를 드래그하세요.
            </p>
            {form.secondPosition && (
              <>
                <div className="flex gap-2">
                  {([1, 2] as const).map((target) => (
                    <button
                      key={target}
                      type="button"
                      onClick={() => update('positionTarget', target)}
                      className={`h-9 flex-1 rounded-lg text-sm font-semibold ${
                        form.positionTarget === target
                          ? 'bg-[#1f1f1f] text-white'
                          : 'border border-[#d8dce3] text-[#1f1f1f]'
                      }`}
                    >
                      위치 {target}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#8b8f96]">
                  {form.posX2 == null || form.pdfPage2 == null
                    ? '위치 2가 아직 없습니다.'
                    : `위치 2 · p${form.pdfPage2} · (${form.posX2}, ${form.posY2})`}
                </p>
              </>
            )}
          </div>
        )}

        <div
          className={`rounded-xl px-3 py-2 text-xs ${
            hasDrawn
              ? 'bg-[#ecfdf3] text-[#166534]'
              : 'bg-[#fff7ed] text-[#9a3412]'
          }`}
        >
          {hasDrawn
            ? `좌표 지정됨 · p${form.pdfPage} · (${form.posX}, ${form.posY}) · ${form.posWidth}×${form.posHeight}`
            : 'PDF에서 드래그해 좌표를 지정하세요.'}
          {form.array ? ' · 슬롯을 선택한 뒤 각각 드래그' : ''}
          {!form.array && form.secondPosition
            ? ` · 지금 그리는 곳: 위치 ${form.positionTarget}`
            : ''}
        </div>

        {form.array && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#1f1f1f]">슬롯</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    slots: [
                      ...prev.slots,
                      {
                        slotIndex: prev.slots.length,
                        label: `슬롯${prev.slots.length + 1}`,
                        pdfPage: prev.pdfPage,
                        posX: prev.posX,
                        posY: prev.posY,
                        posWidth: prev.posWidth,
                        posHeight: prev.posHeight,
                      },
                    ],
                  }))
                }
              >
                슬롯 추가
              </Button>
            </div>
            {form.slots.map((slot, index) => {
              const active = form.activeSlotIndex === index;
              return (
                <div
                  key={`${slot.id ?? 'new'}-${index}`}
                  className={`space-y-2 rounded-xl border p-3 ${
                    active
                      ? 'border-[#1f1f1f] bg-[#f5f6f7]'
                      : 'border-[#e8eaed]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => update('activeSlotIndex', index)}
                      className="shrink-0 rounded-md bg-[#eceef1] px-2 py-1 text-[11px] font-semibold text-[#5f6368]"
                    >
                      {active ? '선택됨' : '선택'}
                    </button>
                    <Input
                      value={slot.label}
                      onChange={(e) => {
                        const next = [...form.slots];
                        next[index] = { ...slot, label: e.target.value };
                        update('slots', next);
                      }}
                      placeholder="슬롯 라벨"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setForm((prev) => {
                          const slots = prev.slots
                            .filter((_, i) => i !== index)
                            .map((s, i) => ({ ...s, slotIndex: i }));
                          return {
                            ...prev,
                            slots,
                            activeSlotIndex: Math.min(
                              prev.activeSlotIndex,
                              Math.max(slots.length - 1, 0),
                            ),
                          };
                        })
                      }
                    >
                      삭제
                    </Button>
                  </div>
                  <p className="text-[11px] text-[#9aa0a6]">
                    p{slot.pdfPage} · ({slot.posX}, {slot.posY}) ·{' '}
                    {slot.posWidth ?? '-'}×{slot.posHeight ?? '-'}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      <div className="flex shrink-0 gap-2 border-t border-[#eceef1] px-4 py-3">
        {creating ? (
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onCancelCreate}
            disabled={saving}
          >
            취소
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => void onDelete()}
            disabled={saving}
          >
            삭제
          </Button>
        )}
        <Button
          type="button"
          className="flex-1"
          onClick={() => void handleSave()}
          disabled={saving}
        >
          {saving ? '저장 중...' : '저장'}
        </Button>
      </div>
    </div>
  );
});

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-[#5f6368]">{label}</Label>
      {children}
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e8eaed] px-3 py-2 text-sm text-[#1f1f1f]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4"
      />
      {label}
    </label>
  );
}
