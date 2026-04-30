import { useCallback } from 'react';

/** Passport aspect ≈ 1 : 1.42; reject crops outside [1.2, 1.6] */
const ASPECT_MIN = 1.2;
const ASPECT_MAX = 1.6;
/** Minimum crop area as fraction of total image area */
const MIN_AREA_RATIO = 0.4;

/** Adaptive threshold block sizes to try */
const ADAPTIVE_BLOCKS = [21, 31];
/** Constant C subtracted from mean in adaptive threshold */
const ADAPTIVE_C = 5;

export function useEdgeDetection() {
  const detectEdges = useCallback((
    canvas: HTMLCanvasElement,
    onCorners: (corners: [number, number][]) => void
  ) => {
    const MAX_SIZE = 400;
    const { width: origW, height: origH } = canvas;

    // Downsample for speed
    const scale = Math.min(1, MAX_SIZE / Math.max(origW, origH));
    const w = Math.max(1, Math.round(origW * scale));
    const h = Math.max(1, Math.round(origH * scale));

    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(canvas, 0, 0, w, h);
    const img = tctx.getImageData(0, 0, w, h);
    const data = img.data;

    // Grayscale
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    }

    // ── 1. Bilateral filter approximation ──────────────────────────────
    // True bilateral is O(d²·n) per pixel; we approximate by iterating
    // Gaussian blur + edge-weighted blending: each pass brings us closer.
    const bilateral = bilateralApprox(gray, w, h, 3);

    // ── 2. Adaptive Gaussian Threshold (primary binarization) ───────────
    let binary = adaptiveGaussianThreshold(bilateral, w, h, ADAPTIVE_BLOCKS[0], ADAPTIVE_C);

    // If too few white pixels, try a smaller block
    const whiteRatio = binary.reduce((s, v) => s + v, 0) / (w * h * 255);
    if (whiteRatio < 0.02 || whiteRatio > 0.98) {
      binary = adaptiveGaussianThreshold(bilateral, w, h, ADAPTIVE_BLOCKS[1], ADAPTIVE_C);
    }

    // If still bad, fall back to Otsu on bilateral-filtered image
    const whiteRatio2 = binary.reduce((s, v) => s + v, 0) / (w * h * 255);
    if (whiteRatio2 < 0.01 || whiteRatio2 > 0.99) {
      const otsuT = computeOtsuThreshold(bilateral, w, h);
      for (let i = 0; i < w * h; i++) {
        binary[i] = bilateral[i] < otsuT ? 255 : 0;
      }
    }

    // ── 3. Dilation: thicken edges with 3×3 structuring element ─────────
    const dilated = dilate3x3(binary, w, h);

    // ── 4. Ray-cast from center to find boundary points ────────────────
    const cx = w / 2;
    const cy = h / 2;
    const boundary: [number, number][] = [];
    const numRays = 240;
    const maxR = Math.hypot(w, h);

    for (let a = 0; a < numRays; a++) {
      const angle = (a / numRays) * 2 * Math.PI;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      for (let r = 8; r < maxR; r += 1.5) {
        const x = Math.round(cx + dx * r);
        const y = Math.round(cy + dy * r);
        if (x < 1 || x >= w - 1 || y < 1 || y >= h - 1) break;
        if (dilated[y * w + x]) {
          boundary.push([x, y]);
          break;
        }
      }
    }

    if (boundary.length < 20) {
      onCorners([[0, 0], [origW, 0], [origW, origH], [0, origH]]);
      return;
    }

    // Convex hull
    const hull = convexHull(boundary);

    // Approximate hull with quadrilateral
    const quad = approxQuad(hull, w, h);

    // Map back to original resolution
    const result: [number, number][] = quad.map(([x, y]) => [
      Math.max(0, Math.min(origW, Math.round(x / scale))),
      Math.max(0, Math.min(origH, Math.round(y / scale))),
    ]);

    const ordered = orderCorners(result);

    // ── 5. Minimum area threshold: at least 40% of source image ─────────
    const quadArea = polygonArea(ordered);
    const imageArea = origW * origH;
    if (quadArea < imageArea * MIN_AREA_RATIO) {
      onCorners([[0, 0], [origW, 0], [origW, origH], [0, origH]]);
      return;
    }

    // ── 6. Aspect ratio guard: passport ≈ 1:1.42, accept [1.2, 1.6] ───
    const topW = Math.hypot(ordered[1][0] - ordered[0][0], ordered[1][1] - ordered[0][1]);
    const leftH = Math.hypot(ordered[3][0] - ordered[0][0], ordered[3][1] - ordered[0][1]);
    const aspect = topW / leftH;
    if (aspect < ASPECT_MIN || aspect > ASPECT_MAX) {
      onCorners([[0, 0], [origW, 0], [origW, origH], [0, origH]]);
      return;
    }

    onCorners(ordered);
  }, []);

  const applyPerspectiveCrop = useCallback((
    srcCanvas: HTMLCanvasElement,
    corners: [number, number][],
    targetWidth: number,
    targetHeight: number
  ): HTMLCanvasElement => {
    const output = document.createElement('canvas');
    output.width = targetWidth;
    output.height = targetHeight;
    const outCtx = output.getContext('2d')!;

    const ordered = orderCorners(corners);
    const srcTri = ordered.flat();
    const dstTri = [0, 0, targetWidth, 0, targetWidth, targetHeight, 0, targetHeight];
    const H = computeHomography(srcTri, dstTri);

    const srcCtx = srcCanvas.getContext('2d')!;
    const srcData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    const dstData = outCtx.createImageData(targetWidth, targetHeight);

    for (let y = 0; y < targetHeight; y++) {
      for (let x = 0; x < targetWidth; x++) {
        const denom = H[6] * x + H[7] * y + H[8];
        if (Math.abs(denom) < 1e-10) continue;
        const sx = (H[0] * x + H[1] * y + H[2]) / denom;
        const sy = (H[3] * x + H[4] * y + H[5]) / denom;

        if (sx >= 0 && sx < srcCanvas.width - 1 && sy >= 0 && sy < srcCanvas.height - 1) {
          const ix = Math.floor(sx);
          const iy = Math.floor(sy);
          const fx = sx - ix;
          const fy = sy - iy;

          const i00 = (iy * srcCanvas.width + ix) * 4;
          const i10 = i00 + 4;
          const i01 = i00 + srcCanvas.width * 4;
          const i11 = i01 + 4;

          const di = (y * targetWidth + x) * 4;
          for (let c = 0; c < 4; c++) {
            const v00 = srcData.data[i00 + c];
            const v10 = srcData.data[i10 + c];
            const v01 = srcData.data[i01 + c];
            const v11 = srcData.data[i11 + c];
            dstData.data[di + c] = Math.round(
              (1 - fx) * (1 - fy) * v00 +
              fx * (1 - fy) * v10 +
              (1 - fx) * fy * v01 +
              fx * fy * v11
            );
          }
        }
      }
    }

    outCtx.putImageData(dstData, 0, 0);
    return output;
  }, []);

  return { detectEdges, applyPerspectiveCrop };
}

// ── Bilateral filter approximation ────────────────────────────────────────
/**
 * Approximates a bilateral filter by iterating:
 *   1. Gaussian blur (spatial smoothing)
 *   2. Edge-weighted blending (range weighting)
 * Multiple iterations converge toward true bilateral behavior.
 * `passes` controls quality vs speed (3 passes is a good default).
 */
function bilateralApprox(
  src: Float32Array,
  w: number,
  h: number,
  passes: number,
): Float32Array {
  let current = new Float32Array(src);
  const kernel = [1, 4, 6, 4, 1];
  const sigmaR = 30; // range sigma — pixels within this intensity diff blend

  for (let pass = 0; pass < passes; pass++) {
    // Spatial: Gaussian blur
    const blurred = new Float32Array(w * h);
    const tmpBlur = new Float32Array(w * h);

    // Horizontal
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0, wsum = 0;
        for (let k = -2; k <= 2; k++) {
          const xi = Math.min(w - 1, Math.max(0, x + k));
          const weight = kernel[k + 2];
          sum += current[y * w + xi] * weight;
          wsum += weight;
        }
        tmpBlur[y * w + x] = sum / wsum;
      }
    }
    // Vertical
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        let sum = 0, wsum = 0;
        for (let k = -2; k <= 2; k++) {
          const yi = Math.min(h - 1, Math.max(0, y + k));
          const weight = kernel[k + 2];
          sum += tmpBlur[yi * w + x] * weight;
          wsum += weight;
        }
        blurred[y * w + x] = sum / wsum;
      }
    }

    // Range: edge-weighted blend — only accept smoothed value if
    // intensity difference is small (preserves edges)
    const next = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const diff = Math.abs(current[i] - blurred[i]);
      // Gaussian range weight: exp(-diff²/(2·sigmaR²))
      const weight = Math.exp(-(diff * diff) / (2 * sigmaR * sigmaR));
      // Blend: high weight → accept blur (flat area); low → keep original (edge)
      next[i] = current[i] * (1 - weight) + blurred[i] * weight;
    }

    current = next;
  }

  return current;
}

// ── Adaptive Gaussian Threshold (pure JS) ──────────────────────────────────
/**
 * For each pixel, compute the Gaussian-weighted mean over a blockSize×blockSize
 * window. If the pixel is below (mean - C), set to 255 (foreground).
 * This handles low-contrast images where a global threshold fails.
 */
function adaptiveGaussianThreshold(
  src: Float32Array,
  w: number,
  h: number,
  blockSize: number,
  C: number,
): Uint8Array {
  const dst = new Uint8Array(w * h);
  const half = Math.floor(blockSize / 2);

  // Pre-compute Gaussian weights for the block
  const weights: number[] = [];
  let wSum = 0;
  const sigma = half / 2.5; // spread proportional to block
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      const wt = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
      weights.push(wt);
      wSum += wt;
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let wtIdx = 0;
      for (let dy = -half; dy <= half; dy++) {
        for (let dx = -half; dx <= half; dx++) {
          const yi = Math.min(h - 1, Math.max(0, y + dy));
          const xi = Math.min(w - 1, Math.max(0, x + dx));
          sum += src[yi * w + xi] * weights[wtIdx++];
        }
      }
      const localMean = sum / wSum;
      // Inverted: pixel darker than local mean → foreground (document content)
      dst[y * w + x] = src[y * w + x] < (localMean - C) ? 255 : 0;
    }
  }

  return dst;
}

// ── Dilation: 3×3 structuring element on binary map ───────────────────────
function dilate3x3(src: Uint8Array, w: number, h: number): Uint8Array {
  const dst = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (src[y * w + x]) { dst[y * w + x] = 1; continue; }
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (src[(y + dy) * w + (x + dx)]) { dst[y * w + x] = 1; dy = 2; break; }
        }
      }
    }
  }
  return dst;
}

/** Compute Otsu threshold for grayscale image data */
function computeOtsuThreshold(gray: Float32Array, w: number, h: number): number {
  const total = w * h;
  const hist = new Float64Array(256);
  for (let i = 0; i < total; i++) {
    const v = Math.min(255, Math.max(0, Math.round(gray[i])));
    hist[v]++;
  }

  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVariance = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  return threshold;
}

/** Compute area of a simple polygon given ordered vertices (shoelace formula) */
function polygonArea(pts: [number, number][]): number {
  let area = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += pts[i][0] * pts[j][1];
    area -= pts[j][0] * pts[i][1];
  }
  return Math.abs(area) / 2;
}

function convexHull(points: [number, number][]): [number, number][] {
  if (points.length < 3) return points;

  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

  const lower: [number, number][] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: [number, number][] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function approxQuad(hull: [number, number][], width: number, height: number): [number, number][] {
  if (hull.length < 4) {
    return [[0, 0], [width, 0], [width, height], [0, height]];
  }

  const center = hull.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  center[0] /= hull.length;
  center[1] /= hull.length;

  const quadrants: [number, number][] = [[0, 0], [width, 0], [width, height], [0, height]];
  const result: [number, number][] = [];

  for (const q of quadrants) {
    let best = hull[0];
    let bestScore = -Infinity;
    for (const p of hull) {
      const dx = p[0] - center[0];
      const dy = p[1] - center[1];
      const qdx = q[0] - center[0];
      const qdy = q[1] - center[1];
      const dot = dx * qdx + dy * qdy;
      const dist = Math.hypot(dx, dy);
      const score = dot + dist * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    result.push(best);
  }

  return result;
}

function orderCorners(pts: [number, number][]): [number, number][] {
  const sorted = [...pts].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const top = sorted.slice(0, 2).sort((a, b) => a[0] - b[0]);
  const bottom = sorted.slice(2).sort((a, b) => a[0] - b[0]);
  return [top[0], top[1], bottom[1], bottom[0]];
}

function computeHomography(src: number[], dst: number[]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const sx = src[i * 2], sy = src[i * 2 + 1];
    const dx = dst[i * 2], dy = dst[i * 2 + 1];
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy, -dx]);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy, -dy]);
  }

  const At = transpose(A);
  const AtA = matMul(At, A);
  let v = new Array(9).fill(0).map(() => Math.random());
  for (let iter = 0; iter < 200; iter++) {
    const vNext = matVecMul(AtA, v);
    const norm = Math.sqrt(vNext.reduce((s, x) => s + x * x, 0));
    v = vNext.map((x) => x / norm);
  }
  return v;
}

function transpose(m: number[][]): number[][] {
  const cols = m[0].length;
  const rows = m.length;
  const t: number[][] = [];
  for (let i = 0; i < cols; i++) {
    t[i] = [];
    for (let j = 0; j < rows; j++) t[i][j] = m[j][i];
  }
  return t;
}

function matMul(a: number[][], b: number[][]): number[][] {
  const result: number[][] = [];
  for (let i = 0; i < a.length; i++) {
    result[i] = [];
    for (let j = 0; j < b[0].length; j++) {
      let sum = 0;
      for (let k = 0; k < b.length; k++) sum += a[i][k] * b[k][j];
      result[i][j] = sum;
    }
  }
  return result;
}

function matVecMul(m: number[][], v: number[]): number[] {
  return m.map((row) => row.reduce((s, x, i) => s + x * v[i], 0));
}
