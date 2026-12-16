'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Minus, Plus } from 'lucide-react';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist';

import { fetchDatasheetFileBlob } from '../api/datasheet-api';
import { ensurePdfjsWorker } from '../lib/pdfjs';
import type { DatasheetPdfRegion } from '../model/datasheet-types';

type DatasheetPdfViewerProps = {
  datasheetId: number;
  selectedLabel?: string | null;
  selectedRegion?: DatasheetPdfRegion | null;
  extraLabel?: string | null;
  extraRegion?: DatasheetPdfRegion | null;
  editMode?: boolean;
  canDraw?: boolean;
  onRegionDrawn?: (region: DatasheetPdfRegion) => void;
  onDrawBlocked?: () => void;
};

type ViewerSize = {
  width: number;
  height: number;
};

type DragState = {
  page: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;

export function DatasheetPdfViewer({
  datasheetId,
  selectedLabel,
  selectedRegion,
  extraLabel,
  extraRegion,
  editMode = false,
  canDraw = false,
  onRegionDrawn,
  onDrawBlocked,
}: DatasheetPdfViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pageCount, setPageCount] = useState(0);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [viewerSize, setViewerSize] = useState<ViewerSize>({
    width: 0,
    height: 0,
  });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [currentPage, setCurrentPage] = useState(1);
  const [drag, setDrag] = useState<DragState | null>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    const updateSize = () => {
      setViewerSize({
        width: node.clientWidth,
        height: node.clientHeight,
      });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [status]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    let wheelDelta = 0;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      wheelDelta += event.deltaY;
      if (Math.abs(wheelDelta) < 40) return;
      const direction = wheelDelta < 0 ? 1 : -1;
      wheelDelta = 0;
      setZoom((current) => stepZoom(current, direction));
    };

    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [status]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node || zoom <= MIN_ZOOM) return;
    node.scrollTop = 0;
    node.scrollLeft = 0;
  }, [zoom, currentPage]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;
    let doc: PDFDocumentProxy | null = null;

    ensurePdfjsWorker();

    fetchDatasheetFileBlob(datasheetId)
      .then(async (blob) => {
        const data = await blob.arrayBuffer();
        loadingTask = getDocument({ data });
        doc = await loadingTask.promise;
        if (cancelled) {
          await doc.cleanup();
          await loadingTask.destroy();
          return;
        }
        setPdfDoc(doc);
        setPageCount(doc.numPages);
        setCurrentPage(1);
        setZoom(MIN_ZOOM);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
      void (async () => {
        try {
          await doc?.cleanup();
        } catch {
          // ignore
        }
        try {
          await loadingTask?.destroy();
        } catch {
          // ignore
        }
      })();
    };
  }, [datasheetId]);

  useEffect(() => {
    const page = selectedRegion?.page ?? extraRegion?.page;
    if (!page || pageCount < 1) return;
    setCurrentPage(clamp(page, 1, pageCount));
  }, [selectedRegion, extraRegion, pageCount]);

  const draftRegion =
    drag == null
      ? null
      : normalizeDraftRegion(
          drag.page,
          drag.startX,
          drag.startY,
          drag.currentX,
          drag.currentY,
        );

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#e8eaed] bg-[#eceef1]">
      {status === 'loading' && <ViewerFallback label="문서를 불러오는 중..." />}
      {status === 'error' && (
        <ViewerFallback label="문서를 불러오지 못했습니다." />
      )}

      {status === 'ready' && pdfDoc && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e8eaed] bg-white px-2 py-1.5">
          {editMode ? (
            <p className="min-w-0 truncate text-xs text-[#5f6368]">
              {canDraw
                ? '드래그해 좌표를 지정하세요.'
                : '항목을 선택한 뒤 드래그하세요.'}
            </p>
          ) : (
            <span className="text-xs text-[#8b8f96]">미리보기</span>
          )}
          <div className="flex shrink-0 items-center gap-1">
            {pageCount > 1 && (
              <>
                <button
                  type="button"
                  aria-label="이전 페이지"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    setDrag(null);
                    setCurrentPage((page) => Math.max(1, page - 1));
                  }}
                  className="inline-flex h-7 items-center gap-0.5 rounded-md px-1.5 text-xs font-semibold text-[#1f1f1f] hover:bg-[#f5f6f7] disabled:opacity-40"
                >
                  <ChevronLeft className="size-4" />
                  이전
                </button>
                <span className="px-1 text-xs font-semibold text-[#5f6368] tabular-nums">
                  {currentPage} / {pageCount}
                </span>
                <button
                  type="button"
                  aria-label="다음 페이지"
                  disabled={currentPage >= pageCount}
                  onClick={() => {
                    setDrag(null);
                    setCurrentPage((page) => Math.min(pageCount, page + 1));
                  }}
                  className="inline-flex h-7 items-center gap-0.5 rounded-md px-1.5 text-xs font-semibold text-[#1f1f1f] hover:bg-[#f5f6f7] disabled:opacity-40"
                >
                  다음
                  <ChevronRight className="size-4" />
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="축소"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => setZoom((current) => stepZoom(current, -1))}
              className="inline-flex size-7 items-center justify-center rounded-md text-[#1f1f1f] hover:bg-[#f5f6f7] disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              aria-label="화면 맞춤"
              onClick={() => setZoom(MIN_ZOOM)}
              className="h-7 min-w-12 rounded-md px-1 text-xs font-semibold text-[#1f1f1f] tabular-nums hover:bg-[#f5f6f7]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              aria-label="확대"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => setZoom((current) => stepZoom(current, 1))}
              className="inline-flex size-7 items-center justify-center rounded-md text-[#1f1f1f] hover:bg-[#f5f6f7] disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      )}

      {status === 'ready' && pdfDoc && (
        <div
          ref={scrollRef}
          className={`min-h-0 flex-1 overscroll-contain [overflow-anchor:none] ${
            zoom > MIN_ZOOM ? 'overflow-auto' : 'overflow-hidden'
          }`}
        >
          {viewerSize.width > 0 && (
          <div
            className={`flex min-h-full min-w-full p-2 ${
              zoom > MIN_ZOOM
                ? 'h-max w-max items-start justify-start'
                : 'items-center justify-center'
            }`}
          >
              <PdfPage
                key={`${datasheetId}-${currentPage}-${viewerSize.width}x${viewerSize.height}`}
                pdfDoc={pdfDoc}
                pageNumber={currentPage}
                pageCount={1}
                viewerSize={viewerSize}
                zoom={zoom}
                selectedLabel={
                  selectedRegion?.page === currentPage ? selectedLabel : null
                }
                selectedRegion={
                  selectedRegion?.page === currentPage ? selectedRegion : null
                }
                extraLabel={
                  extraRegion?.page === currentPage ? extraLabel : null
                }
                extraRegion={
                  extraRegion?.page === currentPage ? extraRegion : null
                }
                draftRegion={
                  draftRegion?.page === currentPage ? draftRegion : null
                }
                editMode={editMode}
                onPointerDown={(event, pageNode) => {
                  if (!editMode) return;
                  if (!canDraw) {
                    onDrawBlocked?.();
                    return;
                  }
                  const point = percentPoint(event, pageNode);
                  setDrag({
                    page: currentPage,
                    startX: point.x,
                    startY: point.y,
                    currentX: point.x,
                    currentY: point.y,
                  });
                }}
                onPointerMove={(event, pageNode) => {
                  if (!drag || drag.page !== currentPage) return;
                  const point = percentPoint(event, pageNode);
                  setDrag((prev) =>
                    prev
                      ? {
                          ...prev,
                          currentX: point.x,
                          currentY: point.y,
                        }
                      : prev,
                  );
                }}
                onPointerUp={() => {
                  if (!drag || drag.page !== currentPage) return;
                  const region = normalizeDraftRegion(
                    drag.page,
                    drag.startX,
                    drag.startY,
                    drag.currentX,
                    drag.currentY,
                  );
                  setDrag(null);
                  if (region.width < 0.3 || region.height < 0.3) return;
                  onRegionDrawn?.(region);
                }}
                pageRef={() => {}}
              />
          </div>
          )}
        </div>
      )}
    </div>
  );
}

function percentPoint(
  event: React.PointerEvent<HTMLDivElement>,
  pageNode: HTMLDivElement,
) {
  const rect = pageNode.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;
  return {
    x: clamp(x, 0, 100),
    y: clamp(y, 0, 100),
  };
}

function normalizeDraftRegion(
  page: number,
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
): DatasheetPdfRegion {
  const x = Math.min(startX, currentX);
  const y = Math.min(startY, currentY);
  const width = Math.abs(currentX - startX);
  const height = Math.abs(currentY - startY);
  return { page, x, y, width, height };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function stepZoom(current: number, direction: 1 | -1) {
  const next = Math.round((current + direction * ZOOM_STEP) * 100) / 100;
  return clamp(next, MIN_ZOOM, MAX_ZOOM);
}

function PdfPage({
  pdfDoc,
  pageNumber,
  pageCount,
  viewerSize,
  zoom,
  selectedLabel,
  selectedRegion,
  extraLabel,
  extraRegion,
  draftRegion,
  editMode,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  pageRef,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  pageCount: number;
  viewerSize: ViewerSize;
  zoom: number;
  selectedLabel?: string | null;
  selectedRegion: DatasheetPdfRegion | null;
  extraLabel?: string | null;
  extraRegion: DatasheetPdfRegion | null;
  draftRegion: DatasheetPdfRegion | null;
  editMode: boolean;
  onPointerDown: (
    event: React.PointerEvent<HTMLDivElement>,
    pageNode: HTMLDivElement,
  ) => void;
  onPointerMove: (
    event: React.PointerEvent<HTMLDivElement>,
    pageNode: HTMLDivElement,
  ) => void;
  onPointerUp: () => void;
  pageRef: (node: HTMLDivElement | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const localRef = useRef<HTMLDivElement | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function renderPage() {
      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const padding = 16;
      const gap = pageCount > 1 ? 8 * (pageCount - 1) : 0;
      const availableWidth = Math.max(viewerSize.width - padding, 1);
      const availableHeight = Math.max(
        (viewerSize.height - padding - gap) / pageCount,
        1,
      );

      const baseViewport = page.getViewport({ scale: 1 });
      const fitScale = Math.min(
        availableWidth / baseViewport.width,
        availableHeight / baseViewport.height,
      );
      const displayScale = fitScale * zoom;
      const longest = Math.max(baseViewport.width, baseViewport.height);
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        2,
        4096 / Math.max(longest * displayScale, 1),
      );
      const viewport = page.getViewport({ scale: displayScale * dpr });
      const displayWidth = viewport.width / dpr;
      const displayHeight = viewport.height / dpr;
      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${displayWidth}px`;
      canvas.style.height = `${displayHeight}px`;
      context.clearRect(0, 0, canvas.width, canvas.height);

      renderTask = page.render({
        canvas,
        viewport,
      });
      try {
        await renderTask.promise;
      } catch {
        return;
      }

      if (!cancelled) setRendered(true);
    }

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, pageCount, viewerSize.height, viewerSize.width, zoom]);

  return (
    <div
      ref={(node) => {
        localRef.current = node;
        pageRef(node);
      }}
      className={`relative shrink-0 overflow-hidden rounded-xl bg-white shadow-sm ${
        editMode ? 'cursor-crosshair touch-none' : ''
      }`}
      onPointerDown={(event) => {
        if (!localRef.current) return;
        localRef.current.setPointerCapture(event.pointerId);
        onPointerDown(event, localRef.current);
      }}
      onPointerMove={(event) => {
        if (!localRef.current) return;
        onPointerMove(event, localRef.current);
      }}
      onPointerUp={() => onPointerUp()}
      onPointerCancel={() => onPointerUp()}
    >
      <canvas ref={canvasRef} className="pointer-events-none block" />
      {rendered && extraRegion && (
        <div
          className="pointer-events-none absolute rounded-sm border-2 border-[#d97706] bg-[#d97706]/10"
          style={{
            left: `${extraRegion.x}%`,
            top: `${extraRegion.y}%`,
            width: `${extraRegion.width}%`,
            height: `${extraRegion.height}%`,
          }}
        >
          {extraLabel && (
            <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-[#d97706] px-2 py-0.5 text-[11px] font-semibold text-white">
              {extraLabel}
            </span>
          )}
        </div>
      )}
      {rendered && selectedRegion && (
        <div
          className="pointer-events-none absolute rounded-sm border-2 border-[#2563eb] bg-[#2563eb]/15 transition-all duration-300"
          style={{
            left: `${selectedRegion.x}%`,
            top: `${selectedRegion.y}%`,
            width: `${selectedRegion.width}%`,
            height: `${selectedRegion.height}%`,
          }}
        >
          {selectedLabel && (
            <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-[#2563eb] px-2 py-0.5 text-[11px] font-semibold text-white">
              {selectedLabel}
            </span>
          )}
        </div>
      )}
      {rendered && draftRegion && (
        <div
          className="pointer-events-none absolute rounded-sm border-2 border-dashed border-[#16a34a] bg-[#16a34a]/20"
          style={{
            left: `${draftRegion.x}%`,
            top: `${draftRegion.y}%`,
            width: `${draftRegion.width}%`,
            height: `${draftRegion.height}%`,
          }}
        />
      )}
    </div>
  );
}

function ViewerFallback({ label }: { label: string }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
      <FileText className="size-10 text-[#9aa0a6]" aria-hidden />
      <p className="text-sm text-[#8b8f96]">{label}</p>
    </div>
  );
}
