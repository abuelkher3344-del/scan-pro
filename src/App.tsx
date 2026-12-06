import React, { useEffect, useState } from 'react';
import {
  Camera,
  CreditCard,
  FileBadge,
  FolderLock,
  Globe,
  Moon,
  ScanLine,
  Settings,
  ShieldCheck,
  Sun,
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

export default function App() {
  const [tab, setTab] = useState<NavTab>('vault');
  const [settings, setSettings] = useState<AppSettings>({
    lang: 'ar',
    theme: 'dark',
    pinEnabled: false,
    pinScope: 'ids',
    pinCode: '',
  });
  const [documents, setDocuments] = useState<ScannedDocument[]>([]);
  const [signatures, setSignatures] = useState<SavedSignature[]>([]);
  const [cvDrafts, setCvDrafts] = useState<CvDraft[]>([]);
  const [activeDoc, setActiveDoc] = useState<ScannedDocument | null>(null);
  const [exportDoc, setExportDoc] = useState<ScannedDocument | null>(null);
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

  const isLight = settings.theme === 'light';
  const appLocked = settings.pinEnabled && settings.pinScope === 'app' && !!settings.pinCode && !appUnlocked;

  return (
    <div
      className={`min-h-screen flex flex-col lg:flex-row transition-colors ${
        isLight ? 'bg-slate-100 text-slate-900' : 'bg-[#0F172A] text-slate-100'
      }`}
    >
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-64 lg:flex-col shrink-0 border-e p-4 justify-between ${
          isLight ? 'bg-white border-slate-200' : 'bg-[#1E293B] border-slate-800'
        }`}
      >
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-11 h-11 rounded-2xl bg-[#0EA5E9] flex items-center justify-center text-slate-950 shrink-0">
              <ScanLine className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <div className={`font-extrabold text-base leading-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {t.appName}
              </div>
              <div className="text-[11px] font-bold text-sky-500 flex items-center gap-1">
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
                    ? 'bg-[#0EA5E9] text-slate-950'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Quick Toggles */}
        <div className="flex gap-2 pt-4 border-t border-slate-700/40">
          <button
            onClick={() => updateSettings({ ...settings, lang: settings.lang === 'ar' ? 'en' : 'ar' })}
            className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-4 h-4 text-sky-400" />
            {settings.lang === 'ar' ? 'EN' : 'عربي'}
          </button>
          <button
            onClick={() => updateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-400" />}
            {settings.theme === 'dark' ? t.lightMode : t.darkMode}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className={`lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b ${
          isLight ? 'bg-white border-slate-200' : 'bg-[#1E293B] border-slate-800'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0EA5E9] flex items-center justify-center text-slate-950">
            <ScanLine className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className={`font-extrabold text-sm leading-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {t.appName}
            </div>
            <div className="text-[10px] font-bold text-emerald-400">{t.offlineBadge}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => updateSettings({ ...settings, lang: settings.lang === 'ar' ? 'en' : 'ar' })}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-sky-300 text-xs font-bold cursor-pointer"
          >
            {settings.lang === 'ar' ? 'EN' : 'عربي'}
          </button>
          <button
            onClick={() => updateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            className="p-2 rounded-lg bg-slate-800 text-amber-400 cursor-pointer"
            aria-label="Toggle Theme"
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-sky-400" />}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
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

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 border-t grid grid-cols-5 px-1 py-1.5 ${
          isLight ? 'bg-white border-slate-200' : 'bg-[#1E293B] border-slate-800'
        }`}
      >
        {navItems.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === 'scanner') setActiveDoc(null);
                setTab(item.id);
              }}
              className={`flex flex-col items-center justify-center py-1 rounded-xl gap-0.5 text-[10px] font-bold cursor-pointer ${
                active
                  ? 'text-[#0EA5E9]'
                  : isLight
                    ? 'text-slate-500'
                    : 'text-slate-400'
              }`}
            >
              <div className={`p-1 rounded-lg ${active ? 'bg-sky-500/15' : ''}`}>{item.icon}</div>
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Export Modal */}
      {exportDoc && <ExportModal doc={exportDoc} lang={settings.lang} onClose={() => setExportDoc(null)} />}

      {/* Lightweight Toast */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 start-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-xs shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
