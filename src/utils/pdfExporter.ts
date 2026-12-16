import { CompressionLevel, PdfExportOptions, PdfMarginPreset, ScannedPage } from '../types';
import { loadImage } from './imageEngine';

const COMPRESSION_PRESETS: Record<CompressionLevel, { quality: number; maxWidth: number }> = {
  high: { quality: 0.92, maxWidth: 1800 },
  medium: { quality: 0.68, maxWidth: 1350 },
  small: { quality: 0.42, maxWidth: 960 },
};

const MARGIN_MM: Record<PdfMarginPreset, number> = {
  none: 0,
  narrow: 6,
  standard: 10,
  book: 14,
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
  const included = pages.filter((p) => !p.excludedFromPdf);
  if (included.length === 0) return '0 KB';
  const factor = compression === 'high' ? 1.0 : compression === 'medium' ? 0.52 : 0.24;
  const baseBytes = included.reduce((acc, p) => acc + Math.round((p.processedDataUrl.length * 3) / 4), 0);
  const est = Math.max(25_000, Math.round(baseBytes * factor + 12_000));
  if (est < 1024 * 1024) {
    return `${Math.round(est / 1024)} KB`;
  }
  return `${(est / (1024 * 1024)).toFixed(2)} MB`;
}

export async function generateDocumentPdfBlob(
  pages: ScannedPage[],
  options: Partial<PdfExportOptions> = {}
): Promise<Blob> {
  const activePages = pages.filter((p) => !p.excludedFromPdf);
  if (activePages.length === 0) {
    throw new Error('No included pages to export');
  }

  const opts: PdfExportOptions = {
    pageSize: options.pageSize || 'a4',
    compression: options.compression || 'medium',
    marginPreset: options.marginPreset || 'standard',
    showPageNumbers: options.showPageNumbers ?? true,
    autoOrientation: options.autoOrientation ?? true,
    cleanBorder: options.cleanBorder ?? true,
  };

  const { jsPDF } = await import('jspdf');

  const prepared = [];
  for (const p of activePages) {
    prepared.push(await recompressImage(p.processedDataUrl, opts.compression));
  }

  const resolveOrientation = (w: number, h: number): 'portrait' | 'landscape' => {
    if (!opts.autoOrientation) return 'portrait';
    return w > h * 1.08 ? 'landscape' : 'portrait';
  };

  const first = prepared[0];
  let pdf: InstanceType<typeof jsPDF>;

  if (opts.pageSize === 'auto') {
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
      orientation: resolveOrientation(first.width, first.height),
      unit: 'mm',
      format: opts.pageSize,
      compress: true,
    });
  }

  const margin = MARGIN_MM[opts.marginPreset];
  const footerReserve = opts.showPageNumbers && opts.pageSize !== 'auto' ? 7 : 0;
  const total = prepared.length;

  prepared.forEach((item, idx) => {
    if (idx > 0) {
      if (opts.pageSize === 'auto') {
        const mmW = item.width * 0.264583;
        const mmH = item.height * 0.264583;
        pdf.addPage([mmW, mmH], mmW > mmH ? 'landscape' : 'portrait');
      } else {
        pdf.addPage(opts.pageSize, resolveOrientation(item.width, item.height));
      }
    }

    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();

    if (opts.pageSize === 'auto') {
      pdf.addImage(item.dataUrl, 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
      return;
    }

    const maxW = Math.max(20, pw - margin * 2);
    const maxH = Math.max(20, ph - margin * 2 - footerReserve);
    const ratio = Math.min(maxW / item.width, maxH / item.height);
    const drawW = item.width * ratio;
    const drawH = item.height * ratio;
    const x = (pw - drawW) / 2;
    const y = margin + (maxH - drawH) / 2;

    pdf.addImage(item.dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');

    if (opts.cleanBorder && margin > 0) {
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.25);
      pdf.rect(x, y, drawW, drawH);
    }

    if (opts.showPageNumbers) {
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      const footerY = Math.min(ph - 3.5, ph - Math.max(4, margin * 0.45));
      pdf.text(`${idx + 1} / ${total}`, pw / 2, footerY, { align: 'center' });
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
  const active = pages.filter((p) => !p.excludedFromPdf);
  for (let i = 0; i < active.length; i++) {
    const img = await loadImage(active[i].processedDataUrl);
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
