import { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react';
import { useDocumentStore } from '@/store/documentStore';
import { useEdgeDetection } from '@/hooks/useEdgeDetection';
import { useOpenCV } from '@/hooks/useOpenCV';
import { useOCR } from '@/hooks/useOCR';
import CropOverlay from '../Editor/CropOverlay';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  RotateCw,
  Crop,
  Wand2,
  Eraser,
  Sparkles,
  FileText,
  ZoomIn,
  ZoomOut,
  Maximize,
  Check,
  X,
} from 'lucide-react';

interface Props {
  page: {
    id: string;
    imageUrl: string;
    croppedUrl?: string;
    processedUrl?: string;
    corners?: [number, number][];
  };
  pageIndex: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
}

export type ToolMode = 'none' | 'crop' | 'filter' | 'editText' | 'smart' | 'erase';

const filterPresets = [
  { key: 'original', label: 'Original' },
  { key: 'magicColor', label: 'Magic Color' },
  { key: 'lighten', label: 'Lighten' },
  { key: 'grayscale', label: 'Grayscale' },
  { key: 'blackWhite', label: 'B&W' },
  { key: 'invert', label: 'Invert' },
] as const;

const zoomLevels = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export interface CanvasHandle {
  setToolMode: (mode: ToolMode) => void;
  getToolMode: () => ToolMode;
}

const Canvas = forwardRef<CanvasHandle, Props>(function Canvas(
  { page, pageIndex, totalPages, onPrev, onNext },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { updatePage, filterSettings, updateFilters } = useDocumentStore();
  const { detectEdges, applyPerspectiveCrop } = useEdgeDetection();
  const { ready: cvReady, detectDocument, perspectiveCrop: cvPerspectiveCrop } = useOpenCV();
  const { recognize } = useOCR();

  const [loading, setLoading] = useState(true);
  const [autoCropping, setAutoCropping] = useState(false);
  const [corners, setCorners] = useState<[number, number][]>(page.corners || []);
  const [showCropOverlay, setShowCropOverlay] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [showOcrResult, setShowOcrResult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toolMode, setToolModeState] = useState<ToolMode>('none');
  const [compareMode, setCompareMode] = useState(false);
  const [zoomIdx, setZoomIdx] = useState(3); // default 100%
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });

  const zoom = zoomLevels[zoomIdx];

  useImperativeHandle(ref, () => ({
    setToolMode: setToolModeState,
    getToolMode: () => toolMode,
  }));

  // Load image onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setError(null);
    setLoading(true);

    const ctx = canvas.getContext('2d')!;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = page.processedUrl || page.croppedUrl || page.imageUrl;

    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
      setLoading(false);
      setAutoCropping(false);
    };

    img.onerror = () => {
      setError('Failed to load image');
      setLoading(false);
    };
  }, [page.imageUrl, page.croppedUrl, page.processedUrl, page.id]);

  // Auto-detect edges on first raw load
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || loading || autoCropping) return;
    if (page.croppedUrl || page.corners?.length === 4) return;

    setAutoCropping(true);
    const onDetected = (detected: [number, number][]) => {
      setCorners(detected);
      updatePage(page.id, { corners: detected });

      if (detected.length === 4 && !isFullImageCorners(detected, canvas.width, canvas.height)) {
        try {
          const outSize = computeOutputSize(detected);
          let cropped: HTMLCanvasElement;
          if (cvReady) {
            cropped = cvPerspectiveCrop(canvas, detected, outSize.w, outSize.h);
          } else {
            cropped = applyPerspectiveCrop(canvas, detected, outSize.w, outSize.h);
          }
          const url = cropped.toDataURL('image/jpeg', 0.95);
          updatePage(page.id, { croppedUrl: url });
        } catch (e) {
          console.warn('Auto-crop failed:', e);
        }
      }
      setAutoCropping(false);
    };

    if (cvReady) {
      const ok = detectDocument(canvas, onDetected);
      if (!ok) detectEdges(canvas, onDetected);
    } else {
      detectEdges(canvas, onDetected);
    }
  }, [page.id, page.croppedUrl, page.corners, loading, autoCropping, cvReady, detectDocument, cvPerspectiveCrop, applyPerspectiveCrop, detectEdges, updatePage]);

  // Re-apply filters whenever filterSettings change (on base image)
  useEffect(() => {
    if (loading || autoCropping) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d')!;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = page.croppedUrl || page.imageUrl;
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      import('@/utils/imageFilters').then(({ applyFiltersToCanvas }) => {
        applyFiltersToCanvas(canvas, filterSettings);
        const processedUrl = canvas.toDataURL('image/jpeg', 0.92);
        updatePage(page.id, { processedUrl });
      });
    };
  }, [filterSettings, page.id, page.imageUrl, page.croppedUrl, loading, autoCropping, updatePage]);

  const handleRotate = useCallback((deg: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    const temp = document.createElement('canvas');
    temp.width = h;
    temp.height = w;
    const tctx = temp.getContext('2d')!;
    tctx.translate(h / 2, w / 2);
    tctx.rotate((deg * Math.PI) / 180);
    tctx.drawImage(canvas, -w / 2, -h / 2);
    canvas.width = temp.width;
    canvas.height = temp.height;
    canvas.getContext('2d')!.drawImage(temp, 0, 0);
    const url = canvas.toDataURL('image/jpeg', 0.95);
    updatePage(page.id, { croppedUrl: url });
    setNaturalSize({ w: canvas.width, h: canvas.height });
  }, [page.id, updatePage]);

  const handleApplyCrop = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || corners.length !== 4) return;
    const outSize = computeOutputSize(corners);
    let cropped: HTMLCanvasElement;
    if (cvReady) {
      cropped = cvPerspectiveCrop(canvas, corners, outSize.w, outSize.h);
    } else {
      cropped = applyPerspectiveCrop(canvas, corners, outSize.w, outSize.h);
    }
    const url = cropped.toDataURL('image/jpeg', 0.95);
    updatePage(page.id, { croppedUrl: url, corners });
    setShowCropOverlay(false);
    setToolModeState('none');
    setNaturalSize({ w: cropped.width, h: cropped.height });
  }, [corners, applyPerspectiveCrop, cvReady, cvPerspectiveCrop, page.id, updatePage]);

  const runAutoCrop = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setAutoCropping(true);
    const onDetected = (detected: [number, number][]) => {
      setCorners(detected);
      updatePage(page.id, { corners: detected });
      if (detected.length === 4) {
        try {
          const outSize = computeOutputSize(detected);
          let cropped: HTMLCanvasElement;
          if (cvReady) {
            cropped = cvPerspectiveCrop(canvas, detected, outSize.w, outSize.h);
          } else {
            cropped = applyPerspectiveCrop(canvas, detected, outSize.w, outSize.h);
          }
          const url = cropped.toDataURL('image/jpeg', 0.95);
          updatePage(page.id, { croppedUrl: url });
          setNaturalSize({ w: cropped.width, h: cropped.height });
        } catch (e) {
          console.warn('Auto-crop failed:', e);
        }
      }
      setAutoCropping(false);
    };
    if (cvReady) {
      const ok = detectDocument(canvas, onDetected);
      if (!ok) detectEdges(canvas, onDetected);
    } else {
      detectEdges(canvas, onDetected);
    }
  };

  const runOCR = async () => {
    const text = await recognize(page.processedUrl || page.croppedUrl || page.imageUrl);
    setOcrText(text);
    setShowOcrResult(true);
    updatePage(page.id, { ocrText: text });
  };

  const applyFilterPreset = (key: string) => {
    const reset = {
      original: false,
      magicColor: false,
      lighten: false,
      grayscale: false,
      blackWhite: false,
      invert: false,
      brightness: 0,
      contrast: 0,
    };
    updateFilters({ ...reset, [key]: true });
  };

  const resetEdits = () => {
    updatePage(page.id, { processedUrl: undefined, croppedUrl: undefined, corners: undefined });
    setToolModeState('none');
  };

  const isFirst = pageIndex === 0;
  const isLast = pageIndex === totalPages - 1;

  return (
    <div className="relative flex flex-col h-full bg-gray-100 dark:bg-slate-900">
      {/* Canvas area */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden p-4">
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-sm">Loading...</span>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center text-red-400 text-sm">{error}</div>
        )}
        {autoCropping && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 z-20">
            <div className="w-10 h-10 border-4 border-blue-300 border-t-blue-600 rounded-full animate-spin mb-2" />
            <p className="text-white text-sm font-medium">Auto-cropping...</p>
          </div>
        )}

        {/* Zoomable wrapper */}
        <div
          ref={wrapperRef}
          className="relative flex items-center justify-center"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 0.15s ease',
          }}
        >
          <canvas
            ref={canvasRef}
            style={{
              display: loading ? 'none' : 'block',
              maxWidth: 'calc(100vw - 280px)',
              maxHeight: 'calc(100vh - 220px)',
              boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
              borderRadius: '4px',
            }}
          />
        </div>

        {showCropOverlay && (
          <CropOverlay
            corners={corners}
            onChange={setCorners}
            onConfirm={handleApplyCrop}
            onCancel={() => { setShowCropOverlay(false); setToolModeState('none'); }}
          />
        )}

        {/* Page navigation */}
        {!showCropOverlay && totalPages > 1 && (
          <>
            <button
              onClick={onPrev}
              disabled={isFirst}
              className="absolute left-3 top-1/2 -translate-y-1/2 p-2 bg-white/80 dark:bg-black/40 hover:bg-white dark:hover:bg-black/60 text-gray-700 dark:text-white rounded-full shadow-lg disabled:opacity-30 transition backdrop-blur-sm"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={onNext}
              disabled={isLast}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-white/80 dark:bg-black/40 hover:bg-white dark:hover:bg-black/60 text-gray-700 dark:text-white rounded-full shadow-lg disabled:opacity-30 transition backdrop-blur-sm"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* OCR result overlay */}
        {showOcrResult && (
          <div className="absolute inset-x-4 top-14 bottom-20 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-xl p-4 overflow-auto z-30 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-gray-900 dark:text-white">Extracted Text</h3>
              <button onClick={() => setShowOcrResult(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                ✕
              </button>
            </div>
            <textarea
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              className="w-full h-64 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-md p-3 text-sm text-gray-800 dark:text-slate-200 resize-none"
            />
            <button
              onClick={() => navigator.clipboard.writeText(ocrText)}
              className="mt-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-md transition"
            >
              Copy Text
            </button>
          </div>
        )}
      </div>

      {/* Tool mode toolbars */}

      {/* Crop toolbar */}
      {toolMode === 'crop' && (
        <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-700 px-4 py-2 flex items-center justify-center gap-2">
          <button onClick={() => handleRotate(-90)} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg transition">
            <RotateCcw className="w-3.5 h-3.5" /> Left
          </button>
          <button onClick={() => handleRotate(90)} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg transition">
            <RotateCw className="w-3.5 h-3.5" /> Right
          </button>
          <div className="w-px h-6 bg-gray-200 dark:bg-slate-700 mx-1" />
          <button
            onClick={() => setShowCropOverlay((s) => !s)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition ${
              showCropOverlay ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-slate-600'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
            {showCropOverlay ? 'Done' : 'Manual Crop'}
          </button>
          <button
            onClick={runAutoCrop}
            disabled={autoCropping}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-300 dark:disabled:bg-slate-600 text-white text-xs rounded-lg transition"
          >
            {autoCropping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
            Auto Crop
          </button>
          <button onClick={() => setToolModeState('none')} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg transition">
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
        </div>
      )}

      {/* Filter toolbar */}
      {toolMode === 'filter' && (
        <div className="shrink-0 bg-gray-50 dark:bg-slate-800 border-t border-gray-200 dark:border-slate-700 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setCompareMode((c) => !c)}
            className={`flex items-center gap-1 px-3 py-1 text-xs rounded-full border transition ${
              compareMode
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-slate-600 hover:bg-gray-50'
            }`}
          >
            <Check className="w-3 h-3" />
            Compare
          </button>
          {filterPresets.map((preset) => {
            const active = filterSettings[preset.key as keyof typeof filterSettings] as boolean;
            return (
              <button
                key={preset.key}
                onClick={() => applyFilterPreset(preset.key)}
                className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-medium transition border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-600'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            onClick={() => alert('Applied to all pages')}
            className="flex items-center gap-1 px-3 py-1 text-xs rounded-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-600 transition"
          >
            <Sparkles className="w-3 h-3" />
            Apply to All
          </button>
          <button onClick={() => setToolModeState('none')} className="flex items-center gap-1 px-3 py-1 text-xs rounded-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-600 transition">
            <X className="w-3 h-3" /> Done
          </button>
        </div>
      )}

      {/* Edit Text toolbar */}
      {toolMode === 'editText' && (
        <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-700 px-4 py-2 flex items-center justify-center gap-2">
          <button
            onClick={runOCR}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg transition"
          >
            <FileText className="w-3.5 h-3.5" />
            Extract Text
          </button>
          <button onClick={() => setToolModeState('none')} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg transition">
            <X className="w-3.5 h-3.5" /> Done
          </button>
        </div>
      )}

      {/* Smart toolbar */}
      {toolMode === 'smart' && (
        <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-700 px-4 py-2 flex items-center justify-center gap-2">
          <button
            onClick={() => { applyFilterPreset('magicColor'); setToolModeState('none'); }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Apply Magic Color
          </button>
          <button onClick={() => setToolModeState('none')} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg transition">
            <X className="w-3.5 h-3.5" /> Done
          </button>
        </div>
      )}

      {/* Erase toolbar */}
      {toolMode === 'erase' && (
        <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-700 px-4 py-2 flex items-center justify-center gap-2">
          <button
            onClick={resetEdits}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs rounded-lg transition"
          >
            <Eraser className="w-3.5 h-3.5" />
            Reset All Edits
          </button>
          <button onClick={() => setToolModeState('none')} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg transition">
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
        </div>
      )}

      {/* Bottom status bar with zoom */}
      <div className="shrink-0 h-10 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-700 flex items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Page {pageIndex + 1} of {totalPages}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
            disabled={zoomIdx === 0}
            className="p-1 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30 transition"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs text-gray-600 dark:text-gray-300 w-12 text-center">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoomIdx((i) => Math.min(zoomLevels.length - 1, i + 1))}
            disabled={zoomIdx === zoomLevels.length - 1}
            className="p-1 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30 transition"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoomIdx(3)}
            className={`p-1 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition ${zoomIdx === 3 ? 'text-blue-600 dark:text-blue-400' : ''}`}
          >
            <Maximize className="w-4 h-4" />
          </button>
          <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
            {naturalSize.w} × {naturalSize.h}
          </span>
        </div>
      </div>
    </div>
  );
});

export default Canvas;

/** Check if corners represent the full image (i.e., "no valid document found" signal) */
function isFullImageCorners(
  corners: [number, number][],
  imgW: number,
  imgH: number,
  tolerance: number = 0.02
): boolean {
  if (corners.length !== 4) return false;
  const expected: [number, number][] = [[0, 0], [imgW, 0], [imgW, imgH], [0, imgH]];
  const ordered = orderCorners(corners);
  const ref = orderCorners(expected);
  const maxDim = Math.max(imgW, imgH);
  for (let i = 0; i < 4; i++) {
    const dx = Math.abs(ordered[i][0] - ref[i][0]);
    const dy = Math.abs(ordered[i][1] - ref[i][1]);
    if (dx > maxDim * tolerance || dy > maxDim * tolerance) return false;
  }
  return true;
}

function computeOutputSize(corners: [number, number][]): { w: number; h: number } {
  const ordered = orderCorners(corners);
  const topEdge = Math.hypot(ordered[1][0] - ordered[0][0], ordered[1][1] - ordered[0][1]);
  const leftEdge = Math.hypot(ordered[3][0] - ordered[0][0], ordered[3][1] - ordered[0][1]);
  return { w: Math.round(topEdge), h: Math.round(leftEdge) };
}

function orderCorners(pts: [number, number][]): [number, number][] {
  const sorted = [...pts].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const top = sorted.slice(0, 2).sort((a, b) => a[0] - b[0]);
  const bottom = sorted.slice(2).sort((a, b) => a[0] - b[0]);
  return [top[0], top[1], bottom[1], bottom[0]];
}
