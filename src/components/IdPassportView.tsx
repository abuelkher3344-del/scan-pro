import React, { useRef, useState } from 'react';
import { CreditCard, Download, Layers, Save, Shield, Upload } from 'lucide-react';
import { Lang, ScannedDocument } from '../types';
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
  const [watermarkText, setWatermarkText] = useState(lang === 'ar' ? 'نسخة للبنك فقط' : 'FOR BANK USE ONLY');
  const [useWatermark, setUseWatermark] = useState(true);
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
    const res = await mergeIdCardToA4(frontUrl, backUrl, mode, useWatermark ? watermarkText : undefined);
    setMerged(res);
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

  return (
    <div className="space-y-5">
      <div className="bg-[#1E293B] rounded-2xl border border-slate-700 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-white flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-sky-400" />
              {t.idModeTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">{t.idModeDesc}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setMode('id')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                mode === 'id' ? 'bg-sky-500 text-slate-950' : 'bg-[#0F172A] text-slate-300 border border-slate-700'
              }`}
            >
              {t.idCardType}
            </button>
            <button
              onClick={() => setMode('passport')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                mode === 'passport' ? 'bg-sky-500 text-slate-950' : 'bg-[#0F172A] text-slate-300 border border-slate-700'
              }`}
            >
              {t.passportType}
            </button>
          </div>
        </div>

        {/* Front & Back Slots */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Front */}
          <div className="bg-[#0F172A] rounded-2xl border border-dashed border-sky-500/50 p-4 flex flex-col items-center justify-center gap-3 min-h-[210px]">
            <span className="text-sm font-bold text-sky-400">{t.frontSide}</span>
            {frontUrl ? (
              <img src={frontUrl} alt="Front" className="max-h-40 rounded-lg border border-slate-700" />
            ) : (
              <div className="w-16 h-12 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-500">
                <CreditCard className="w-7 h-7" />
              </div>
            )}
            <button
              onClick={() => frontRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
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
          <div className="bg-[#0F172A] rounded-2xl border border-dashed border-slate-600 p-4 flex flex-col items-center justify-center gap-3 min-h-[210px]">
            <span className="text-sm font-bold text-slate-300">{t.backSide}</span>
            {backUrl ? (
              <img src={backUrl} alt="Back" className="max-h-40 rounded-lg border border-slate-700" />
            ) : (
              <div className="w-16 h-12 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-500">
                <CreditCard className="w-7 h-7" />
              </div>
            )}
            <button
              onClick={() => backRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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

        {/* Watermark Quick Toggle + Merge Button */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center pt-2">
          <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={useWatermark}
              onChange={(e) => setUseWatermark(e.target.checked)}
              className="w-4 h-4 accent-sky-500"
            />
            <Shield className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-semibold text-slate-200">{t.addWatermarkQuick}</span>
          </label>
          {useWatermark && (
            <input
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-slate-100 text-xs"
            />
          )}
          <button
            onClick={handleMerge}
            disabled={!frontUrl}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            {t.mergeToA4}
          </button>
        </div>
      </div>

      {/* Merged A4 Result */}
      {merged && (
        <div className="bg-[#1E293B] rounded-2xl border border-slate-700 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-white">{t.mergedPreview}</h2>
            <div className="flex gap-2">
              <button
                onClick={() => onSaveDocument(createMergedDoc())}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {t.exportMergedPdf}
              </button>
            </div>
          </div>
          <div className="flex justify-center bg-[#0F172A] p-4 rounded-xl">
            <img src={merged.dataUrl} alt="Merged A4" className="max-h-[58vh] rounded-lg shadow-md bg-white" />
          </div>
        </div>
      )}
    </div>
  );
};
