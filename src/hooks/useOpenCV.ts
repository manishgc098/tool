import { useCallback, useEffect, useState } from 'react';
import { detectPassport, perspectiveCrop } from '@/utils/visionEngine';

declare global {
  interface Window {
    cv: any;
    cvReady?: boolean;
  }
}

export function useOpenCV() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const check = () => {
      if (window.cv && window.cv.imread) {
        setReady(true);
        return true;
      }
      return false;
    };
    if (!check()) {
      const id = setInterval(() => {
        if (check()) clearInterval(id);
      }, 300);
      return () => clearInterval(id);
    }
  }, []);

  const detectDocument = useCallback((
    canvas: HTMLCanvasElement,
    onCorners: (corners: [number, number][]) => void
  ) => {
    if (!ready || !window.cv) {
      return false;
    }
    const result = detectPassport(canvas);
    onCorners(result.corners);
    return result.found;
  }, [ready]);

  const perspectiveCropCanvas = useCallback((
    canvas: HTMLCanvasElement,
    corners: [number, number][],
    targetWidth: number,
    targetHeight: number
  ): HTMLCanvasElement => {
    if (!ready || !window.cv) {
      throw new Error('OpenCV not ready');
    }
    return perspectiveCrop(canvas, corners, targetWidth, targetHeight);
  }, [ready]);

  return { ready, detectDocument, perspectiveCrop: perspectiveCropCanvas };
}
