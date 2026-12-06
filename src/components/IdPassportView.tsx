import React, { useRef, useState } from 'react';
import { CreditCard, Download, Layers, Save, Shield, Sparkles, Upload } from 'lucide-react';
import { FilterPreset, Lang, ScannedDocument } from '../types';
import { getT } from '../i18n';
import { fileToDataUrl, mergeIdCardToA4 } from '../utils/imageEngine';

interface Props {
  lang: Lang;
  onSaveDocument: (doc: ScannedDocument) => void;
  onOpenExport: (doc: ScannedDocument) => void;
}

export const IdPassportView: React.FC<Props> = ({ lang, onSaveDocument, onOpenExport }) => {
  const t = getT(lang);
  const [mode, setMode] = useState<'id' | 'passport'>('id');
  const [frontUrl, setFrontUrl] = useState<string | null>(null);
  const [backUrl, setBackUrl] = useState<string | null>(null);
  const [cardFilter, setCardFilter] = useState<FilterPreset>('magic');
  const [watermarkText, setWatermarkText] = useState(lang === 'ar' ? 'نسخة للبنك فقط' : 'FOR BANK USE ONLY');
  const [useWatermark, setUseWatermark] = useState(true);
  const [merging, setMerging] = useState(false);
  const [merged, setMerged] = useState<{ dataUrl: string; width: number; height: number } | null>(null);

  const frontRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLInputElement>(null);

  const handlePick = async (side: 'front' | 'back', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await fileToDataUrl(file);
    if (side === 'front') setFrontUrl(url);
    else setBackUrl(url);
    e.target.value = '';
  };

  const handleMerge = async () => {
    if (!frontUrl) return;
    setMerging(true);
    try {
      const res = await mergeIdCardToA4(
        frontUrl,
        backUrl,
        mode,
        useWatermark ? watermarkText : undefined,
        cardFilter
      );
      setMerged(res);
    } finally {
      setMerging(false);
    }
  };

  const createMergedDoc = (): ScannedDocument => ({
    id: `id-doc-${Date.now()}`,
    title: `${mode === 'id' ? t.idCardType : t.passportType} - ${new Date().toISOString().slice(0, 10)}`,
    folder: 'ids',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    pages: [
      {
        id: `pg-id-${Date.now()}`,
        originalDataUrl: merged!.dataUrl,
        processedDataUrl: merged!.dataUrl,
        rotation: 0,
        filter: 'original',
        brightness: 0,
        contrast: 0,
        width: merged!.width,
        height: merged!.height,
      },
    ],
  });

  const filters: { id: FilterPreset; label: string }[] = [
    { id: 'magic', label: t.filterMagic },
    { id: 'receipt', label: t.filterReceipt },
    { id: 'bw', label: t.filterBw },
    { id: 'original', label: t.filterOriginal },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A] dark:text-white flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-[#2563EB]" />
              {t.idModeTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">{t.idModeDesc}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setMode('id')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                mode === 'id'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              {t.idCardType}
            </button>
            <button
              onClick={() => setMode('passport')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                mode === 'passport'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              {t.passportType}
            </button>
          </div>
        </div>

        {/* Front & Back Slots */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Front */}
          <div className="bg-[#F8FAFC] dark:bg-[#0F172A] rounded-2xl border-2 border-dashed border-blue-300 dark:border-sky-500/50 p-4 flex flex-col items-center justify-center gap-3 min-h-[210px]">
            <span className="text-sm font-extrabold text-[#2563EB] dark:text-sky-400">{t.frontSide}</span>
            {frontUrl ? (
              <img src={frontUrl} alt="Front" className="max-h-40 rounded-lg border border-[#E2E8F0] shadow-xs" />
            ) : (
              <div className="w-16 h-12 rounded-xl bg-blue-50 dark:bg-slate-800 border border-blue-200 dark:border-slate-700 flex items-center justify-center text-[#2563EB]">
                <CreditCard className="w-7 h-7" />
              </div>
            )}
            <button
              onClick={() => frontRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Upload className="w-4 h-4" />
              {t.captureOrUpload}
            </button>
            <input
              ref={frontRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handlePick('front', e)}
              className="hidden"
            />
          </div>

          {/* Back */}
          <div className="bg-[#F8FAFC] dark:bg-[#0F172A] rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 p-4 flex flex-col items-center justify-center gap-3 min-h-[210px]">
            <span className="text-sm font-extrabold text-slate-700 dark:text-slate-300">{t.backSide}</span>
            {backUrl ? (
              <img src={backUrl} alt="Back" className="max-h-40 rounded-lg border border-[#E2E8F0] shadow-xs" />
            ) : (
              <div className="w-16 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                <CreditCard className="w-7 h-7" />
              </div>
            )}
            <button
              onClick={() => backRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-slate-700 dark:hover:bg-slate-600 text-[#0284C7] dark:text-white border border-sky-200 dark:border-slate-600 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {t.captureOrUpload}
            </button>
            <input
              ref={backRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handlePick('back', e)}
              className="hidden"
            />
          </div>
        </div>

        {/* Pro Clarification Filter Selector */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-[#0EA5E9]" />
            {t.enhanceCardFilter}:
          </span>
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => setCardFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                cardFilter === f.id
                  ? 'bg-[#0EA5E9] text-white border-[#0EA5E9]'
                  : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Watermark Quick Toggle + Merge Button */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center pt-1">
          <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={useWatermark}
              onChange={(e) => setUseWatermark(e.target.checked)}
              className="w-4 h-4 accent-[#2563EB]"
            />
            <Shield className="w-4 h-4 text-[#2563EB]" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{t.addWatermarkQuick}</span>
          </label>
          {useWatermark && (
            <input
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-xs font-semibold"
            />
          )}
          <button
            onClick={handleMerge}
            disabled={!frontUrl || merging}
            className="px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-40 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <Layers className="w-4 h-4" />
            {merging ? '...' : t.mergeToA4}
          </button>
        </div>
      </div>

      {/* Merged A4 Result */}
      {merged && (
        <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold text-[#0F172A] dark:text-white">{t.mergedPreview}</h2>
            <div className="flex gap-2">
              <button
                onClick={() => onSaveDocument(createMergedDoc())}
                className="px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-slate-700 dark:hover:bg-slate-600 text-[#2563EB] dark:text-white border border-blue-200 dark:border-slate-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {t.saveMergedToVault}
              </button>
              <button
                onClick={() => {
                  const doc = createMergedDoc();
                  onSaveDocument(doc);
                  onOpenExport(doc);
                }}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4" />
                {t.exportMergedPdf}
              </button>
            </div>
          </div>
          <div className="flex justify-center bg-[#F1F5F9] dark:bg-[#0F172A] p-4 rounded-xl">
            <img src={merged.dataUrl} alt="Merged A4" className="max-h-[58vh] rounded-lg shadow-md bg-white border border-[#E2E8F0]" />
          </div>
        </div>
      )}
    </div>
  );
};
