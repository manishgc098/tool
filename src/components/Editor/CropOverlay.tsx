import { useRef, useState, useEffect, useCallback } from 'react';

interface Props {
  corners: [number, number][];
  onChange: (corners: [number, number][]) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function CropOverlay({ corners, onChange, onConfirm, onCancel }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);

  // Get the displayed canvas element (sibling before this overlay in DOM)
  const getCanvas = useCallback((): HTMLCanvasElement | null => {
    const overlay = overlayRef.current;
    if (!overlay) return null;
    const parent = overlay.parentElement;
    if (!parent) return null;
    return parent.querySelector('canvas');
  }, []);

  const toClient = useCallback(
    (pt: [number, number]): [number, number] => {
      const canvas = getCanvas();
      const overlay = overlayRef.current;
      if (!canvas || !overlay) return [pt[0], pt[1]];
      const cRect = canvas.getBoundingClientRect();
      const oRect = overlay.getBoundingClientRect();
      const sx = cRect.width / canvas.width;
      const sy = cRect.height / canvas.height;
      // Position relative to overlay container
      return [
        pt[0] * sx + (cRect.left - oRect.left),
        pt[1] * sy + (cRect.top - oRect.top),
      ];
    },
    [getCanvas]
  );

  const fromClient = useCallback(
    (clientX: number, clientY: number): [number, number] => {
      const canvas = getCanvas();
      if (!canvas) return [clientX, clientY];
      const cRect = canvas.getBoundingClientRect();
      const sx = canvas.width / cRect.width;
      const sy = canvas.height / cRect.height;
      return [
        Math.max(0, Math.min(canvas.width, Math.round((clientX - cRect.left) * sx))),
        Math.max(0, Math.min(canvas.height, Math.round((clientY - cRect.top) * sy))),
      ];
    },
    [getCanvas]
  );

  const handlePointerDown = (idx: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(idx);
  };

  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (dragging === null) return;
      const next = [...corners];
      next[dragging] = fromClient(e.clientX, e.clientY);
      onChange(next as [number, number][]);
    },
    [dragging, corners, fromClient, onChange]
  );

  const handlePointerUp = useCallback(() => {
    setDragging(null);
  }, []);

  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [handlePointerMove, handlePointerUp]);

  if (corners.length !== 4) return null;

  const c = corners.map(toClient);
  const path = `M ${c[0][0]} ${c[0][1]} L ${c[1][0]} ${c[1][1]} L ${c[2][0]} ${c[2][1]} L ${c[3][0]} ${c[3][1]} Z`;

  return (
    <div ref={overlayRef} className="absolute inset-0 pointer-events-none">
      <svg className="absolute inset-0 w-full h-full">
        <path d={path} fill="rgba(59,130,246,0.12)" stroke="#3b82f6" strokeWidth="2" />
        <line x1={c[0][0]} y1={c[0][1]} x2={c[2][0]} y2={c[2][1]} stroke="#3b82f6" strokeWidth="1" strokeDasharray="4 4" opacity="0.5" />
        <line x1={c[1][0]} y1={c[1][1]} x2={c[3][0]} y2={c[3][1]} stroke="#3b82f6" strokeWidth="1" strokeDasharray="4 4" opacity="0.5" />
      </svg>

      {c.map((pt, i) => (
        <div
          key={i}
          onPointerDown={handlePointerDown(i)}
          style={{
            left: pt[0] - 10,
            top: pt[1] - 10,
            width: 20,
            height: 20,
          }}
          className="absolute bg-blue-500 border-2 border-white rounded-full cursor-move z-20 pointer-events-auto shadow-md hover:bg-blue-400 transition-colors"
        />
      ))}

      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto z-20">
        <button onClick={onConfirm} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded shadow transition">Apply</button>
        <button onClick={onCancel} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-xs font-medium rounded shadow transition">Cancel</button>
      </div>
    </div>
  );
}
