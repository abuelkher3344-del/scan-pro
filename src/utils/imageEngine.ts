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
    tl: { x: 0.04, y: 0.04 },
    tr: { x: 0.96, y: 0.04 },
    br: { x: 0.96, y: 0.96 },
    bl: { x: 0.04, y: 0.96 },
  };
}

/**
 * Fast bilinear perspective warp from 4 normalized corner points to a flattened rectangle.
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

  // Cap max dimension for fast 60fps mobile processing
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
      const sx = Math.min(sw - 1, Math.max(0, Math.round(lx + (rx - lx) * u)));
      const sy = Math.min(sh - 1, Math.max(0, Math.round(ly + (ry - ly) * u)));
      const si = (sy * sw + sx) * 4;
      const di = (y * dw + x) * 4;
      dst[di] = srcData[si];
      dst[di + 1] = srcData[si + 1];
      dst[di + 2] = srcData[si + 2];
      dst[di + 3] = 255;
    }
  }

  octx.putImageData(outImg, 0, 0);
  return out;
}

function applyPixelFilter(
  canvas: HTMLCanvasElement,
  filter: FilterPreset,
  brightness: number,
  contrast: number
): void {
  if (filter === 'original' && brightness === 0 && contrast === 0) return;

  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;

  const bOffset = brightness * 2.2;
  const cFactor = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55));

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (filter === 'magic') {
      // Remove yellow tint & lift paper shadows to crisp white while preserving ink colors
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 165) {
        const boost = Math.min(1, (lum - 165) / 55);
        r = r + (255 - r) * boost * 0.85;
        g = g + (255 - g) * boost * 0.85;
        b = b + (255 - b) * boost * 0.92;
      } else {
        // Slightly deepen text/ink
        r = r * 0.9;
        g = g * 0.9;
        b = b * 0.92;
      }
      // Mild contrast boost
      r = (r - 128) * 1.18 + 132;
      g = (g - 128) * 1.18 + 132;
      b = (b - 128) * 1.18 + 134;
    } else if (filter === 'bw') {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      // Crisp official document threshold with smooth anti-aliased transition
      let v: number;
      if (gray > 165) v = 255;
      else if (gray < 105) v = 18;
      else v = ((gray - 105) / 60) * 237 + 18;
      r = g = b = v;
    } else if (filter === 'high-contrast') {
      // Enhance faded receipts / ink
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const v = (gray - 128) * 1.75 + 135;
      r = g = b = v;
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

  ctx.putImageData(imgData, 0, 0);
}

function drawWatermark(canvas: HTMLCanvasElement, wm?: WatermarkConfig): void {
  if (!wm || !wm.enabled || !wm.text.trim()) return;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.85, wm.opacity));
  ctx.fillStyle = wm.color || '#0EA5E9';
  const scaledFont = Math.max(18, Math.round((wm.size / 1000) * Math.max(canvas.width, canvas.height) * 1.35));
  ctx.font = `700 ${scaledFont}px Cairo, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const rad = ((wm.angle ?? -35) * Math.PI) / 180;
  const stepX = Math.max(260, scaledFont * wm.text.length * 0.72);
  const stepY = Math.max(180, scaledFont * 3.2);

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);

  const diag = Math.hypot(canvas.width, canvas.height);
  for (let y = -diag / 2; y <= diag / 2; y += stepY) {
    for (let x = -diag / 2; x <= diag / 2; x += stepX) {
      ctx.fillText(wm.text, x, y);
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

  // Downscale huge camera images to max 1800px on longest side for fast offline speed
  const maxSide = 1800;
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
    dataUrl: canvas.toDataURL('image/jpeg', 0.88),
    width: canvas.width,
    height: canvas.height,
  };
}

/**
 * Merges Front & Back of an ID Card or 2 Passport pages onto a crisp A4 sheet (1240 x 1754).
 */
export async function mergeIdCardToA4(
  frontDataUrl: string,
  backDataUrl: string | null,
  mode: 'id' | 'passport',
  watermarkText?: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const A4_W = 1240;
  const A4_H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, A4_W, A4_H);

  // Subtle header line
  ctx.fillStyle = '#64748B';
  ctx.font = '600 22px Cairo, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    mode === 'id' ? 'ScanPro — نسخة بطاقة هوية (A4)' : 'ScanPro — نسخة جواز سفر (A4)',
    A4_W / 2,
    70
  );

  const drawSlot = async (url: string, slotTop: number, boxW: number, boxH: number) => {
    const img = await loadImage(url);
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
    // Standard ID card aspect ~1.58:1 centered nicely on A4
    await drawSlot(frontDataUrl, 160, 820, 520);
    if (backDataUrl) {
      await drawSlot(backDataUrl, 860, 820, 520);
    }
  } else {
    // Passport 2 pages larger layout
    await drawSlot(frontDataUrl, 120, 980, 680);
    if (backDataUrl) {
      await drawSlot(backDataUrl, 880, 980, 680);
    }
  }

  if (watermarkText && watermarkText.trim()) {
    drawWatermark(canvas, {
      enabled: true,
      text: watermarkText.trim(),
      color: '#0EA5E9',
      opacity: 0.22,
      size: 36,
      angle: -35,
    });
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.9),
    width: A4_W,
    height: A4_H,
  };
}

/**
 * Generates a realistic high-resolution sample invoice/receipt image for instant testing.
 */
export function generateSampleInvoiceDataUrl(pageNumber: number): string {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 1358;
  const ctx = c.getContext('2d')!;

  // Slight warm paper tint to demonstrate Magic Color filter
  ctx.fillStyle = '#F8F6EE';
  ctx.fillRect(0, 0, c.width, c.height);

  // Header band
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(60, 70, 840, 120);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 38px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`فاتورة ضريبية مبسطة #${1040 + pageNumber}`, 870, 130);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '600 22px Cairo, sans-serif';
  ctx.fillText(`ScanPro Sample Invoice — Page ${pageNumber}`, 870, 168);

  // Metadata
  ctx.fillStyle = '#1E293B';
  ctx.font = '600 26px Cairo, sans-serif';
  ctx.fillText(`التاريخ: 2026-12-06`, 880, 250);
  ctx.fillText(`العميل: شركة النخبة للتقنية الحديثة`, 880, 295);
  ctx.fillText(`الرقم الضريبي: 310482910400003`, 880, 340);

  // Table header
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(60, 400, 840, 56);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px Cairo, sans-serif';
  ctx.fillText('البند / الوصف', 875, 437);
  ctx.textAlign = 'left';
  ctx.fillText('الإجمالي (SAR)', 85, 437);

  const items = [
    ['خدمات استضافة وأرشفة سحابية محلية', `${450 + pageNumber * 50}.00`],
    ['توريد أجهزة مسح ضوئي عالية السرعة', '1,250.00'],
    ['صيانة دورية ودعم فني شهري', '350.00'],
    ['ضريبة القيمة المضافة (15%)', '307.50'],
  ];

  items.forEach(([label, price], idx) => {
    const y = 505 + idx * 72;
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(60, y + 22);
    ctx.lineTo(900, y + 22);
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.font = '500 24px Cairo, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(label, 875, y);
    ctx.textAlign = 'left';
    ctx.font = '700 24px Cairo, sans-serif';
    ctx.fillText(price, 85, y);
  });

  // Total box
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(60, 830, 840, 76);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('الإجمالي المستحق', 875, 878);
  ctx.textAlign = 'left';
  ctx.fillText(`${2357 + pageNumber * 50}.50 SAR`, 85, 878);

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '500 20px Cairo, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('تم إنشاء هذا المستند التجريبي محلياً داخل ScanPro لاختبار المسح والتصدير', 480, 1270);

  return c.toDataURL('image/jpeg', 0.9);
}
