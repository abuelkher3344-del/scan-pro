import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { Lang } from '../types';
import { getT } from '../i18n';

interface Props {
  lang: Lang;
  title: string;
  expectedPin: string;
  onUnlock: () => void;
}

export const PinLockView: React.FC<Props> = ({ lang, title, expectedPin, onUnlock }) => {
  const t = getT(lang);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === expectedPin) {
      setError(false);
      onUnlock();
    } else {
      setError(true);
      setPin('');
    }
  };

  return (
    <div className="flex items-center justify-center py-12 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-sm p-6 text-center space-y-4"
      >
        <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-sky-500/15 border border-blue-200 dark:border-sky-500/40 flex items-center justify-center text-[#2563EB] dark:text-sky-400">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="font-extrabold text-lg text-[#0F172A] dark:text-white">{title}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t.enterPin}</p>
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, ''));
            setError(false);
          }}
          className="w-full text-center tracking-[0.5em] text-2xl font-mono py-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB]"
          placeholder="••••"
          autoFocus
        />
        {error && <p className="text-xs font-bold text-rose-500">{t.wrongPin}</p>}
        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-sm cursor-pointer shadow-xs"
        >
          {t.unlock}
        </button>
      </form>
    </div>
  );
};
