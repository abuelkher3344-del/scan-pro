import { jsPDF } from 'jspdf';
import { CompressionLevel, PdfPageSize, ScannedPage } from '../types';
import { loadImage } from './imageEngine';

const COMPRESSION_PRESETS: Record<CompressionLevel, { quality: number; maxWidth: number }> = {
  high: { quality: 0.92, maxWidth: 1800 },
  medium: { quality: 0.68, maxWidth: 1350 },
  small: { quality: 0.42, maxWidth: 960 },
};

async function recompressImage(
  dataUrl: string,
  compression: CompressionLevel
): Promise<{ dataUrl: string; width: number; height: number; byteSize: number }> {
  const preset = COMPRESSION_PRESETS[compression];
  const img = await loadImage(dataUrl);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;

  if (w > preset.maxWidth) {
    const r = preset.maxWidth / w;
    w = Math.round(w * r);
    h = Math.round(h * r);
  }

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const outUrl = c.toDataURL('image/jpeg', preset.quality);
  const byteSize = Math.round((outUrl.length * 3) / 4);
  return { dataUrl: outUrl, width: w, height: h, byteSize };
}

export function estimatePdfSizeLabel(pages: ScannedPage[], compression: CompressionLevel): string {
  const factor = compression === 'high' ? 1.0 : compression === 'medium' ? 0.52 : 0.24;
  const baseBytes = pages.reduce((acc, p) => acc + Math.round((p.processedDataUrl.length * 3) / 4), 0);
  const est = Math.max(25_000, Math.round(baseBytes * factor + 12_000));
  if (est < 1024 * 1024) {
    return `${Math.round(est / 1024)} KB`;
  }
  return `${(est / (1024 * 1024)).toFixed(2)} MB`;
}

export async function generateDocumentPdfBlob(
  pages: ScannedPage[],
  pageSize: PdfPageSize,
  compression: CompressionLevel
): Promise<Blob> {
  if (pages.length === 0) {
    throw new Error('No pages to export');
  }

  const prepared = [];
  for (const p of pages) {
    prepared.push(await recompressImage(p.processedDataUrl, compression));
  }

  const first = prepared[0];
  let pdf: jsPDF;

  if (pageSize === 'auto') {
    const mmW = first.width * 0.264583;
    const mmH = first.height * 0.264583;
    pdf = new jsPDF({
      orientation: mmW > mmH ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [mmW, mmH],
      compress: true,
    });
  } else {
    pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: pageSize,
      compress: true,
    });
  }

  prepared.forEach((item, idx) => {
    if (idx > 0) {
      if (pageSize === 'auto') {
        const mmW = item.width * 0.264583;
        const mmH = item.height * 0.264583;
        pdf.addPage([mmW, mmH], mmW > mmH ? 'landscape' : 'portrait');
      } else {
        pdf.addPage(pageSize, 'portrait');
      }
    }

    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();

    if (pageSize === 'auto') {
      pdf.addImage(item.dataUrl, 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
    } else {
      const margin = 6;
      const maxW = pw - margin * 2;
      const maxH = ph - margin * 2;
      const ratio = Math.min(maxW / item.width, maxH / item.height);
      const drawW = item.width * ratio;
      const drawH = item.height * ratio;
      const x = (pw - drawW) / 2;
      const y = (ph - drawH) / 2;
      pdf.addImage(item.dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
    }
  });

  return pdf.output('blob');
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function exportPagesAsImages(
  pages: ScannedPage[],
  format: 'jpeg' | 'png',
  baseName: string
): Promise<void> {
  for (let i = 0; i < pages.length; i++) {
    const img = await loadImage(pages[i].processedDataUrl);
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, mime, 0.92));
    if (blob) {
      triggerDownload(blob, `${baseName}-page-${i + 1}.${format === 'png' ? 'png' : 'jpg'}`);
    }
  }
}

export async function sharePdfFile(blob: Blob, filename: string, title: string): Promise<boolean> {
  const file = new File([blob], filename, { type: 'application/pdf' });
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({
        title,
        text: title,
        files: [file],
      });
      return true;
    } catch {
      return false;
    }
  }
  triggerDownload(blob, filename);
  return false;
}
