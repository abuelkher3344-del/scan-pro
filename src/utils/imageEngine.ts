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
 * Fast Canvas-based Auto Document Edge Detector (<6ms on mobile).
 * Detects bright/contrasting paper sheet against darker or different-colored background,
 * returning 4 normalized corner points (tl, tr, br, bl).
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

  const maxDim = 160;
  const scale = Math.min(maxDim / srcW, maxDim / srcH, 1);
  const w = Math.max(24, Math.round(srcW * scale));
  const h = Math.max(24, Math.round(srcH * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Estimate border background RGB by sampling outer 4px rim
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

  // Grayscale array for Sobel gradient
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  // Track extreme corners of document foreground pixels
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
      const i = idx * 4;
      const dr = data[i] - bgR;
      const dg = data[i + 1] - bgG;
      const db = data[i + 2] - bgB;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

      // Sobel edge strength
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

      const isBrighterPaper = gray[idx] > bgLum + 24 && gray[idx] > 115;
      const isDistinctObject = colorDist > 42 || grad > 110;

      if (isBrighterPaper || isDistinctObject) {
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
  }

  const fgRatio = fgCount / (w * h);
  const candidate: CropPoints = { tl, tr, br, bl };
  const area = quadArea(candidate);

  // Validate sane document bounds: avoid tiny noise or full-frame no-op
  if (
    fgRatio < 0.08 ||
    area < 0.16 ||
    area > 0.96 ||
    tr.x - tl.x < 0.25 ||
    br.x - bl.x < 0.25 ||
    bl.y - tl.y < 0.25 ||
    br.y - tr.y < 0.25
  ) {
    return defaultCrop();
  }

  // Clamp softly inside frame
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

/**
 * Smooth bilinear perspective warp from 4 normalized corner points to a flattened rectangle.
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

  const maxDim = 1600;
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

  for (let y = 0; y < dh; y++) {
    const v = y / (dh - 1 || 1);
    const lx = tl.x + (bl.x - tl.x) * v;
    const ly = tl.y + (bl.y - tl.y) * v;
    const rx = tr.x + (br.x - tr.x) * v;
    const ry = tr.y + (br.y - tr.y) * v;

    for (let x = 0; x < dw; x++) {
      const u = x / (dw - 1 || 1);
      const fx = Math.min(sw - 1.001, Math.max(0, lx + (rx - lx) * u));
      const fy = Math.min(sh - 1.001, Math.max(0, ly + (ry - ly) * u));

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
  // Downscale heavily (~1/20) to capture smooth background lighting without text details
  const sw = Math.max(12, Math.round(w / 22));
  const sh = Math.max(12, Math.round(h / 22));

  const small = document.createElement('canvas');
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(canvas, 0, 0, sw, sh);

  // Upscale smoothly back to full resolution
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
 * Fast 3x3 unsharp-mask text sharpening kernel for razor-sharp receipts and scanned documents.
 */
function applyUnsharpMask(d: Uint8ClampedArray, w: number, h: number, amount: number): void {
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

function applyPixelFilter(
  canvas: HTMLCanvasElement,
  filter: FilterPreset,
  brightness: number,
  contrast: number
): void {
  if (filter === 'original' && brightness === 0 && contrast === 0) return;

  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Build local illumination map for shadow removal on magic / receipt / bw / high-contrast
  const needsShadowRemoval = filter !== 'original';
  const bgData = needsShadowRemoval ? buildIlluminationMap(canvas) : null;

  const bOffset = brightness * 2.2;
  const cFactor = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55));

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (bgData && (filter === 'magic' || filter === 'receipt' || filter === 'high-contrast' || filter === 'bw')) {
      const bgR = Math.max(55, bgData[i]);
      const bgG = Math.max(55, bgData[i + 1]);
      const bgB = Math.max(55, bgData[i + 2]);
      const bgLum = Math.max(55, 0.299 * bgR + 0.587 * bgG + 0.114 * bgB);

      if (filter === 'magic') {
        // Shadow removal + auto white paper + preserve vibrant colored inks & stamps
        const nr = Math.min(255, (r / bgR) * 246);
        const ng = Math.min(255, (g / bgG) * 246);
        const nb = Math.min(255, (b / bgB) * 246);
        // Blend slightly with original for natural color fidelity
        r = nr * 0.78 + r * 0.22;
        g = ng * 0.78 + g * 0.22;
        b = nb * 0.78 + b * 0.22;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 188) {
          // Whiten paper background smoothly
          const lift = Math.min(1, (lum - 188) / 42);
          r = r + (255 - r) * lift * 0.92;
          g = g + (255 - g) * lift * 0.92;
          b = b + (255 - b) * lift * 0.95;
        } else {
          // Deepen text & ink contrast
          r = (r - 128) * 1.24 + 118;
          g = (g - 128) * 1.24 + 118;
          b = (b - 128) * 1.24 + 120;
        }
      } else if (filter === 'receipt' || filter === 'high-contrast') {
        // Ultra-Clear Receipt & Faded Text Clarifier:
        // Aggressive local shadow normalization + steep adaptive curve -> laser-printed look
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const norm = (lum / bgLum) * 245;
        let v: number;
        if (norm > 202) {
          v = 255; // pure crisp white paper
        } else if (norm < 128) {
          v = Math.max(8, (norm / 128) * 32); // deep laser black ink
        } else {
          // Steep anti-aliased S-curve for faded thermal ink
          const t = (norm - 128) / 74;
          const s = t * t * (3 - 2 * t);
          v = 32 + s * 223;
        }
        r = g = b = v;
      } else if (filter === 'bw') {
        // Official Crisp B&W with shadow removal
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const norm = (lum / bgLum) * 244;
        let v: number;
        if (norm > 188) v = 255;
        else if (norm < 118) v = 12;
        else v = ((norm - 118) / 70) * 243 + 12;
        r = g = b = v;
      }
    }

    // Apply user brightness & contrast sliders
    if (brightness !== 0 || contrast !== 0) {
      r = cFactor * (r + bOffset - 128) + 128;
      g = cFactor * (g + bOffset - 128) + 128;
      b = cFactor * (b + bOffset - 128) + 128;
    }

    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  // Apply text sharpening for magic, receipt, and bw presets
  if (filter === 'receipt' || filter === 'high-contrast') {
    applyUnsharpMask(d, w, h, 1.35);
  } else if (filter === 'magic' || filter === 'bw') {
    applyUnsharpMask(d, w, h, 0.75);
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
    // Bold official double-bordered stamp near bottom-center/right
    const textW = ctx.measureText(wm.text).width;
    const padX = scaledFont * 0.85;
    const padY = scaledFont * 0.55;
    const boxW = textW + padX * 2;
    const boxH = scaledFont + padY * 2;

    ctx.translate(canvas.width * 0.5, canvas.height * 0.78);
    ctx.rotate(((-14) * Math.PI) / 180);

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

export async function renderProcessedPage(
  page: Pick<ScannedPage, 'originalDataUrl' | 'rotation' | 'filter' | 'brightness' | 'contrast' | 'crop' | 'watermark' | 'signature'>
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(page.originalDataUrl);

  const maxSide = 1750;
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

  applyPixelFilter(canvas, page.filter, page.brightness, page.contrast);
  drawWatermark(canvas, page.watermark);
  await drawPlacedSignature(canvas, page.signature);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.89),
    width: canvas.width,
    height: canvas.height,
  };
}

/**
 * Merges Front & Back of an ID Card or 2 Passport pages onto a crisp A4 sheet (1240 x 1754),
 * optionally clarifying each side with the Pro Auto-Scan filter engine first.
 */
export async function mergeIdCardToA4(
  frontDataUrl: string,
  backDataUrl: string | null,
  mode: 'id' | 'passport',
  watermarkText?: string,
  filter: FilterPreset = 'magic'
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
    if (filter === 'original') return url;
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
