/**
 * visionEngine.ts — OpenCV-based document detection pipeline
 *
 * Handles low-contrast white-on-white documents:
 *   1. Convert RGBA → RGB → HSV, isolate Saturation (S) channel
 *   2. Bilateral filter (edge-preserving denoise) on S channel
 *   3. Morphological opening (5×5) to remove noise / bridge gaps
 *   4. Adaptive Gaussian Threshold (primary) — handles low contrast
 *   5. Manish Guard: if adaptive fails → Canny; if S too weak → Adaptive Mean
 *   6. Contour finding → approxPolyDP → aspect + area validation
 *   7. Coordinate re-scaling from preview to original resolution
 */

declare global {
  interface Window {
    cv: any;
  }
}

// ── Public types ──────────────────────────────────────────────────────────

export interface DetectionResult {
  /** Ordered corners: TL, TR, BR, BL — in original-image coordinates */
  corners: [number, number][];
  /** true when a valid 4-corner document was found */
  found: boolean;
}

// ── Tunables ──────────────────────────────────────────────────────────────

const PREVIEW_MAX = 500;

/** Passport aspect ≈ 1 : 1.42; reject crops outside [1.2, 1.6] */
const ASPECT_MIN = 1.2;
const ASPECT_MAX = 1.6;

/** Minimum crop area as fraction of total image area */
const MIN_AREA_RATIO = 0.4;

/** Contour approximation epsilon = epsilonFactor * perimeter */
const APPROX_EPSILON_FACTOR = 0.02;

/** Dilation kernel size — thicken edges so contours don't leak */
const DILATE_KERNEL = 3;

/** Morphological opening kernel size */
const MORPH_KERNEL = 5;

// ── Bilateral filter parameters ───────────────────────────────────────────
/** Neighborhood diameter (≤0 means computed from sigmaSpace) */
const BILATERAL_D = 9;
/** Color-space sigma — pixels within this range influence each other */
const BILATERAL_SIGMA_COLOR = 75;
/** Coordinate-space sigma — pixels beyond this distance have less influence */
const BILATERAL_SIGMA_SPACE = 75;

// ── Adaptive threshold parameters ─────────────────────────────────────────
/** Adaptive Gaussian threshold block size (must be odd) */
const ADAPTIVE_GAUSSIAN_BLOCK = 21;
/** Constant C subtracted from the weighted mean in adaptive threshold */
const ADAPTIVE_C = 5;

// ── Canny fallback thresholds ──────────────────────────────────────────────
const CANNY_LOW = 50;
const CANNY_HIGH = 150;

// ── Manish Guard ──────────────────────────────────────────────────────────
/** If S-channel mean < this, saturation is too weak for Canny to help */
const SATURATION_WEAKNESS_THRESHOLD = 25;
/** Adaptive Mean block sizes to try (Manish Guard fallback) */
const ADAPTIVE_MEAN_BLOCKS = [31, 21];

// ── Main detection function ───────────────────────────────────────────────

export function detectPassport(canvas: HTMLCanvasElement): DetectionResult {
  const cv = window.cv;
  if (!cv || !cv.imread) {
    return fullPageFallback(canvas.width, canvas.height);
  }

  const origW = canvas.width;
  const origH = canvas.height;

  // ── 1. Downscale to preview for speed ────────────────────────────────
  const previewScale = Math.min(1, PREVIEW_MAX / Math.max(origW, origH));
  const pw = Math.max(1, Math.round(origW * previewScale));
  const ph = Math.max(1, Math.round(origH * previewScale));
  const preview = downscaleCanvas(canvas, pw, ph);

  // Allocate all Mats up front so cleanup() can always reach them
  let src: any = null;
  let rgb: any = null;
  let hsv: any = null;
  let hsvChannels: any = null;
  let satChannel: any = null;
  let bilateral: any = null;
  let opened: any = null;
  let edges: any = null;
  let dilated: any = null;
  let contours: any = null;
  let hierarchy: any = null;

  try {
    src = cv.imread(preview);

    // ── 2. Color-space shift: RGBA → RGB → HSV ──────────────────────────
    rgb = new cv.Mat();
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);

    hsv = new cv.Mat();
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);

    // ── 3. Extract Saturation channel ───────────────────────────────────
    hsvChannels = new cv.MatVector();
    cv.split(hsv, hsvChannels);
    // S is index 1 in OpenCV HSV: H=0, S=1, V=2
    satChannel = hsvChannels.get(1).clone();

    // ── 4. Bilateral filter: edge-preserving denoise ─────────────────────
    // Smooths flat regions (background noise) while keeping passport
    // border edges sharp — critical for low-contrast white-on-white.
    bilateral = new cv.Mat();
    cv.bilateralFilter(
      satChannel, bilateral,
      BILATERAL_D, BILATERAL_SIGMA_COLOR, BILATERAL_SIGMA_SPACE,
      cv.BORDER_DEFAULT,
    );

    // ── 5. Morphological opening (5×5) — remove noise, bridge gaps ──────
    opened = new cv.Mat();
    const morphKernel = cv.Mat.ones(MORPH_KERNEL, MORPH_KERNEL, cv.CV_8U);
    cv.morphologyEx(bilateral, opened, cv.MORPH_OPEN, morphKernel);
    morphKernel.delete();

    // ── 6. Binarization — try strategies in priority order ───────────────
    //   Primary: Adaptive Gaussian Threshold (best for low contrast)
    //   Fallback: Canny edges (when S channel is strong)
    //   Manish Guard: Adaptive Mean Threshold with large blocks (when S is weak)
    edges = new cv.Mat();
    const satStrength = channelMean(opened);
    let usedStrategy = 'adaptive-gaussian';

    // 6a. Primary — Adaptive Gaussian Threshold
    try {
      cv.adaptiveThreshold(
        opened, edges, 255,
        cv.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv.THRESH_BINARY_INV, // document content → white on black
        ADAPTIVE_GAUSSIAN_BLOCK,
        ADAPTIVE_C,
      );
    } catch {
      usedStrategy = '';
    }

    // 6b. If adaptive Gaussian produced nothing useful, try Canny
    if (!usedStrategy || countNonZero(edges) < src.cols * src.rows * 0.01) {
      if (satStrength >= SATURATION_WEAKNESS_THRESHOLD) {
        // S channel is strong enough → Canny can find real edges
        cv.Canny(opened, edges, CANNY_LOW, CANNY_HIGH);
        usedStrategy = 'canny';
      } else {
        // 6c. Manish Guard: S too weak → Adaptive Mean with large blocks
        usedStrategy = '';
        for (const blockSize of ADAPTIVE_MEAN_BLOCKS) {
          try {
            cv.adaptiveThreshold(
              opened, edges, 255,
              cv.ADAPTIVE_THRESH_MEAN_C,
              cv.THRESH_BINARY_INV,
              blockSize,
              ADAPTIVE_C,
            );
            usedStrategy = `adaptive-mean-${blockSize}`;
            break;
          } catch {
            // continue to next block size
          }
        }
        if (!usedStrategy) {
          // Last resort: OTSU on S channel
          cv.threshold(opened, edges, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
          usedStrategy = 'otsu-fallback';
        }
      }
    }

    console.info(
      `[visionEngine] S-strength=${satStrength.toFixed(1)} strategy=${usedStrategy}`
    );

    // ── 7. Dilation: thicken edges so contour finder won't leak ──────────
    dilated = new cv.Mat();
    const dilateKernel = cv.Mat.ones(DILATE_KERNEL, DILATE_KERNEL, cv.CV_8U);
    cv.dilate(edges, dilated, dilateKernel, new cv.Point(-1, -1), 1);
    dilateKernel.delete();

    // ── 8. Find contours ────────────────────────────────────────────────
    contours = new cv.MatVector();
    hierarchy = new cv.Mat();
    cv.findContours(dilated, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const srcArea = src.cols * src.rows;
    let bestContour: any = null;
    let bestArea = 0;

    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);

      // ── Area gate: at least 40% of image ──────────────────────────────
      if (area < srcArea * MIN_AREA_RATIO) continue;

      // ── Approximate with polygon, keep only 4-corner results ──────────
      const peri = cv.arcLength(cnt, true);
      const approx = new cv.Mat();
      cv.approxPolyDP(cnt, approx, APPROX_EPSILON_FACTOR * peri, true);

      if (approx.rows !== 4) {
        approx.delete();
        continue;
      }

      // ── Aspect ratio guard: passport ≈ 1 : 1.42 → accept [1.2, 1.6] ─
      const pts = matToPoints(approx);
      const ordered = orderCorners(pts);
      const topW = edgeLength(ordered[0], ordered[1]);
      const leftH = edgeLength(ordered[0], ordered[3]);
      const aspect = topW / leftH;

      if (aspect < ASPECT_MIN || aspect > ASPECT_MAX) {
        approx.delete();
        continue;
      }

      if (area > bestArea) {
        if (bestContour) bestContour.delete();
        bestArea = area;
        bestContour = approx;
      } else {
        approx.delete();
      }
    }

    // ── 9. Build result ─────────────────────────────────────────────────
    if (bestContour) {
      const ratio = origW / pw;
      const corners = matToPoints(bestContour).map(([x, y]): [number, number] => [
        clamp(Math.round(x * ratio), 0, origW),
        clamp(Math.round(y * ratio), 0, origH),
      ]);
      bestContour.delete();
      cleanup();
      return { corners: orderCorners(corners), found: true };
    }

    // No valid passport detected — fall back to full page
    cleanup();
    return fullPageFallback(origW, origH);
  } catch (e) {
    console.error('[visionEngine] detection error:', e);
    cleanup();
    return fullPageFallback(origW, origH);
  }

  function cleanup() {
    const mats = [src, rgb, hsv, satChannel, bilateral, opened, edges, dilated];
    for (const m of mats) { if (m && !m.isDeleted()) m.delete(); }
    if (hsvChannels && !hsvChannels.isDeleted()) hsvChannels.delete();
    if (contours && !contours.isDeleted()) contours.delete();
    if (hierarchy && !hierarchy.isDeleted()) hierarchy.delete();
  }
}

// ── Perspective crop (delegated from hook) ────────────────────────────────

export function perspectiveCrop(
  canvas: HTMLCanvasElement,
  corners: [number, number][],
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement {
  const cv = window.cv;
  if (!cv || !cv.imread) throw new Error('OpenCV not ready');

  const src = cv.imread(canvas);
  const ordered = orderCorners(corners);
  const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, ordered.flat());
  const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0, 0, targetWidth, 0, targetWidth, targetHeight, 0, targetHeight,
  ]);
  const M = cv.getPerspectiveTransform(srcTri, dstTri);
  const dst = new cv.Mat();
  cv.warpPerspective(
    src, dst, M, new cv.Size(targetWidth, targetHeight),
    cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(),
  );

  const output = document.createElement('canvas');
  output.width = targetWidth;
  output.height = targetHeight;
  cv.imshow(output, dst);

  src.delete(); srcTri.delete(); dstTri.delete(); M.delete(); dst.delete();
  return output;
}

// ── Helpers ───────────────────────────────────────────────────────────────

/** Count non-zero pixels in a single-channel Mat */
function countNonZero(mat: any): number {
  try {
    return window.cv.countNonZero(mat);
  } catch {
    // Fallback: approximate by sampling
    let count = 0;
    const step = Math.max(1, Math.floor(mat.rows / 50));
    for (let y = 0; y < mat.rows; y += step) {
      for (let x = 0; x < mat.cols; x += step) {
        if (mat.ucharAt(y, x) > 0) count++;
      }
    }
    // Scale up from sample to full
    const sampled = Math.ceil(mat.rows / step) * Math.ceil(mat.cols / step);
    return Math.round(count * (mat.rows * mat.cols) / Math.max(1, sampled));
  }
}

/** Compute mean pixel value of a single-channel Mat */
function channelMean(mat: any): number {
  try {
    const meanVal = window.cv.mean(mat);
    return meanVal[0] || 0;
  } catch {
    const step = Math.max(1, Math.floor(mat.rows / 20));
    let sum = 0;
    let count = 0;
    for (let y = 0; y < mat.rows; y += step) {
      for (let x = 0; x < mat.cols; x += step) {
        sum += mat.ucharAt(y, x);
        count++;
      }
    }
    return count > 0 ? sum / count : 0;
  }
}

function fullPageFallback(w: number, h: number): DetectionResult {
  return {
    corners: [[0, 0], [w, 0], [w, h], [0, h]],
    found: false,
  };
}

function downscaleCanvas(
  src: HTMLCanvasElement,
  w: number,
  h: number,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0, w, h);
  return c;
}

function matToPoints(mat: any): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < mat.rows; i++) {
    pts.push([mat.data32S[i * 2], mat.data32S[i * 2 + 1]]);
  }
  return pts;
}

function edgeLength(a: [number, number], b: [number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function orderCorners(pts: [number, number][]): [number, number][] {
  const sorted = [...pts].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const top = sorted.slice(0, 2).sort((a, b) => a[0] - b[0]);
  const bottom = sorted.slice(2).sort((a, b) => a[0] - b[0]);
  return [top[0], top[1], bottom[1], bottom[0]];
}
