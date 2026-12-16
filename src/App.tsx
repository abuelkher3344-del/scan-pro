import React, { useEffect, useState } from 'react';
import {
  Camera,
  CreditCard,
  FileBadge,
  FolderLock,
  Globe,
  QrCode,
  ScanLine,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { AppSettings, CvDraft, NavTab, SavedSignature, ScannedDocument } from './types';
import { getT } from './i18n';
import { dbStorage } from './db/storage';
import { VaultView } from './components/VaultView';
import { BatchScannerView } from './components/BatchScannerView';
import { IdPassportView } from './components/IdPassportView';
import { CvBuilderView } from './components/CvBuilderView';
import { SettingsView } from './components/SettingsView';
import { ExportModal } from './components/ExportModal';
import { PinLockView } from './components/PinLockModal';
import { QrScannerModal } from './components/QrScannerModal';
import { PdfMergeModal } from './components/PdfMergeModal';

export default function App() {
  const [tab, setTab] = useState<NavTab>('vault');
  const [settings, setSettings] = useState<AppSettings>({
    lang: 'ar',
    theme: 'light',
    themeVersion: 2,
    pinEnabled: false,
    pinScope: 'ids',
    pinCode: '',
  });
  const [documents, setDocuments] = useState<ScannedDocument[]>([]);
  const [signatures, setSignatures] = useState<SavedSignature[]>([]);
  const [cvDrafts, setCvDrafts] = useState<CvDraft[]>([]);
  const [activeDoc, setActiveDoc] = useState<ScannedDocument | null>(null);
  const [exportDoc, setExportDoc] = useState<ScannedDocument | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [appUnlocked, setAppUnlocked] = useState(false);
  const [idsUnlocked, setIdsUnlocked] = useState(false);
  const [toast, setToast] = useState('');

  const t = getT(settings.lang);

  useEffect(() => {
    (async () => {
      const [s, docs, sigs, cvs] = await Promise.all([
        dbStorage.getSettings(),
        dbStorage.listDocuments(),
        dbStorage.listSignatures(),
        dbStorage.listCvDrafts(),
      ]);
      setSettings(s);
      setDocuments(docs);
      setSignatures(sigs);
      setCvDrafts(cvs);
    })();
  }, []);

  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
    if (settings.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings.lang, settings.theme]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  const updateSettings = async (next: AppSettings) => {
    setSettings(next);
    await dbStorage.saveSettings(next);
  };

  const handleSaveDocument = async (doc: ScannedDocument) => {
    await dbStorage.saveDocument(doc);
    setDocuments((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      const next = exists ? prev.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...prev];
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
    showToast(t.savedToast);
  };

  const handleDeleteDocument = async (id: string) => {
    await dbStorage.deleteDocument(id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSaveSignature = async (sig: SavedSignature) => {
    await dbStorage.saveSignature(sig);
    setSignatures((prev) => [sig, ...prev]);
  };

  const handleDeleteSignature = async (id: string) => {
    await dbStorage.deleteSignature(id);
    setSignatures((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveCvDraft = async (draft: CvDraft) => {
    await dbStorage.saveCvDraft(draft);
    setCvDrafts((prev) => {
      const exists = prev.some((d) => d.id === draft.id);
      const next = exists ? prev.map((d) => (d.id === draft.id ? draft : d)) : [draft, ...prev];
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
    showToast(t.savedToast);
  };

  const handleDeleteCvDraft = async (id: string) => {
    await dbStorage.deleteCvDraft(id);
    setCvDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'vault', label: t.navVault, icon: <FolderLock className="w-5 h-5" /> },
    { id: 'scanner', label: t.navScanner, icon: <Camera className="w-5 h-5" /> },
    { id: 'id-mode', label: t.navIdMode, icon: <CreditCard className="w-5 h-5" /> },
    { id: 'cv', label: t.navCv, icon: <FileBadge className="w-5 h-5" /> },
    { id: 'settings', label: t.navSettings, icon: <Settings className="w-5 h-5" /> },
  ];

  const appLocked = settings.pinEnabled && settings.pinScope === 'app' && !!settings.pinCode && !appUnlocked;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-[#F8FAFC] text-[#0F172A] dark:bg-[#0F172A] dark:text-slate-100 transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col shrink-0 border-e border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 justify-between shadow-xs">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-11 h-11 rounded-2xl bg-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-sm">
              <ScanLine className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <div className="font-extrabold text-base leading-tight text-[#0F172A] dark:text-white">
                {t.appName}
              </div>
              <div className="text-[11px] font-bold text-[#10B981] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                {t.offlineBadge}
              </div>
            </div>
          </div>

          {/* Nav Links */}
          <nav className="space-y-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === 'scanner') setActiveDoc(null);
                  setTab(item.id);
                }}
                className={`w-full px-3.5 py-3 rounded-xl font-bold text-sm flex items-center gap-3 transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-[#2563EB]'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Quick Actions: QR Scanner & Language */}
        <div className="space-y-2 pt-4 border-t border-[#E2E8F0] dark:border-slate-700/60">
          <button
            onClick={() => setQrOpen(true)}
            className="w-full py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 text-[#059669] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            {t.qrScanBtn}
          </button>
          <button
            onClick={() => updateSettings({ ...settings, lang: settings.lang === 'ar' ? 'en' : 'ar' })}
            className="w-full py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#E2E8F0] dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-4 h-4 text-[#2563EB]" />
            {settings.lang === 'ar' ? 'English' : 'العربية'}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#1E293B] shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#2563EB] flex items-center justify-center text-white shadow-xs">
            <ScanLine className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-extrabold text-sm leading-tight text-[#0F172A] dark:text-white">{t.appName}</div>
            <div className="text-[10px] font-bold text-[#10B981]">{t.offlineBadge}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setQrOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            aria-label={t.qrScanBtn}
          >
            <QrCode className="w-4 h-4" />
            QR
          </button>
          <button
            onClick={() => updateSettings({ ...settings, lang: settings.lang === 'ar' ? 'en' : 'ar' })}
            className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-slate-800 text-[#2563EB] dark:text-sky-300 border border-blue-200 dark:border-slate-700 text-xs font-extrabold cursor-pointer"
          >
            {settings.lang === 'ar' ? 'EN' : 'عربي'}
          </button>
        </div>
      </header>

      {/* Full-Screen Responsive Main Content Area */}
      <main className="flex-1 w-full p-3 sm:p-5 lg:p-6 pb-24 lg:pb-8">
        {appLocked ? (
          <PinLockView
            lang={settings.lang}
            title={t.lockedAppTitle}
            expectedPin={settings.pinCode}
            onUnlock={() => setAppUnlocked(true)}
          />
        ) : (
          <>
            {tab === 'vault' && (
              <VaultView
                lang={settings.lang}
                documents={documents}
                settings={settings}
                idsUnlocked={idsUnlocked}
                onUnlockIds={() => setIdsUnlocked(true)}
                onNewScan={() => {
                  setActiveDoc(null);
                  setTab('scanner');
                }}
                onIdScan={() => setTab('id-mode')}
                onOpenQr={() => setQrOpen(true)}
                onOpenMerge={() => setMergeOpen(true)}
                onOpenDocument={(doc) => {
                  setActiveDoc(doc);
                  setTab('scanner');
                }}
                onExportDocument={(doc) => setExportDoc(doc)}
                onDeleteDocument={handleDeleteDocument}
              />
            )}

            {tab === 'scanner' && (
              <BatchScannerView
                lang={settings.lang}
                initialDoc={activeDoc}
                savedSignatures={signatures}
                onSaveSignature={handleSaveSignature}
                onDeleteSignature={handleDeleteSignature}
                onSaveDocument={handleSaveDocument}
                onOpenExport={(doc) => setExportDoc(doc)}
              />
            )}

            {tab === 'id-mode' && (
              <IdPassportView
                lang={settings.lang}
                savedSignatures={signatures}
                onSaveSignature={handleSaveSignature}
                onDeleteSignature={handleDeleteSignature}
                onSaveDocument={handleSaveDocument}
                onOpenExport={(doc) => setExportDoc(doc)}
              />
            )}

            {tab === 'cv' && (
              <CvBuilderView
                lang={settings.lang}
                drafts={cvDrafts}
                onSaveDraft={handleSaveCvDraft}
                onDeleteDraft={handleDeleteCvDraft}
              />
            )}

            {tab === 'settings' && <SettingsView settings={settings} onSave={updateSettings} />}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar — Crisp Short Labels, Zero Truncation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#1E293B] grid grid-cols-5 px-1 py-1.5 shadow-[0_-2px_10px_rgba(15,23,42,0.05)]">
        {navItems.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === 'scanner') setActiveDoc(null);
                setTab(item.id);
              }}
              className={`flex flex-col items-center justify-center py-1 rounded-xl gap-0.5 text-[11px] font-extrabold cursor-pointer transition-colors ${
                active ? 'text-[#2563EB] dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <div className={`p-1 rounded-lg ${active ? 'bg-blue-50 dark:bg-sky-500/15' : ''}`}>{item.icon}</div>
              <span className="leading-tight whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {exportDoc && <ExportModal doc={exportDoc} lang={settings.lang} onClose={() => setExportDoc(null)} />}
      {qrOpen && <QrScannerModal lang={settings.lang} onClose={() => setQrOpen(false)} />}
      {mergeOpen && (
        <PdfMergeModal
          lang={settings.lang}
          documents={documents}
          onSaveMergedDoc={handleSaveDocument}
          onClose={() => setMergeOpen(false)}
        />
      )}

      {/* Lightweight Toast */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 start-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#10B981] text-white font-extrabold text-xs shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
