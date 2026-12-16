import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CreditCard,
  Crop,
  Download,
  Layers,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  CameraFacingMode,
  FilterPreset,
  Lang,
  SavedSignature,
  ScannedDocument,
  ScannedPage,
} from '../types';
import { getT } from '../i18n';
import { getCameraErrorMessage, openCameraStream, stopMediaStream } from '../utils/cameraHelper';
import {
  detectDocumentEdgesFromDataUrl,
  fileToDataUrl,
  mergeIdCardToA4,
  renderProcessedPage,
} from '../utils/imageEngine';
import { EditorTab, PageEditorModal } from './PageEditorModal';

interface Props {
  lang: Lang;
  savedSignatures: SavedSignature[];
  onSaveSignature: (sig: SavedSignature) => void;
  onDeleteSignature: (id: string) => void;
  onSaveDocument: (doc: ScannedDocument) => void;
  onOpenExport: (doc: ScannedDocument) => void;
}

export const IdPassportView: React.FC<Props> = ({
  lang,
  savedSignatures,
  onSaveSignature,
  onDeleteSignature,
  onSaveDocument,
  onOpenExport,
}) => {
  const t = getT(lang);
  const [mode, setMode] = useState<'id' | 'passport'>('id');
  const [frontPage, setFrontPage] = useState<ScannedPage | null>(null);
  const [backPage, setBackPage] = useState<ScannedPage | null>(null);
  const [cardFilter, setCardFilter] = useState<FilterPreset>('id-clarity');
  const [watermarkText, setWatermarkText] = useState(lang === 'ar' ? 'نسخة للبنك فقط' : 'FOR BANK USE ONLY');
  const [useWatermark, setUseWatermark] = useState(true);
  const [merging, setMerging] = useState(false);
  const [merged, setMerged] = useState<{ dataUrl: string; width: number; height: number } | null>(null);
  const [editingSide, setEditingSide] = useState<{ side: 'front' | 'back'; tab: EditorTab } | null>(null);

  // Live Camera with Front/Rear Switch for ID / Passport
  const [cameraSide, setCameraSide] = useState<'front' | 'back' | null>(null);
  const [cameraFacing, setCameraFacing] = useState<CameraFacingMode>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(true);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const frontRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    setCameraSide(null);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const buildScannedSide = async (rawDataUrl: string, filterToUse: FilterPreset): Promise<ScannedPage> => {
    const crop = await detectDocumentEdgesFromDataUrl(rawDataUrl);
    const rendered = await renderProcessedPage({
      originalDataUrl: rawDataUrl,
      rotation: 0,
      filter: filterToUse,
      brightness: 0,
      contrast: 0,
      sharpness: filterToUse === 'id-clarity' ? 20 : 10,
      crop,
    });
    return {
      id: `side-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalDataUrl: rawDataUrl,
      processedDataUrl: rendered.dataUrl,
      rotation: 0,
      filter: filterToUse,
      brightness: 0,
      contrast: 0,
      sharpness: filterToUse === 'id-clarity' ? 20 : 10,
      crop,
      width: rendered.width,
      height: rendered.height,
    };
  };

  const startSideCamera = async (side: 'front' | 'back', facingOverride?: CameraFacingMode) => {
    const targetFacing = facingOverride || cameraFacing;
    setCameraError('');
    stopMediaStream(streamRef.current);
    streamRef.current = null;

    const result = await openCameraStream(targetFacing);
    if (!result.stream) {
      setCameraSide(null);
      setCameraError(getCameraErrorMessage(result.errorCode || 'unknown', lang));
      return;
    }

    streamRef.current = result.stream;
    setCameraFacing(result.actualFacing);
    setHasMultipleCameras(result.hasMultipleCameras);
    setCameraSide(side);

    setTimeout(() => {
      if (videoRef.current && streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }, 60);
  };

  const handleToggleFacing = async () => {
    const nextFacing: CameraFacingMode = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    if (cameraSide) {
      await startSideCamera(cameraSide, nextFacing);
    }
  };

  const captureSideFromCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !cameraSide) return;

    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d')!.drawImage(video, 0, 0);
    const dataUrl = c.toDataURL('image/jpeg', 0.92);
    const targetSide = cameraSide;
    stopCamera();

    const page = await buildScannedSide(dataUrl, cardFilter);
    if (targetSide === 'front') setFrontPage(page);
    else setBackPage(page);
    setMerged(null);
  };

  const handlePick = async (side: 'front' | 'back', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await fileToDataUrl(file);
    const page = await buildScannedSide(url, cardFilter);
    if (side === 'front') setFrontPage(page);
    else setBackPage(page);
    setMerged(null);
    e.target.value = '';
  };

  const handleFilterChange = async (preset: FilterPreset) => {
    setCardFilter(preset);
    if (frontPage) {
      const r = await renderProcessedPage({ ...frontPage, filter: preset });
      setFrontPage({ ...frontPage, filter: preset, processedDataUrl: r.dataUrl, width: r.width, height: r.height });
    }
    if (backPage) {
      const r = await renderProcessedPage({ ...backPage, filter: preset });
      setBackPage({ ...backPage, filter: preset, processedDataUrl: r.dataUrl, width: r.width, height: r.height });
    }
  };

  const handleMerge = async () => {
    if (!frontPage) return;
    setMerging(true);
    try {
      const res = await mergeIdCardToA4(
        frontPage.processedDataUrl,
        backPage?.processedDataUrl || null,
        mode,
        useWatermark ? watermarkText : undefined,
        cardFilter,
        true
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
    { id: 'id-clarity', label: t.filterIdClarity },
    { id: 'magic', label: t.filterMagic },
    { id: 'faded', label: t.filterFaded },
    { id: 'receipt', label: t.filterReceipt },
    { id: 'bw', label: t.filterBw },
    { id: 'original', label: t.filterOriginal },
  ];

  const editingPageObj =
    editingSide?.side === 'front' ? frontPage : editingSide?.side === 'back' ? backPage : null;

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

        {/* Camera Error Fallback */}
        {cameraError && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{cameraError}</span>
            <button
              type="button"
              onClick={() => (frontPage ? backRef.current?.click() : frontRef.current?.click())}
              className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {t.uploadNowFallback}
            </button>
          </div>
        )}

        {/* Live Camera Overlay for Front/Back ID or Passport */}
        {cameraSide && (
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border-2 border-[#2563EB] shadow-md">
            <div className="relative">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full max-h-[46vh] object-cover block ${cameraFacing === 'user' ? 'scale-x-[-1]' : ''}`}
              />
              {/* Alignment Frame */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-6">
                <div
                  className={`border-2 border-dashed border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] ${
                    mode === 'id' ? 'w-72 sm:w-96 aspect-[1.58/1]' : 'w-72 sm:w-96 aspect-[1.35/1]'
                  }`}
                />
              </div>

              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-slate-900/85 text-emerald-400 text-xs font-extrabold">
                  {cameraSide === 'front' ? t.frontSide : t.backSide}
                </span>
                <div className="flex items-center gap-1.5">
                  {hasMultipleCameras && (
                    <button
                      type="button"
                      onClick={handleToggleFacing}
                      className="px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                      {cameraFacing === 'environment' ? t.frontCamera : t.rearCamera}
                    </button>
                  )}
                  <button
                    onClick={stopCamera}
                    className="p-2 rounded-full bg-slate-900/85 text-white cursor-pointer"
                    aria-label="Close Camera"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-900 flex items-center justify-center">
              <button
                onClick={captureSideFromCamera}
                className="px-6 py-2.5 rounded-full bg-[#10B981] hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                {t.capturePage}
              </button>
            </div>
          </div>
        )}

        {/* Front & Back Slots */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Front */}
          <div className="bg-[#F8FAFC] dark:bg-[#0F172A] rounded-2xl border-2 border-dashed border-blue-300 dark:border-sky-500/50 p-4 flex flex-col items-center justify-center gap-3 min-h-[220px]">
            <span className="text-sm font-extrabold text-[#2563EB] dark:text-sky-400">{t.frontSide}</span>
            {frontPage ? (
              <img
                src={frontPage.processedDataUrl}
                alt="Front"
                className="max-h-40 rounded-lg border border-[#E2E8F0] shadow-xs bg-white"
              />
            ) : (
              <div className="w-16 h-12 rounded-xl bg-blue-50 dark:bg-slate-800 border border-blue-200 dark:border-slate-700 flex items-center justify-center text-[#2563EB]">
                <CreditCard className="w-7 h-7" />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => startSideCamera('front')}
                className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Camera className="w-4 h-4" />
                {t.openSideCamera}
              </button>
              <button
                type="button"
                onClick={() => frontRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-slate-600 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {t.captureOrUpload}
              </button>
              {frontPage && (
                <button
                  type="button"
                  onClick={() => setEditingSide({ side: 'front', tab: 'crop' })}
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 text-[#059669] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Crop className="w-4 h-4" />
                  {t.editSideCropClarify}
                </button>
              )}
            </div>
            <input
              ref={frontRef}
              type="file"
              accept="image/*"
              onChange={(e) => handlePick('front', e)}
              className="hidden"
            />
          </div>

          {/* Back */}
          <div className="bg-[#F8FAFC] dark:bg-[#0F172A] rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 p-4 flex flex-col items-center justify-center gap-3 min-h-[220px]">
            <span className="text-sm font-extrabold text-slate-700 dark:text-slate-300">{t.backSide}</span>
            {backPage ? (
              <img
                src={backPage.processedDataUrl}
                alt="Back"
                className="max-h-40 rounded-lg border border-[#E2E8F0] shadow-xs bg-white"
              />
            ) : (
              <div className="w-16 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                <CreditCard className="w-7 h-7" />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => startSideCamera('back')}
                className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Camera className="w-4 h-4" />
                {t.openSideCamera}
              </button>
              <button
                type="button"
                onClick={() => backRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-slate-700 dark:hover:bg-slate-600 text-[#0284C7] dark:text-white border border-sky-200 dark:border-slate-600 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {t.captureOrUpload}
              </button>
              {backPage && (
                <button
                  type="button"
                  onClick={() => setEditingSide({ side: 'back', tab: 'crop' })}
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 text-[#059669] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Crop className="w-4 h-4" />
                  {t.editSideCropClarify}
                </button>
              )}
            </div>
            <input
              ref={backRef}
              type="file"
              accept="image/*"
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
              onClick={() => handleFilterChange(f.id)}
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
            disabled={!frontPage || merging}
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

      {editingPageObj && editingSide && (
        <PageEditorModal
          page={editingPageObj}
          lang={lang}
          initialTab={editingSide.tab}
          savedSignatures={savedSignatures}
          onSaveSignature={onSaveSignature}
          onDeleteSignature={onDeleteSignature}
          onSavePage={(updated) => {
            if (editingSide.side === 'front') setFrontPage(updated);
            else setBackPage(updated);
            setMerged(null);
            setEditingSide(null);
          }}
          onClose={() => setEditingSide(null)}
        />
      )}
    </div>
  );
};
