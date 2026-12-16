import React, { useMemo, useState } from 'react';
import {
  Camera,
  CreditCard,
  Download,
  FileText,
  Folder,
  Layers,
  Lock,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react';
import { AppSettings, Lang, ScannedDocument, VaultFolder } from '../types';
import { getT } from '../i18n';
import { PinLockView } from './PinLockModal';

interface Props {
  lang: Lang;
  documents: ScannedDocument[];
  settings: AppSettings;
  idsUnlocked: boolean;
  onUnlockIds: () => void;
  onNewScan: () => void;
  onIdScan: () => void;
  onOpenQr: () => void;
  onOpenMerge: () => void;
  onOpenDocument: (doc: ScannedDocument) => void;
  onExportDocument: (doc: ScannedDocument) => void;
  onDeleteDocument: (id: string) => void;
}

export const VaultView: React.FC<Props> = ({
  lang,
  documents,
  settings,
  idsUnlocked,
  onUnlockIds,
  onNewScan,
  onIdScan,
  onOpenQr,
  onOpenMerge,
  onOpenDocument,
  onExportDocument,
  onDeleteDocument,
}) => {
  const t = getT(lang);
  const [folder, setFolder] = useState<VaultFolder>('all');
  const [search, setSearch] = useState('');

  const folders: { id: VaultFolder; label: string; locked?: boolean }[] = [
    { id: 'all', label: t.folderAll },
    { id: 'ids', label: t.folderIds, locked: settings.pinEnabled && settings.pinScope === 'ids' && !idsUnlocked },
    { id: 'invoices', label: t.folderInvoices },
    { id: 'books', label: t.folderBooks },
    { id: 'contracts', label: t.folderContracts },
    { id: 'cvs', label: t.folderCvs },
  ];

  const isIdsLocked =
    folder === 'ids' && settings.pinEnabled && settings.pinScope === 'ids' && !!settings.pinCode && !idsUnlocked;

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (
        folder === 'all' &&
        doc.folder === 'ids' &&
        settings.pinEnabled &&
        settings.pinScope === 'ids' &&
        !!settings.pinCode &&
        !idsUnlocked
      ) {
        return false;
      }
      if (folder !== 'all' && doc.folder !== folder) return false;
      if (!q) return true;
      const dateStr = new Date(doc.updatedAt).toISOString().slice(0, 10);
      return doc.title.toLowerCase().includes(q) || dateStr.includes(q);
    });
  }, [documents, folder, search, settings, idsUnlocked]);

  return (
    <div className="space-y-5">
      {/* Vibrant Hero Action Banner */}
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-white">{t.vaultTitle}</h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">{t.privacyGuarantee}</p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 shrink-0">
            <button
              onClick={onNewScan}
              className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
            >
              <Camera className="w-4 h-4" />
              {t.newScan}
            </button>
            <button
              onClick={onIdScan}
              className="px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-sky-200 dark:border-slate-600 text-[#0284C7] dark:text-sky-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              {t.idScan}
            </button>
            <button
              onClick={onOpenQr}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[#059669] dark:text-emerald-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <QrCode className="w-4 h-4" />
              {t.qrScanBtn}
            </button>
            <button
              onClick={onOpenMerge}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#E2E8F0] dark:border-slate-600 text-[#0F172A] dark:text-slate-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Layers className="w-4 h-4 text-[#2563EB]" />
              {t.mergePdfBtn}
            </button>
          </div>
        </div>
      </div>

      {/* Search & Folder Pills */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {folders.map((f) => (
            <button
              key={f.id}
              onClick={() => setFolder(f.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                folder === f.id
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'bg-white dark:bg-[#1E293B] text-slate-600 dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700 hover:border-blue-300'
              }`}
            >
              {f.locked ? <Lock className="w-3.5 h-3.5" /> : <Folder className="w-3.5 h-3.5" />}
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full ps-10 pe-3 py-2.5 rounded-xl bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-xs font-medium shadow-xs focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      {/* Locked Gate or Documents Grid */}
      {isIdsLocked ? (
        <PinLockView
          lang={lang}
          title={t.lockedFolderTitle}
          expectedPin={settings.pinCode}
          onUnlock={onUnlockIds}
        />
      ) : filteredDocs.length === 0 ? (
        <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-10 text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-blue-50 dark:bg-sky-500/15 border border-blue-200 dark:border-sky-500/30 flex items-center justify-center text-[#2563EB] dark:text-sky-400">
            <FileText className="w-8 h-8" />
          </div>
          <h3 className="font-extrabold text-lg text-[#0F172A] dark:text-white">{t.emptyVault}</h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {t.emptyVaultDesc}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredDocs.map((doc) => {
            const cover = doc.pages[0]?.processedDataUrl;
            const dateStr = new Date(doc.updatedAt).toISOString().slice(0, 10);
            return (
              <div
                key={doc.id}
                className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm overflow-hidden flex flex-col"
              >
                <div
                  onClick={() => onOpenDocument(doc)}
                  className="h-44 bg-[#F1F5F9] dark:bg-[#0F172A] p-3 flex items-center justify-center relative cursor-pointer"
                >
                  {cover ? (
                    <img src={cover} alt={doc.title} className="max-h-full max-w-full object-contain rounded shadow-xs bg-white" />
                  ) : (
                    <FileText className="w-10 h-10 text-slate-400" />
                  )}
                  <span className="absolute top-2.5 end-2.5 px-2.5 py-0.5 rounded-lg bg-[#2563EB] text-white text-xs font-extrabold shadow-xs">
                    {doc.pages.length} {t.pagesCount}
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-[#0F172A] dark:text-white truncate">{doc.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">{dateStr}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onOpenDocument(doc)}
                      className="flex-1 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 text-[#2563EB] dark:text-sky-300 text-xs font-bold cursor-pointer"
                    >
                      {t.openDoc}
                    </button>
                    <button
                      onClick={() => onExportDocument(doc)}
                      className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-[#10B981] dark:text-emerald-300 cursor-pointer"
                      title={t.exportCenter}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeleteDocument(doc.id)}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 cursor-pointer"
                      title={t.deleteDoc}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
