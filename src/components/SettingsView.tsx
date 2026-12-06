import React, { useState } from 'react';
import { Globe, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { AppSettings } from '../types';
import { getT } from '../i18n';

interface Props {
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
}

export const SettingsView: React.FC<Props> = ({ settings, onSave }) => {
  const t = getT(settings.lang);
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedMsg, setSavedMsg] = useState(false);

  const handleSave = () => {
    const cleanPin = draft.pinCode.replace(/\D/g, '').slice(0, 6);
    const finalSettings: AppSettings = {
      ...draft,
      pinCode: cleanPin,
      pinEnabled: draft.pinEnabled && cleanPin.length >= 4,
    };
    setDraft(finalSettings);
    onSave(finalSettings);
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 2000);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-[#1E293B] rounded-2xl border border-slate-700 p-5 space-y-4">
        <h1 className="text-xl font-extrabold text-white">{t.settingsTitle}</h1>

        {/* Theme & Language */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-4 rounded-xl bg-[#0F172A] border border-slate-700 space-y-2">
            <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
              {draft.theme === 'dark' ? <Moon className="w-4 h-4 text-sky-400" /> : <Sun className="w-4 h-4 text-amber-400" />}
              {t.appearance}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  const next = { ...draft, theme: 'dark' as const };
                  setDraft(next);
                  onSave(next);
                }}
                className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  draft.theme === 'dark' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {t.darkMode}
              </button>
              <button
                onClick={() => {
                  const next = { ...draft, theme: 'light' as const };
                  setDraft(next);
                  onSave(next);
                }}
                className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  draft.theme === 'light' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {t.lightMode}
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0F172A] border border-slate-700 space-y-2">
            <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-sky-400" />
              {t.language}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  const next = { ...draft, lang: 'ar' as const };
                  setDraft(next);
                  onSave(next);
                }}
                className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  draft.lang === 'ar' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                العربية (RTL)
              </button>
              <button
                onClick={() => {
                  const next = { ...draft, lang: 'en' as const };
                  setDraft(next);
                  onSave(next);
                }}
                className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  draft.lang === 'en' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                English (LTR)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* PIN Lock Protection */}
      <div className="bg-[#1E293B] rounded-2xl border border-slate-700 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base text-white flex items-center gap-2">
            <Lock className="w-5 h-5 text-sky-400" />
            {t.securityTitle}
          </h2>
          <input
            type="checkbox"
            checked={draft.pinEnabled}
            onChange={(e) => setDraft({ ...draft, pinEnabled: e.target.checked })}
            className="w-5 h-5 accent-sky-500 cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={() => setDraft({ ...draft, pinScope: 'ids' })}
            className={`p-3 rounded-xl border text-xs font-bold cursor-pointer ${
              draft.pinScope === 'ids'
                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                : 'bg-[#0F172A] border-slate-700 text-slate-300'
            }`}
          >
            {t.pinScopeIds}
          </button>
          <button
            onClick={() => setDraft({ ...draft, pinScope: 'app' })}
            className={`p-3 rounded-xl border text-xs font-bold cursor-pointer ${
              draft.pinScope === 'app'
                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                : 'bg-[#0F172A] border-slate-700 text-slate-300'
            }`}
          >
            {t.pinScopeApp}
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1">{t.setPinLabel}</label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={draft.pinCode}
            onChange={(e) => setDraft({ ...draft, pinCode: e.target.value.replace(/\D/g, '') })}
            placeholder="1234"
            className="w-full px-3 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white font-mono tracking-widest"
          />
        </div>

        <button
          onClick={handleSave}
          className="w-full py-3 rounded-xl bg-[#0EA5E9] hover:bg-sky-400 text-slate-950 font-extrabold text-sm cursor-pointer"
        >
          {savedMsg ? t.savedToast : t.saveSettings}
        </button>
      </div>

      {/* Offline Privacy Guarantee */}
      <div className="bg-[#1E293B] rounded-2xl border border-emerald-500/30 p-5 space-y-2">
        <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
          <ShieldCheck className="w-5 h-5" />
          <span>{t.offlineBadge}</span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{t.privacyGuarantee}</p>
        <a
          href="./privacy.html"
          target="_blank"
          rel="noreferrer"
          className="inline-block text-xs font-bold text-sky-400 hover:underline pt-1"
        >
          {t.privacyLink} →
        </a>
      </div>
    </div>
  );
};
