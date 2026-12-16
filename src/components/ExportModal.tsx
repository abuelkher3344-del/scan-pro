import React, { useMemo, useState } from 'react';
import { Download, FileImage, Printer, Share2, X } from 'lucide-react';
import {
  CompressionLevel,
  Lang,
  PdfExportOptions,
  PdfMarginPreset,
  PdfPageSize,
  ScannedDocument,
} from '../types';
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
  const [marginPreset, setMarginPreset] = useState<PdfMarginPreset>('standard');
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const [autoOrientation, setAutoOrientation] = useState(true);
  const [cleanBorder, setCleanBorder] = useState(true);
  const [busy, setBusy] = useState(false);

  const includedPages = useMemo(() => doc.pages.filter((p) => !p.excludedFromPdf), [doc.pages]);
  const estSize = useMemo(() => estimatePdfSizeLabel(includedPages, compression), [includedPages, compression]);
  const safeBaseName = doc.title.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'ScanPro-Doc';

  const exportOpts: Partial<PdfExportOptions> = {
    pageSize,
    compression,
    marginPreset,
    showPageNumbers,
    autoOrientation,
    cleanBorder,
  };

  const handleDownloadPdf = async () => {
    if (includedPages.length === 0) return;
    setBusy(true);
    try {
      const blob = await generateDocumentPdfBlob(includedPages, exportOpts);
      triggerDownload(blob, `${safeBaseName}.pdf`);
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (includedPages.length === 0) return;
    setBusy(true);
    try {
      const blob = await generateDocumentPdfBlob(includedPages, exportOpts);
      await sharePdfFile(blob, `${safeBaseName}.pdf`, doc.title);
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-700">
          <div>
            <h2 className="font-extrabold text-lg text-[#0F172A] dark:text-white">{t.exportTitle}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {doc.title} • {includedPages.length}/{doc.pages.length} {t.pagesCount}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {includedPages.length === 0 ? (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold text-center">
              {t.noIncludedPagesError}
            </div>
          ) : (
            <>
              {/* Page Size */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">{t.pdfSize}</label>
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
                      className={`py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        pageSize === id
                          ? 'bg-blue-50 dark:bg-sky-500/20 border-[#2563EB] text-[#2563EB] dark:text-sky-300'
                          : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Margins & Borders */}
              {pageSize !== 'auto' && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300">{t.pdfMarginsLabel}</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ['none', t.marginNone],
                        ['narrow', t.marginNarrow],
                        ['standard', t.marginStandard],
                        ['book', t.marginBook],
                      ] as [PdfMarginPreset, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => setMarginPreset(id)}
                        className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          marginPreset === id
                            ? 'bg-blue-50 dark:bg-sky-500/20 border-[#2563EB] text-[#2563EB] dark:text-sky-300'
                            : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showPageNumbers}
                        onChange={(e) => setShowPageNumbers(e.target.checked)}
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                      {t.pdfShowNumbers}
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoOrientation}
                        onChange={(e) => setAutoOrientation(e.target.checked)}
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                      {t.pdfAutoOrientation}
                    </label>
                    {marginPreset !== 'none' && (
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cleanBorder}
                          onChange={(e) => setCleanBorder(e.target.checked)}
                          className="w-4 h-4 accent-[#2563EB]"
                        />
                        {t.pdfCleanBorder}
                      </label>
                    )}
                  </div>
                </div>
              )}

              {/* Compression */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300">{t.compression}</label>
                  <span className="text-xs font-extrabold text-[#10B981]">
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
                      className={`py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        compression === id
                          ? 'bg-emerald-50 dark:bg-emerald-500/20 border-[#10B981] text-[#059669] dark:text-emerald-300'
                          : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-slate-700 text-slate-600 dark:text-slate-300'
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
                  className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <Download className="w-5 h-5" />
                  {busy ? '...' : t.downloadPdf}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => exportPagesAsImages(includedPages, 'jpeg', safeBaseName)}
                    className="py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileImage className="w-4 h-4 text-[#0EA5E9]" />
                    {t.downloadImages}
                  </button>
                  <button
                    onClick={() => exportPagesAsImages(includedPages, 'png', safeBaseName)}
                    className="py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileImage className="w-4 h-4 text-[#10B981]" />
                    {t.downloadPng}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={handleShare}
                    disabled={busy}
                    className="py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/40 text-[#059669] dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    {t.shareFile}
                  </button>
                  <button
                    onClick={handlePrint}
                    className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    {t.printNow}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Hidden Print Sheet for Direct Printing */}
      <div id="doc-print-sheet" className="hidden print:block bg-white">
        {includedPages.map((p, idx) => (
          <div key={p.id} style={{ pageBreakAfter: idx < includedPages.length - 1 ? 'always' : 'auto' }}>
            <img src={p.processedDataUrl} alt={`Print ${idx + 1}`} style={{ width: '100%', height: 'auto' }} />
          </div>
        ))}
      </div>
    </div>
  );
};
