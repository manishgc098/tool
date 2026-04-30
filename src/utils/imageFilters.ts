export function applyFiltersToCanvas(
  canvas: HTMLCanvasElement,
  settings: { brightness: number; contrast: number; grayscale: boolean; magicColor: boolean; invert: boolean; blackWhite: boolean; original: boolean; lighten: boolean }
) {
  const ctx = canvas.getContext('2d')!;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const len = data.length;

  if (settings.original) {
    return;
  }

  const brightness = settings.brightness;
  const contrast = settings.contrast;
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));

  if (settings.magicColor && !settings.grayscale && !settings.blackWhite) {
    applyMagicColor(data, canvas.width, canvas.height);
  }

  for (let i = 0; i < len; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (settings.invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    if (settings.grayscale) {
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      r = g = b = avg;
    }

    if (settings.blackWhite) {
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      const bw = avg > 128 ? 255 : 0;
      r = g = b = bw;
    }

    if (settings.lighten) {
      r = Math.min(255, r * 1.15 + 25);
      g = Math.min(255, g * 1.15 + 25);
      b = Math.min(255, b * 1.15 + 25);
    }

    r = factor * (r - 128) + 128;
    g = factor * (g - 128) + 128;
    b = factor * (b - 128) + 128;

    r += brightness;
    g += brightness;
    b += brightness;

    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }

  ctx.putImageData(imageData, 0, 0);
}

function applyMagicColor(data: Uint8ClampedArray, width: number, height: number) {
  const len = data.length;
  const pixelCount = width * height;

  // Gray-world white balance
  let sumR = 0, sumG = 0, sumB = 0;
  for (let i = 0; i < len; i += 4) {
    sumR += data[i];
    sumG += data[i + 1];
    sumB += data[i + 2];
  }
  const avgR = sumR / pixelCount;
  const avgG = sumG / pixelCount;
  const avgB = sumB / pixelCount;
  const avgGray = (avgR + avgG + avgB) / 3;
  const kr = avgGray / Math.max(avgR, 1);
  const kg = avgGray / Math.max(avgG, 1);
  const kb = avgGray / Math.max(avgB, 1);

  // Cap white balance so we don't over-saturate
  const maxWB = 2.0;
  const wbKr = Math.min(maxWB, Math.max(0.5, kr));
  const wbKg = Math.min(maxWB, Math.max(0.5, kg));
  const wbKb = Math.min(maxWB, Math.max(0.5, kb));

  for (let i = 0; i < len; i += 4) {
    let r = data[i] * wbKr;
    let g = data[i + 1] * wbKg;
    let b = data[i + 2] * wbKb;

    // Gentle contrast boost
    r = ((r - 128) * 1.15) + 128;
    g = ((g - 128) * 1.15) + 128;
    b = ((b - 128) * 1.15) + 128;

    // Background whitening: push bright gray to white
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum > 210 && r > 200 && g > 200 && b > 200) {
      r = g = b = 255;
    } else if (lum > 170 && r > 160 && g > 160 && b > 160) {
      // Lighten light grays toward white
      const push = 1.2;
      r = Math.min(255, r * push);
      g = Math.min(255, g * push);
      b = Math.min(255, b * push);
    }

    // Boost saturation slightly for text clarity (only on midtones)
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max > 80 && max < 230 && (max - min) / Math.max(max, 1) < 0.25) {
      const boost = 1.08;
      const avg = (r + g + b) / 3;
      r = avg + (r - avg) * boost;
      g = avg + (g - avg) * boost;
      b = avg + (b - avg) * boost;
    }

    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }
}
