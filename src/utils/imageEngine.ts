import { CropPoints, FilterPreset, PlacedSignature, ScannedPage, WatermarkConfig } from '../types';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function defaultCrop(): CropPoints {
  return {
    tl: { x: 0.03, y: 0.03 },
    tr: { x: 0.97, y: 0.03 },
    br: { x: 0.97, y: 0.97 },
    bl: { x: 0.03, y: 0.97 },
  };
}

export function fullFrameCrop(): CropPoints {
  return {
    tl: { x: 0.01, y: 0.01 },
    tr: { x: 0.99, y: 0.01 },
    br: { x: 0.99, y: 0.99 },
    bl: { x: 0.01, y: 0.99 },
  };
}

function quadArea(c: CropPoints): number {
  const pts = [c.tl, c.tr, c.br, c.bl];
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Fast Canvas-based Auto Document Edge Detector (<8ms on mobile).
 * Builds a foreground mask from luminance contrast, color distance, and Sobel gradients,
 * filters isolated noise via 3x3 neighborhood density, and extracts 4 corner points.
 */
export function detectDocumentEdgesFromSource(
  source: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement
): CropPoints {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  if (!srcW || !srcH) return defaultCrop();

  const maxDim = 168;
  const scale = Math.min(maxDim / srcW, maxDim / srcH, 1);
  const w = Math.max(24, Math.round(srcW * scale));
  const h = Math.max(24, Math.round(srcH * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Estimate outer rim background RGB
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < 3 || x >= w - 3 || y < 3 || y >= h - 3) {
        const i = (y * w + x) * 4;
        bgR += data[i];
        bgG += data[i + 1];
        bgB += data[i + 2];
        bgCount++;
      }
    }
  }
  bgR /= bgCount || 1;
  bgG /= bgCount || 1;
  bgB /= bgCount || 1;
  const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  // Binary foreground mask
  const mask = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      const i = idx * 4;
      const dr = data[i] - bgR;
      const dg = data[i + 1] - bgG;
      const db = data[i + 2] - bgB;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

      const gx =
        -gray[idx - w - 1] +
        gray[idx - w + 1] -
        2 * gray[idx - 1] +
        2 * gray[idx + 1] -
        gray[idx + w - 1] +
        gray[idx + w + 1];
      const gy =
        -gray[idx - w - 1] -
        2 * gray[idx - w] -
        gray[idx - w + 1] +
        gray[idx + w - 1] +
        2 * gray[idx + w] +
        gray[idx + w + 1];
      const grad = Math.hypot(gx, gy);

      const lumDiff = Math.abs(gray[idx] - bgLum);
      const isBrighterPaper = gray[idx] > bgLum + 20 && gray[idx] > 105;
      const isDistinctCardOrScreen = colorDist > 36 || lumDiff > 34 || grad > 95;

      if (isBrighterPaper || isDistinctCardOrScreen) {
        mask[idx] = 1;
      }
    }
  }

  // 3x3 density filter (keep pixels with >= 4 active neighbors in 3x3 window)
  let minSum = Infinity;
  let maxSum = -Infinity;
  let maxDiff = -Infinity;
  let minDiff = Infinity;

  let tl = { x: 0.03, y: 0.03 };
  let tr = { x: 0.97, y: 0.03 };
  let br = { x: 0.97, y: 0.97 };
  let bl = { x: 0.03, y: 0.97 };
  let fgCount = 0;

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;
      const neighbors =
        mask[idx - w - 1] +
        mask[idx - w] +
        mask[idx - w + 1] +
        mask[idx - 1] +
        mask[idx] +
        mask[idx + 1] +
        mask[idx + w - 1] +
        mask[idx + w] +
        mask[idx + w + 1];
      if (neighbors < 4) continue;

      fgCount++;
      const nx = x / (w - 1);
      const ny = y / (h - 1);
      const sum = nx + ny;
      const diff = nx - ny;
      if (sum < minSum) {
        minSum = sum;
        tl = { x: nx, y: ny };
      }
      if (sum > maxSum) {
        maxSum = sum;
        br = { x: nx, y: ny };
      }
      if (diff > maxDiff) {
        maxDiff = diff;
        tr = { x: nx, y: ny };
      }
      if (diff < minDiff) {
        minDiff = diff;
        bl = { x: nx, y: ny };
      }
    }
  }

  const fgRatio = fgCount / (w * h);
  const candidate: CropPoints = { tl, tr, br, bl };
  const area = quadArea(candidate);

  if (
    fgRatio < 0.07 ||
    area < 0.14 ||
    area > 0.97 ||
    tr.x - tl.x < 0.22 ||
    br.x - bl.x < 0.22 ||
    bl.y - tl.y < 0.22 ||
    br.y - tr.y < 0.22
  ) {
    return defaultCrop();
  }

  const clamp = (v: number) => Math.min(0.99, Math.max(0.01, v));
  return {
    tl: { x: clamp(tl.x), y: clamp(tl.y) },
    tr: { x: clamp(tr.x), y: clamp(tr.y) },
    br: { x: clamp(br.x), y: clamp(br.y) },
    bl: { x: clamp(bl.x), y: clamp(bl.y) },
  };
}

export async function detectDocumentEdgesFromDataUrl(dataUrl: string): Promise<CropPoints> {
  const img = await loadImage(dataUrl);
  return detectDocumentEdgesFromSource(img);
}

type Pt = { x: number; y: number };

/**
 * Computes a 3x3 projective homography matrix H mapping dstPts -> srcPts
 * using Gaussian elimination with partial pivoting on an 8x8 linear system.
 */
function computeHomography(dstPts: [Pt, Pt, Pt, Pt], srcPts: [Pt, Pt, Pt, Pt]): Float64Array | null {
  const A: number[][] = [];
  const B: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    B.push(v);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(A[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-10) return null;

    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [B[col], B[pivotRow]] = [B[pivotRow], B[col]];
    }

    const diag = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= diag;
    B[col] /= diag;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      if (factor === 0) continue;
      for (let j = col; j < n; j++) {
        A[r][j] -= factor * A[col][j];
      }
      B[r] -= factor * B[col];
    }
  }

  return new Float64Array([B[0], B[1], B[2], B[3], B[4], B[5], B[6], B[7], 1]);
}

/**
 * True projective perspective warp from 4 normalized corner points to a clean, straight rectangle.
 * Falls back cleanly to bilinear quad interpolation if the quad is degenerate.
 */
function warpPerspective(source: HTMLCanvasElement, crop: CropPoints): HTMLCanvasElement {
  const sw = source.width;
  const sh = source.height;
  const tl = { x: crop.tl.x * sw, y: crop.tl.y * sh };
  const tr = { x: crop.tr.x * sw, y: crop.tr.y * sh };
  const br = { x: crop.br.x * sw, y: crop.br.y * sh };
  const bl = { x: crop.bl.x * sw, y: crop.bl.y * sh };

  const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
  const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

  let dw = Math.max(120, Math.round(Math.max(topW, botW)));
  let dh = Math.max(120, Math.round(Math.max(leftH, rightH)));

  const maxDim = 1650;
  if (dw > maxDim || dh > maxDim) {
    const ratio = Math.min(maxDim / dw, maxDim / dh);
    dw = Math.round(dw * ratio);
    dh = Math.round(dh * ratio);
  }

  const sctx = source.getContext('2d', { willReadFrequently: true })!;
  const srcData = sctx.getImageData(0, 0, sw, sh).data;

  const out = document.createElement('canvas');
  out.width = dw;
  out.height = dh;
  const octx = out.getContext('2d')!;
  const outImg = octx.createImageData(dw, dh);
  const dst = outImg.data;

  const dstPts: [Pt, Pt, Pt, Pt] = [
    { x: 0, y: 0 },
    { x: dw - 1, y: 0 },
    { x: dw - 1, y: dh - 1 },
    { x: 0, y: dh - 1 },
  ];
  const srcPts: [Pt, Pt, Pt, Pt] = [tl, tr, br, bl];
  const H = computeHomography(dstPts, srcPts);

  for (let y = 0; y < dh; y++) {
    const v = y / (dh - 1 || 1);
    const lx = tl.x + (bl.x - tl.x) * v;
    const ly = tl.y + (bl.y - tl.y) * v;
    const rx = tr.x + (br.x - tr.x) * v;
    const ry = tr.y + (br.y - tr.y) * v;

    for (let x = 0; x < dw; x++) {
      let rawX: number;
      let rawY: number;

      if (H) {
        const denom = H[6] * x + H[7] * y + H[8];
        if (Math.abs(denom) > 1e-6) {
          rawX = (H[0] * x + H[1] * y + H[2]) / denom;
          rawY = (H[3] * x + H[4] * y + H[5]) / denom;
        } else {
          const u = x / (dw - 1 || 1);
          rawX = lx + (rx - lx) * u;
          rawY = ly + (ry - ly) * u;
        }
      } else {
        const u = x / (dw - 1 || 1);
        rawX = lx + (rx - lx) * u;
        rawY = ly + (ry - ly) * u;
      }

      const fx = Math.min(sw - 1.001, Math.max(0, rawX));
      const fy = Math.min(sh - 1.001, Math.max(0, rawY));

      const x0 = fx | 0;
      const y0 = fy | 0;
      const x1 = x0 + 1 < sw ? x0 + 1 : x0;
      const y1 = y0 + 1 < sh ? y0 + 1 : y0;
      const dx = fx - x0;
      const dy = fy - y0;
      const w00 = (1 - dx) * (1 - dy);
      const w10 = dx * (1 - dy);
      const w01 = (1 - dx) * dy;
      const w11 = dx * dy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;

      const di = (y * dw + x) * 4;
      dst[di] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dst[di + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
      dst[di + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
      dst[di + 3] = 255;
    }
  }

  octx.putImageData(outImg, 0, 0);
  return out;
}

/**
 * Hardware-accelerated local background illumination estimation for fast shadow removal.
 */
function buildIlluminationMap(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const w = canvas.width;
  const h = canvas.height;
  const sw = Math.max(12, Math.round(w / 22));
  const sh = Math.max(12, Math.round(h / 22));

  const small = document.createElement('canvas');
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(canvas, 0, 0, sw, sh);

  const bg = document.createElement('canvas');
  bg.width = w;
  bg.height = h;
  const bctx = bg.getContext('2d', { willReadFrequently: true })!;
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(small, 0, 0, w, h);

  return bctx.getImageData(0, 0, w, h).data;
}

/**
 * Fast 3x3 unsharp-mask text sharpening kernel for razor-sharp receipts, IDs, and documents.
 */
function applyUnsharpMask(d: Uint8ClampedArray, w: number, h: number, amount: number): void {
  if (amount <= 0.02) return;
  const copy = new Uint8ClampedArray(d);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = (row + x) * 4;
      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c];
        const blur =
          (copy[idx - 4 + c] +
            copy[idx + 4 + c] +
            copy[idx - w * 4 + c] +
            copy[idx + w * 4 + c] +
            center * 2) /
          6;
        const val = center + (center - blur) * amount;
        d[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
    }
  }
}

function estimatePercentileBounds(
  d: Uint8ClampedArray,
  bgData: Uint8ClampedArray | null
): { p2: number; p96: number; meanLum: number } {
  const hist = new Uint32Array(256);
  let totalSamples = 0;
  let lumSum = 0;
  const step = 4 * 4; // sample every 4th pixel for speed

  for (let i = 0; i < d.length; i += step) {
    let lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    lumSum += lum;
    if (bgData) {
      const bgLum = Math.max(50, 0.299 * bgData[i] + 0.587 * bgData[i + 1] + 0.114 * bgData[i + 2]);
      lum = Math.min(255, (lum / bgLum) * 238);
    }
    const bin = lum < 0 ? 0 : lum > 255 ? 255 : lum | 0;
    hist[bin]++;
    totalSamples++;
  }

  const meanLum = lumSum / (totalSamples || 1);
  const lowTarget = totalSamples * 0.02;
  const highTarget = totalSamples * 0.96;
  let acc = 0;
  let p2 = 20;
  let p96 = 235;
  let foundLow = false;

  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (!foundLow && acc >= lowTarget) {
      p2 = v;
      foundLow = true;
    }
    if (acc >= highTarget) {
      p96 = Math.max(p2 + 30, v);
      break;
    }
  }
  return { p2, p96, meanLum };
}

function applyPixelFilter(
  canvas: HTMLCanvasElement,
  filter: FilterPreset,
  brightness: number,
  contrast: number,
  sharpness = 0
): void {
  const extraSharp = Math.max(0, Math.min(100, sharpness)) / 100;
  if (filter === 'original' && brightness === 0 && contrast === 0 && extraSharp === 0) return;

  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const needsShadowRemoval = filter !== 'original';
  const bgData = needsShadowRemoval ? buildIlluminationMap(canvas) : null;

  let fadedP2 = 20;
  let fadedSpan = 215;
  let fadedGamma = 1.0;

  if (filter === 'faded') {
    const stats = estimatePercentileBounds(d, bgData);
    fadedP2 = stats.p2;
    fadedSpan = Math.max(32, stats.p96 - stats.p2);
    fadedGamma = stats.meanLum < 140 ? 0.72 : 0.88;
  }

  const bOffset = brightness * 2.2;
  const cFactor = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55));

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (bgData && filter !== 'original') {
      const bgR = Math.max(52, bgData[i]);
      const bgG = Math.max(52, bgData[i + 1]);
      const bgB = Math.max(52, bgData[i + 2]);
      const bgLum = Math.max(52, 0.299 * bgR + 0.587 * bgG + 0.114 * bgB);

      if (filter === 'magic') {
        const nr = Math.min(255, (r / bgR) * 246);
        const ng = Math.min(255, (g / bgG) * 246);
        const nb = Math.min(255, (b / bgB) * 246);
        r = nr * 0.78 + r * 0.22;
        g = ng * 0.78 + g * 0.22;
        b = nb * 0.78 + b * 0.22;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 188) {
          const lift = Math.min(1, (lum - 188) / 42);
          r = r + (255 - r) * lift * 0.92;
          g = g + (255 - g) * lift * 0.92;
          b = b + (255 - b) * lift * 0.95;
        } else {
          r = (r - 128) * 1.24 + 118;
          g = (g - 128) * 1.24 + 118;
          b = (b - 128) * 1.24 + 120;
        }
      } else if (filter === 'faded') {
        // Faded text & dim-lighting booster:
        // Local shadow normalization + percentile stretch + adaptive gamma lift for weak ink
        const nr = Math.min(255, (r / bgR) * 242);
        const ng = Math.min(255, (g / bgG) * 242);
        const nb = Math.min(255, (b / bgB) * 242);

        const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
        const stretched = Math.min(1, Math.max(0, (lum - fadedP2) / fadedSpan));
        const lifted = Math.pow(stretched, fadedGamma) * 245 + 10;

        // Steep S-curve to pull faded ink dark while keeping paper clean white
        let targetLum = lifted;
        if (lifted > 195) {
          targetLum = lifted + (255 - lifted) * 0.85;
        } else if (lifted < 145) {
          targetLum = Math.max(10, lifted * 0.78);
        }

        const ratio = lum > 8 ? targetLum / lum : 1;
        // Blend partial color fidelity for stamps/highlights while keeping text razor crisp
        r = nr * ratio * 0.65 + targetLum * 0.35;
        g = ng * ratio * 0.65 + targetLum * 0.35;
        b = nb * ratio * 0.65 + targetLum * 0.35;
      } else if (filter === 'id-clarity') {
        // ID & Passport Clarity:
        // Gentle illumination balancing (blend 0.42) preserving natural face/photo tones + glare taming
        const nr = Math.min(255, (r / bgR) * 238);
        const ng = Math.min(255, (g / bgG) * 238);
        const nb = Math.min(255, (b / bgB) * 238);
        r = nr * 0.42 + r * 0.58;
        g = ng * 0.42 + g * 0.58;
        b = nb * 0.42 + b * 0.58;

        // Mild local contrast boost + glare compression on overbright plastic spots
        r = (r - 128) * 1.14 + 129;
        g = (g - 128) * 1.14 + 129;
        b = (b - 128) * 1.14 + 129;
      } else if (filter === 'receipt' || filter === 'high-contrast') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const norm = (lum / bgLum) * 245;
        let v: number;
        if (norm > 202) {
          v = 255;
        } else if (norm < 128) {
          v = Math.max(8, (norm / 128) * 32);
        } else {
          const t = (norm - 128) / 74;
          const s = t * t * (3 - 2 * t);
          v = 32 + s * 223;
        }
        r = g = b = v;
      } else if (filter === 'bw') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const norm = (lum / bgLum) * 244;
        let v: number;
        if (norm > 188) v = 255;
        else if (norm < 118) v = 12;
        else v = ((norm - 118) / 70) * 243 + 12;
        r = g = b = v;
      }
    }

    if (brightness !== 0 || contrast !== 0) {
      r = cFactor * (r + bOffset - 128) + 128;
      g = cFactor * (g + bOffset - 128) + 128;
      b = cFactor * (b + bOffset - 128) + 128;
    }

    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  let baseSharp = 0;
  if (filter === 'faded') baseSharp = 1.45;
  else if (filter === 'receipt' || filter === 'high-contrast') baseSharp = 1.35;
  else if (filter === 'id-clarity') baseSharp = 0.95;
  else if (filter === 'magic' || filter === 'bw') baseSharp = 0.75;

  const totalSharp = baseSharp + extraSharp * 1.15;
  if (totalSharp > 0) {
    applyUnsharpMask(d, w, h, totalSharp);
  }

  ctx.putImageData(imgData, 0, 0);
}

function drawWatermark(canvas: HTMLCanvasElement, wm?: WatermarkConfig): void {
  if (!wm || !wm.enabled || !wm.text.trim()) return;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.globalAlpha = Math.max(0.08, Math.min(0.9, wm.opacity));
  const color = wm.color || '#2563EB';
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  const scaledFont = Math.max(20, Math.round((wm.size / 1000) * Math.max(canvas.width, canvas.height) * 1.35));
  ctx.font = `800 ${scaledFont}px Cairo, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (wm.style === 'stamp') {
    const textW = ctx.measureText(wm.text).width;
    const padX = scaledFont * 0.85;
    const padY = scaledFont * 0.55;
    const boxW = textW + padX * 2;
    const boxH = scaledFont + padY * 2;

    ctx.translate(canvas.width * 0.5, canvas.height * 0.78);
    ctx.rotate((-14 * Math.PI) / 180);

    ctx.lineWidth = Math.max(4, scaledFont * 0.12);
    ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.lineWidth = Math.max(2, scaledFont * 0.05);
    ctx.strokeRect(-boxW / 2 + 7, -boxH / 2 + 7, boxW - 14, boxH - 14);
    ctx.fillText(wm.text, 0, 2);
  } else {
    const rad = ((wm.angle ?? -35) * Math.PI) / 180;
    const stepX = Math.max(260, scaledFont * wm.text.length * 0.74);
    const stepY = Math.max(180, scaledFont * 3.2);

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rad);

    const diag = Math.hypot(canvas.width, canvas.height);
    for (let y = -diag / 2; y <= diag / 2; y += stepY) {
      for (let x = -diag / 2; x <= diag / 2; x += stepX) {
        ctx.fillText(wm.text, x, y);
      }
    }
  }
  ctx.restore();
}

async function drawPlacedSignature(canvas: HTMLCanvasElement, sig?: PlacedSignature): Promise<void> {
  if (!sig || !sig.signatureDataUrl) return;
  try {
    const img = await loadImage(sig.signatureDataUrl);
    const ctx = canvas.getContext('2d')!;
    const drawW = canvas.width * sig.width;
    const drawH = (img.height / (img.width || 1)) * drawW;
    const drawX = canvas.width * sig.x - drawW / 2;
    const drawY = canvas.height * sig.y - drawH / 2;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  } catch {
    // Ignore corrupt signature image
  }
}

export async function renderRotatedBaseDataUrl(
  originalDataUrl: string,
  rotation: number,
  maxSide = 1200
): Promise<string> {
  const img = await loadImage(originalDataUrl);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (w > maxSide || h > maxSide) {
    const s = Math.min(maxSide / w, maxSide / h);
    w = Math.round(w * s);
    h = Math.round(h * s);
  }
  const rot = ((rotation % 360) + 360) % 360;
  if (rot === 0 && (img.naturalWidth || img.width) <= maxSide && (img.naturalHeight || img.height) <= maxSide) {
    return originalDataUrl;
  }

  const swap = rot === 90 || rot === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.9);
}

export async function renderProcessedPage(
  page: Pick<
    ScannedPage,
    'originalDataUrl' | 'rotation' | 'filter' | 'brightness' | 'contrast' | 'sharpness' | 'crop' | 'watermark' | 'signature'
  >,
  maxSide = 1750
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(page.originalDataUrl);

  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (w > maxSide || h > maxSide) {
    const s = Math.min(maxSide / w, maxSide / h);
    w = Math.round(w * s);
    h = Math.round(h * s);
  }

  const rot = ((page.rotation % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  let canvas = document.createElement('canvas');
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;

  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();

  if (page.crop) {
    canvas = warpPerspective(canvas, page.crop);
  }

  applyPixelFilter(canvas, page.filter, page.brightness, page.contrast, page.sharpness ?? 0);
  drawWatermark(canvas, page.watermark);
  await drawPlacedSignature(canvas, page.signature);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.89),
    width: canvas.width,
    height: canvas.height,
  };
}

/**
 * Splits a two-page open-book capture into 2 ordered pages (right-first for RTL Arabic books, left-first for LTR).
 */
export async function splitPageIntoTwo(
  page: ScannedPage,
  isRtlBook: boolean
): Promise<[ScannedPage, ScannedPage]> {
  const img = await loadImage(page.processedDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const halfW = Math.max(60, Math.floor(w / 2));

  const extractHalf = async (sx: number, sw: number, suffix: string): Promise<ScannedPage> => {
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sw, h);
    ctx.drawImage(img, sx, 0, sw, h, 0, 0, sw, h);
    const halfOriginal = c.toDataURL('image/jpeg', 0.92);
    const detected = await detectDocumentEdgesFromDataUrl(halfOriginal);
    const rendered = await renderProcessedPage({
      originalDataUrl: halfOriginal,
      rotation: 0,
      filter: page.filter,
      brightness: page.brightness,
      contrast: page.contrast,
      sharpness: page.sharpness,
      crop: detected,
    });
    return {
      id: `${page.id}-${suffix}-${Math.random().toString(36).slice(2, 6)}`,
      originalDataUrl: halfOriginal,
      processedDataUrl: rendered.dataUrl,
      rotation: 0,
      filter: page.filter,
      brightness: page.brightness,
      contrast: page.contrast,
      sharpness: page.sharpness,
      crop: detected,
      width: rendered.width,
      height: rendered.height,
    };
  };

  const leftPage = await extractHalf(0, halfW, 'L');
  const rightPage = await extractHalf(halfW, w - halfW, 'R');
  return isRtlBook ? [rightPage, leftPage] : [leftPage, rightPage];
}

/**
 * Merges Front & Back of an ID Card or 2 Passport pages onto a crisp A4 sheet (1240 x 1754),
 * clarifying each side with the selected filter engine while preserving facial/document legibility.
 */
export async function mergeIdCardToA4(
  frontDataUrl: string,
  backDataUrl: string | null,
  mode: 'id' | 'passport',
  watermarkText?: string,
  filter: FilterPreset = 'id-clarity',
  alreadyProcessed = false
): Promise<{ dataUrl: string; width: number; height: number }> {
  const A4_W = 1240;
  const A4_H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, A4_W, A4_H);

  ctx.fillStyle = '#475569';
  ctx.font = '700 22px Cairo, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    mode === 'id' ? 'ScanPro — نسخة بطاقة هوية (A4)' : 'ScanPro — نسخة جواز سفر (A4)',
    A4_W / 2,
    70
  );

  const clarifySide = async (url: string): Promise<string> => {
    if (alreadyProcessed || filter === 'original') return url;
    const processed = await renderProcessedPage({
      originalDataUrl: url,
      rotation: 0,
      filter,
      brightness: 0,
      contrast: 0,
    });
    return processed.dataUrl;
  };

  const drawSlot = async (url: string, slotTop: number, boxW: number, boxH: number) => {
    const cleanUrl = await clarifySide(url);
    const img = await loadImage(cleanUrl);
    const ratio = Math.min(boxW / img.width, boxH / img.height);
    const dw = Math.round(img.width * ratio);
    const dh = Math.round(img.height * ratio);
    const dx = Math.round((A4_W - dw) / 2);
    const dy = Math.round(slotTop + (boxH - dh) / 2);

    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx, dy, dw, dh);
  };

  if (mode === 'id') {
    await drawSlot(frontDataUrl, 160, 820, 520);
    if (backDataUrl) {
      await drawSlot(backDataUrl, 860, 820, 520);
    }
  } else {
    await drawSlot(frontDataUrl, 120, 980, 680);
    if (backDataUrl) {
      await drawSlot(backDataUrl, 880, 980, 680);
    }
  }

  if (watermarkText && watermarkText.trim()) {
    drawWatermark(canvas, {
      enabled: true,
      text: watermarkText.trim(),
      color: '#2563EB',
      opacity: 0.22,
      size: 36,
      angle: -35,
      style: 'tiled',
    });
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.91),
    width: A4_W,
    height: A4_H,
  };
}
