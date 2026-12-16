import React, { useMemo, useState } from 'react';
import { Check, Download, FileText, Layers, Save, X } from 'lucide-react';
import { Lang, ScannedDocument } from '../types';
import { getT } from '../i18n';
import { generateDocumentPdfBlob, triggerDownload } from '../utils/pdfExporter';

interface Props {
  lang: Lang;
  documents: ScannedDocument[];
  onSaveMergedDoc: (doc: ScannedDocument) => void;
  onClose: () => void;
}

export const PdfMergeModal: React.FC<Props> = ({ lang, documents, onSaveMergedDoc, onClose }) => {
  const t = getT(lang);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mergedTitle, setMergedTitle] = useState(
    `${lang === 'ar' ? 'ملف PDF مدمج' : 'Merged PDF'} ${new Date().toISOString().slice(0, 10)}`
  );
  const [busy, setBusy] = useState(false);

  const toggleDoc = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedDocs = useMemo(
    () => selectedIds.map((id) => documents.find((d) => d.id === id)).filter(Boolean) as ScannedDocument[],
    [selectedIds, documents]
  );

  const combinedPages = useMemo(() => selectedDocs.flatMap((d) => d.pages), [selectedDocs]);

  const handleMergeDownload = async () => {
    if (combinedPages.length === 0) return;
    setBusy(true);
    try {
      const blob = await generateDocumentPdfBlob(combinedPages, {
        pageSize: 'a4',
        compression: 'medium',
        marginPreset: 'standard',
        showPageNumbers: true,
        autoOrientation: true,
        cleanBorder: true,
      });
      const safeName = mergedTitle.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'ScanPro_Merged';
      triggerDownload(blob, `${safeName}.pdf`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleMergeSave = () => {
    if (combinedPages.length === 0) return;
    const newDoc: ScannedDocument = {
      id: `merged-${Date.now()}`,
      title: mergedTitle.trim() || 'Merged Document',
      folder: 'contracts',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pages: combinedPages.map((p, idx) => ({ ...p, id: `mpg-${Date.now()}-${idx}` })),
    };
    onSaveMergedDoc(newDoc);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 text-[#10B981] flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-[#0F172A] dark:text-white">{t.mergeTitle}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.mergeDesc}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {documents.length < 2 ? (
            <div className="p-6 text-center rounded-2xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 space-y-2">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">{t.mergeEmpty}</p>
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{t.mergeDocTitle}</label>
                <input
                  type="text"
                  value={mergedTitle}
                  onChange={(e) => setMergedTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-white text-sm font-semibold focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {documents.map((doc) => {
                  const orderIdx = selectedIds.indexOf(doc.id);
                  const selected = orderIdx !== -1;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleDoc(doc.id)}
                      className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                        selected
                          ? 'bg-blue-50 dark:bg-blue-500/15 border-[#2563EB]'
                          : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-slate-700 hover:border-blue-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                            selected ? 'bg-[#2563EB] text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                          }`}
                        >
                          {selected ? orderIdx + 1 : <Check className="w-3.5 h-3.5 opacity-30" />}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#0F172A] dark:text-white truncate">{doc.title}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {doc.pages.length} {t.pagesCount}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs font-bold px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700">
                <span className="text-slate-600 dark:text-slate-300">
                  {t.mergeSelectedCount}: <strong className="text-[#2563EB]">{selectedDocs.length}</strong>
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  {t.mergeTotalPages}: <strong className="text-[#10B981]">{combinedPages.length}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  onClick={handleMergeSave}
                  disabled={selectedDocs.length < 2 || busy}
                  className="py-3 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-slate-700 disabled:opacity-40 text-[#2563EB] dark:text-white border border-blue-200 dark:border-slate-600 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {t.mergeSaveVaultBtn}
                </button>
                <button
                  onClick={handleMergeDownload}
                  disabled={selectedDocs.length < 2 || busy}
                  className="py-3 px-4 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-40 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  {busy ? '...' : t.mergeDownloadBtn}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
