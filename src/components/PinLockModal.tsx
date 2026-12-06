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
        className="w-full max-w-sm bg-[#1E293B] border border-slate-700 rounded-2xl p-6 text-center space-y-4"
      >
        <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-400">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="font-extrabold text-lg text-white">{title}</h2>
        <p className="text-xs text-slate-400">{t.enterPin}</p>
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, ''));
            setError(false);
          }}
          className="w-full text-center tracking-[0.5em] text-2xl font-mono py-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white focus:outline-none focus:border-sky-400"
          placeholder="••••"
          autoFocus
        />
        {error && <p className="text-xs font-bold text-rose-400">{t.wrongPin}</p>}
        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-[#0EA5E9] hover:bg-sky-400 text-slate-950 font-extrabold text-sm cursor-pointer"
        >
          {t.unlock}
        </button>
      </form>
    </div>
  );
};
