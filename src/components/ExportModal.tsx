import React, { useMemo, useState } from 'react';
import { Download, FileImage, Printer, Share2, X } from 'lucide-react';
import { CompressionLevel, Lang, PdfPageSize, ScannedDocument } from '../types';
import { getT } from '../i18n';
import {
  estimatePdfSizeLabel,
  exportPagesAsImages,
  generateDocumentPdfBlob,
  sharePdfFile,
  triggerDownload,
} from '../utils/pdfExporter';

interface Props {
  doc: ScannedDocument;
  lang: Lang;
  onClose: () => void;
}

export const ExportModal: React.FC<Props> = ({ doc, lang, onClose }) => {
  const t = getT(lang);
  const [pageSize, setPageSize] = useState<PdfPageSize>('a4');
  const [compression, setCompression] = useState<CompressionLevel>('medium');
  const [busy, setBusy] = useState(false);

  const estSize = useMemo(() => estimatePdfSizeLabel(doc.pages, compression), [doc.pages, compression]);
  const safeBaseName = doc.title.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'ScanPro-Doc';

  const handleDownloadPdf = async () => {
    setBusy(true);
    try {
      const blob = await generateDocumentPdfBlob(doc.pages, pageSize, compression);
      triggerDownload(blob, `${safeBaseName}.pdf`);
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    setBusy(true);
    try {
      const blob = await generateDocumentPdfBlob(doc.pages, pageSize, compression);
      await sharePdfFile(blob, `${safeBaseName}.pdf`, doc.title);
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#1E293B] border border-slate-700 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
          <div>
            <h2 className="font-extrabold text-lg text-white">{t.exportTitle}</h2>
            <p className="text-xs text-slate-400">
              {doc.title} • {doc.pages.length} {t.pagesCount}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Page Size */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300">{t.pdfSize}</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['a4', t.sizeA4],
                  ['letter', t.sizeLetter],
                  ['auto', t.sizeAuto],
                ] as [PdfPageSize, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setPageSize(id)}
                  className={`py-2.5 px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    pageSize === id
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-[#0F172A] border-slate-700 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Compression */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300">{t.compression}</label>
              <span className="text-xs font-extrabold text-emerald-400">
                {t.estSize}: ~{estSize}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ['high', t.compHigh],
                  ['medium', t.compMedium],
                  ['small', t.compSmall],
                ] as [CompressionLevel, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setCompression(id)}
                  className={`py-2.5 px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    compression === id
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-[#0F172A] border-slate-700 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="space-y-2.5 pt-2">
            <button
              onClick={handleDownloadPdf}
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#0EA5E9] hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-5 h-5" />
              {busy ? '...' : t.downloadPdf}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => exportPagesAsImages(doc.pages, 'jpeg', safeBaseName)}
                className="py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileImage className="w-4 h-4 text-sky-400" />
                {t.downloadImages}
              </button>
              <button
                onClick={() => exportPagesAsImages(doc.pages, 'png', safeBaseName)}
                className="py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileImage className="w-4 h-4 text-emerald-400" />
                {t.downloadPng}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={handleShare}
                disabled={busy}
                className="py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                {t.shareFile}
              </button>
              <button
                onClick={handlePrint}
                className="py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {t.printNow}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden Print Sheet for Direct Printing */}
      <div id="doc-print-sheet" className="hidden print:block bg-white">
        {doc.pages.map((p, idx) => (
          <div key={p.id} style={{ pageBreakAfter: idx < doc.pages.length - 1 ? 'always' : 'auto' }}>
            <img src={p.processedDataUrl} alt={`Print ${idx + 1}`} style={{ width: '100%', height: 'auto' }} />
          </div>
        ))}
      </div>
    </div>
  );
};
