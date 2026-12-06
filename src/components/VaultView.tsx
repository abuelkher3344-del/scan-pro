import React, { useMemo, useState } from 'react';
import {
  Camera,
  CreditCard,
  Download,
  FileText,
  Folder,
  Lock,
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
    { id: 'contracts', label: t.folderContracts },
    { id: 'cvs', label: t.folderCvs },
  ];

  const isIdsLocked =
    folder === 'ids' && settings.pinEnabled && settings.pinScope === 'ids' && !!settings.pinCode && !idsUnlocked;

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      // Hide IDs from "All" if IDs folder is locked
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
      {/* Hero Action Banner */}
      <div className="bg-[#1E293B] rounded-2xl border border-slate-700 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white">{t.vaultTitle}</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">{t.privacyGuarantee}</p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            onClick={onNewScan}
            className="px-5 py-3 rounded-xl bg-[#0EA5E9] hover:bg-sky-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 cursor-pointer"
          >
            <Camera className="w-5 h-5" />
            {t.newScan}
          </button>
          <button
            onClick={onIdScan}
            className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
          >
            <CreditCard className="w-5 h-5 text-sky-400" />
            {t.idScan}
          </button>
        </div>
      </div>

      {/* Search & Folder Pills */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {folders.map((f) => (
            <button
              key={f.id}
              onClick={() => setFolder(f.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                folder === f.id
                  ? 'bg-[#0EA5E9] text-slate-950'
                  : 'bg-[#1E293B] text-slate-300 border border-slate-700 hover:border-slate-500'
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
            className="w-full ps-10 pe-3 py-2.5 rounded-xl bg-[#1E293B] border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-sky-400"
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
        <div className="bg-[#1E293B] rounded-2xl border border-slate-700/80 p-10 text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <FileText className="w-8 h-8" />
          </div>
          <h3 className="font-extrabold text-lg text-white">{t.emptyVault}</h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">{t.emptyVaultDesc}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocs.map((doc) => {
            const cover = doc.pages[0]?.processedDataUrl;
            const dateStr = new Date(doc.updatedAt).toISOString().slice(0, 10);
            return (
              <div
                key={doc.id}
                className="bg-[#1E293B] rounded-2xl border border-slate-700 overflow-hidden flex flex-col"
              >
                <div
                  onClick={() => onOpenDocument(doc)}
                  className="h-44 bg-[#0F172A] p-3 flex items-center justify-center relative cursor-pointer"
                >
                  {cover ? (
                    <img src={cover} alt={doc.title} className="max-h-full max-w-full object-contain rounded" />
                  ) : (
                    <FileText className="w-10 h-10 text-slate-600" />
                  )}
                  <span className="absolute top-2.5 end-2.5 px-2.5 py-0.5 rounded-lg bg-slate-900/90 border border-slate-700 text-sky-400 text-xs font-extrabold">
                    {doc.pages.length} {t.pagesCount}
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm text-white truncate">{doc.title}</h3>
                    <p className="text-xs text-slate-400 mt-0.5 font-mono">{dateStr}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onOpenDocument(doc)}
                      className="flex-1 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-bold cursor-pointer"
                    >
                      {t.openDoc}
                    </button>
                    <button
                      onClick={() => onExportDocument(doc)}
                      className="p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                      title={t.exportCenter}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeleteDocument(doc.id)}
                      className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 cursor-pointer"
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
