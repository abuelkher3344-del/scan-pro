import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crop,
  Eraser,
  FileText,
  PenTool,
  RotateCcw,
  Scan,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CropPoints,
  FilterPreset,
  Lang,
  SavedSignature,
  ScannedPage,
  WatermarkConfig,
} from '../types';
import { getT } from '../i18n';
import { defaultCrop, detectDocumentEdgesFromDataUrl, renderProcessedPage } from '../utils/imageEngine';

interface Props {
  page: ScannedPage;
  lang: Lang;
  savedSignatures: SavedSignature[];
  onSaveSignature: (sig: SavedSignature) => void;
  onDeleteSignature: (id: string) => void;
  onSavePage: (updated: ScannedPage) => void;
  onClose: () => void;
}

type EditorTab = 'crop' | 'filter' | 'watermark' | 'signature' | 'ocr';

export const PageEditorModal: React.FC<Props> = ({
  page,
  lang,
  savedSignatures,
  onSaveSignature,
  onDeleteSignature,
  onSavePage,
  onClose,
}) => {
  const t = getT(lang);
  const [tab, setTab] = useState<EditorTab>('filter');
  const [filter, setFilter] = useState<FilterPreset>(page.filter === 'high-contrast' ? 'receipt' : page.filter);
  const [brightness, setBrightness] = useState(page.brightness);
  const [contrast, setContrast] = useState(page.contrast);
  const [crop, setCrop] = useState<CropPoints>(page.crop || defaultCrop());
  const [cropApplied, setCropApplied] = useState<CropPoints | undefined>(page.crop);
  const [watermark, setWatermark] = useState<WatermarkConfig>(
    page.watermark || {
      enabled: false,
      text: lang === 'ar' ? 'نسخة للبنك فقط' : 'FOR BANK USE ONLY',
      color: '#2563EB',
      opacity: 0.28,
      size: 34,
      angle: -35,
      style: 'tiled',
    }
  );
  const [signature, setSignature] = useState(page.signature);
  const [previewUrl, setPreviewUrl] = useState(page.processedDataUrl);
  const [rendering, setRendering] = useState(false);

  // OCR state
  const [ocrLang, setOcrLang] = useState<'ara+eng' | 'ara' | 'eng'>('ara+eng');
  const [ocrText, setOcrText] = useState(page.ocrText || '');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  // Crop drag
  const cropBoxRef = useRef<HTMLDivElement>(null);
  const [draggingCorner, setDraggingCorner] = useState<keyof CropPoints | null>(null);

  // Signature pad
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    let active = true;
    setRendering(true);
    const timer = setTimeout(async () => {
      try {
        const res = await renderProcessedPage({
          originalDataUrl: page.originalDataUrl,
          rotation: page.rotation,
          filter,
          brightness,
          contrast,
          crop: cropApplied,
          watermark,
          signature,
        });
        if (active) setPreviewUrl(res.dataUrl);
      } finally {
        if (active) setRendering(false);
      }
    }, 60);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page.originalDataUrl, page.rotation, filter, brightness, contrast, cropApplied, watermark, signature]);

  const handlePointerMoveCrop = (e: React.PointerEvent) => {
    if (!draggingCorner || !cropBoxRef.current) return;
    const rect = cropBoxRef.current.getBoundingClientRect();
    const x = Math.min(0.99, Math.max(0.01, (e.clientX - rect.left) / rect.width));
    const y = Math.min(0.99, Math.max(0.01, (e.clientY - rect.top) / rect.height));
    setCrop((prev) => ({ ...prev, [draggingCorner]: { x, y } }));
  };

  const handleAutoDetectEdges = async () => {
    const detected = await detectDocumentEdgesFromDataUrl(page.originalDataUrl);
    setCrop(detected);
    setCropApplied(detected);
  };

  // Signature Pad drawing
  const getSigCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = sigCanvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const startSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = sigCanvasRef.current;
    if (!c) return;
    c.setPointerCapture(e.pointerId);
    const ctx = c.getContext('2d')!;
    const pt = getSigCoords(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
  };

  const moveSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !sigCanvasRef.current) return;
    const ctx = sigCanvasRef.current.getContext('2d')!;
    const pt = getSigCoords(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endSigDraw = () => {
    isDrawingRef.current = false;
  };

  const clearSigPad = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
  };

  const saveDrawnSignature = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    const dataUrl = c.toDataURL('image/png');
    const newSig: SavedSignature = {
      id: `sig-${Date.now()}`,
      name: `${lang === 'ar' ? 'توقيع' : 'Signature'} ${savedSignatures.length + 1}`,
      dataUrl,
      createdAt: Date.now(),
    };
    onSaveSignature(newSig);
    setSignature({
      id: newSig.id,
      signatureDataUrl: dataUrl,
      x: 0.5,
      y: 0.82,
      width: 0.28,
    });
    clearSigPad();
  };

  const runOfflineOcr = async () => {
    setOcrLoading(true);
    setOcrProgress(5);
    try {
      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(previewUrl, ocrLang, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setOcrProgress(Math.round(m.progress * 100));
          }
        },
      });
      setOcrText(result.data.text.trim());
    } catch (err) {
      setOcrText(
        lang === 'ar'
          ? 'تعذّر تشغيل محرك OCR (تأكد من توفر ملفات اللغة أو الاتصال الأولي لتحميل نموذج اللغة وتخزينه أوفلاين).'
          : 'OCR engine could not load language data. First run caches language files locally for offline use.'
      );
      console.error(err);
    } finally {
      setOcrLoading(false);
    }
  };

  const handleCopyOcr = async () => {
    if (!ocrText) return;
    try {
      await navigator.clipboard.writeText(ocrText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard fallback
    }
  };

  const handleFinalSave = async () => {
    const res = await renderProcessedPage({
      originalDataUrl: page.originalDataUrl,
      rotation: page.rotation,
      filter,
      brightness,
      contrast,
      crop: cropApplied,
      watermark,
      signature,
    });
    onSavePage({
      ...page,
      filter,
      brightness,
      contrast,
      crop: cropApplied,
      watermark,
      signature,
      ocrText,
      processedDataUrl: res.dataUrl,
      width: res.width,
      height: res.height,
    });
  };

  const tabs: { id: EditorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'crop', label: t.tabCrop, icon: <Crop className="w-4 h-4" /> },
    { id: 'filter', label: t.tabFilter, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'watermark', label: t.tabWatermark, icon: <Shield className="w-4 h-4" /> },
    { id: 'signature', label: t.tabSignature, icon: <PenTool className="w-4 h-4" /> },
    { id: 'ocr', label: t.tabOcr, icon: <FileText className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-[#F8FAFC] dark:bg-[#0F172A] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white dark:bg-[#1E293B] border-b border-[#E2E8F0] dark:border-slate-700 shadow-xs">
        <div className="flex items-center gap-2">
          <Sliders className="w-5 h-5 text-[#2563EB]" />
          <h2 className="font-extrabold text-base text-[#0F172A] dark:text-slate-100">{t.editorTitle}</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-sm font-bold flex items-center gap-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
            {t.cancel}
          </button>
          <button
            onClick={handleFinalSave}
            className="px-4 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <Check className="w-4 h-4" />
            {t.applyChanges}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto px-4 py-2 bg-white dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-slate-800">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[#2563EB] text-white'
                : 'bg-[#F8FAFC] dark:bg-[#1E293B] text-slate-600 dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700 hover:border-blue-300'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Split Body */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
        {/* Preview Column */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-4 min-h-[300px]">
          {tab === 'crop' ? (
            <div
              ref={cropBoxRef}
              onPointerMove={handlePointerMoveCrop}
              onPointerUp={() => setDraggingCorner(null)}
              onPointerLeave={() => setDraggingCorner(null)}
              className="relative inline-block max-h-[60vh] select-none touch-none"
            >
              <img
                src={page.originalDataUrl}
                alt="Crop Source"
                className="max-h-[60vh] w-auto rounded-lg block pointer-events-none"
              />
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <polygon
                  points={`${crop.tl.x * 100},${crop.tl.y * 100} ${crop.tr.x * 100},${crop.tr.y * 100} ${crop.br.x * 100},${crop.br.y * 100} ${crop.bl.x * 100},${crop.bl.y * 100}`}
                  fill="rgba(37, 99, 235, 0.16)"
                  stroke="#2563EB"
                  strokeWidth="0.9"
                />
              </svg>
              {(['tl', 'tr', 'br', 'bl'] as (keyof CropPoints)[]).map((corner) => (
                <button
                  key={corner}
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingCorner(corner);
                  }}
                  style={{
                    left: `${crop[corner].x * 100}%`,
                    top: `${crop[corner].y * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#2563EB] border-2 border-white shadow-md cursor-grab active:cursor-grabbing"
                  aria-label={corner}
                />
              ))}
            </div>
          ) : (
            <div className="relative flex items-center justify-center">
              <img
                src={previewUrl}
                alt="Processed Preview"
                className="max-h-[62vh] w-auto rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white shadow-sm"
              />
              {rendering && (
                <span className="absolute bottom-3 px-3 py-1 rounded-full bg-[#2563EB] text-white text-xs font-bold shadow">
                  ...
                </span>
              )}
            </div>
          )}
        </div>

        {/* Controls Column */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-4 space-y-4 overflow-y-auto">
          {tab === 'crop' && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'ar'
                  ? 'اسحب النقاط الأربع على زوايا الورقة أو اضغط التحديد التلقائي لتعديل الميلان وفرد المستند.'
                  : 'Drag the 4 corner points onto the paper corners or click Auto-Detect to flatten perspective.'}
              </p>
              <button
                onClick={handleAutoDetectEdges}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-500/40 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Scan className="w-4 h-4" />
                {t.autoDetectEdges}
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setCropApplied(crop)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-sm cursor-pointer"
                >
                  {t.applyCrop}
                </button>
                <button
                  onClick={() => {
                    setCrop(defaultCrop());
                    setCropApplied(undefined);
                  }}
                  className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {t.resetCrop}
                </button>
              </div>
            </div>
          )}

          {tab === 'filter' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['magic', t.filterMagic],
                    ['receipt', t.filterReceipt],
                    ['bw', t.filterBw],
                    ['original', t.filterOriginal],
                  ] as [FilterPreset, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setFilter(id)}
                    className={`p-3 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      filter === id
                        ? 'bg-blue-50 dark:bg-blue-500/20 border-[#2563EB] text-[#2563EB] dark:text-sky-300'
                        : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-3 pt-2 border-t border-[#E2E8F0] dark:border-slate-700">
                <div>
                  <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    <span>{t.brightness}</span>
                    <span className="font-mono">{brightness}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    <span>{t.contrast}</span>
                    <span className="font-mono">{contrast}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'watermark' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 cursor-pointer">
                <span className="font-bold text-sm text-[#0F172A] dark:text-slate-100">{t.watermarkEnable}</span>
                <input
                  type="checkbox"
                  checked={watermark.enabled}
                  onChange={(e) => setWatermark({ ...watermark, enabled: e.target.checked })}
                  className="w-5 h-5 accent-[#2563EB]"
                />
              </label>

              {/* Watermark vs Official Stamp Style */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setWatermark({ ...watermark, style: 'tiled', enabled: true })}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    (watermark.style || 'tiled') === 'tiled'
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
                  }`}
                >
                  {t.watermarkStyleTiled}
                </button>
                <button
                  onClick={() => setWatermark({ ...watermark, style: 'stamp', opacity: Math.max(0.6, watermark.opacity), enabled: true })}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    watermark.style === 'stamp'
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
                  }`}
                >
                  {t.watermarkStyleStamp}
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.watermarkText}</label>
                <input
                  type="text"
                  value={watermark.text}
                  onChange={(e) => setWatermark({ ...watermark, text: e.target.value, enabled: true })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-sm focus:outline-none focus:border-[#2563EB]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[t.watermarkPreset1, t.watermarkPreset2, t.watermarkPreset3, t.watermarkPreset4].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setWatermark({ ...watermark, text: preset, enabled: true })}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-[#2563EB] dark:text-sky-300 border border-blue-200 dark:border-slate-700 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                    <span>{t.watermarkOpacity}</span>
                    <span>{Math.round(watermark.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.08}
                    max={0.85}
                    step={0.02}
                    value={watermark.opacity}
                    onChange={(e) => setWatermark({ ...watermark, opacity: Number(e.target.value) })}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                    <span>{t.watermarkSize}</span>
                    <span>{watermark.size}</span>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={60}
                    value={watermark.size}
                    onChange={(e) => setWatermark({ ...watermark, size: Number(e.target.value) })}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2">{t.watermarkColor}</span>
                <div className="flex gap-2">
                  {['#2563EB', '#EF4444', '#10B981', '#0F172A', '#F59E0B'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setWatermark({ ...watermark, color: c, enabled: true })}
                      style={{ backgroundColor: c }}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                        watermark.color === c ? 'border-[#0F172A] dark:border-white scale-110' : 'border-slate-300'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'signature' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">{t.drawSignature}</p>
                <canvas
                  ref={sigCanvasRef}
                  width={520}
                  height={170}
                  onPointerDown={startSigDraw}
                  onPointerMove={moveSigDraw}
                  onPointerUp={endSigDraw}
                  onPointerLeave={endSigDraw}
                  className="w-full h-36 bg-white rounded-xl border-2 border-dashed border-[#2563EB]/60 touch-none cursor-crosshair"
                />
                <div className="flex gap-2">
                  <button
                    onClick={clearSigPad}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Eraser className="w-4 h-4" />
                    {t.clearCanvas}
                  </button>
                  <button
                    onClick={saveDrawnSignature}
                    className="flex-1 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {t.saveSignature}
                  </button>
                </div>
              </div>

              {savedSignatures.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-slate-700">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.savedSignatures}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {savedSignatures.map((s) => (
                      <div
                        key={s.id}
                        className="p-2 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 flex flex-col gap-1.5"
                      >
                        <img src={s.dataUrl} alt={s.name} className="h-12 object-contain bg-white rounded p-1" />
                        <div className="flex gap-1">
                          <button
                            onClick={() =>
                              setSignature({
                                id: s.id,
                                signatureDataUrl: s.dataUrl,
                                x: 0.5,
                                y: 0.82,
                                width: 0.28,
                              })
                            }
                            className="flex-1 py-1 rounded-lg bg-blue-50 dark:bg-sky-500/20 text-[#2563EB] dark:text-sky-300 text-xs font-bold cursor-pointer"
                          >
                            {t.placeOnPage}
                          </button>
                          <button
                            onClick={() => onDeleteSignature(s.id)}
                            className="p-1 rounded-lg bg-rose-50 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer"
                            aria-label="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {signature && (
                <div className="space-y-3 p-3 rounded-xl bg-blue-50/70 dark:bg-[#0F172A] border border-blue-200 dark:border-sky-500/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#2563EB] dark:text-sky-400">{t.tabSignature}</span>
                    <button
                      onClick={() => setSignature(undefined)}
                      className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      {t.removeSignature}
                    </button>
                  </div>
                  <div>
                    <span className="text-xs text-slate-600 dark:text-slate-400">{t.sigSize}</span>
                    <input
                      type="range"
                      min={0.12}
                      max={0.55}
                      step={0.02}
                      value={signature.width}
                      onChange={(e) => setSignature({ ...signature, width: Number(e.target.value) })}
                      className="w-full accent-[#2563EB]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-xs text-slate-600 dark:text-slate-400">{t.sigPosX}</span>
                      <input
                        type="range"
                        min={0.1}
                        max={0.9}
                        step={0.02}
                        value={signature.x}
                        onChange={(e) => setSignature({ ...signature, x: Number(e.target.value) })}
                        className="w-full accent-[#2563EB]"
                      />
                    </div>
                    <div>
                      <span className="text-xs text-slate-600 dark:text-slate-400">{t.sigPosY}</span>
                      <input
                        type="range"
                        min={0.1}
                        max={0.92}
                        step={0.02}
                        value={signature.y}
                        onChange={(e) => setSignature({ ...signature, y: Number(e.target.value) })}
                        className="w-full accent-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'ocr' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <select
                  value={ocrLang}
                  onChange={(e) => setOcrLang(e.target.value as 'ara+eng' | 'ara' | 'eng')}
                  className="px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-sm font-semibold"
                >
                  <option value="ara+eng">العربية + English</option>
                  <option value="ara">العربية فقط</option>
                  <option value="eng">English Only</option>
                </select>
                <button
                  onClick={runOfflineOcr}
                  disabled={ocrLoading}
                  className="flex-1 py-2 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
                >
                  {ocrLoading ? `${t.ocrRunning} ${ocrProgress}%` : t.ocrRun}
                </button>
              </div>
              <textarea
                rows={10}
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder={lang === 'ar' ? 'سيظهر النص المستخرج هنا...' : 'Extracted text will appear here...'}
                className="w-full p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-sm leading-relaxed focus:outline-none focus:border-[#2563EB]"
              />
              <button
                onClick={handleCopyOcr}
                disabled={!ocrText}
                className="w-full py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                {copied ? t.ocrCopied : t.ocrCopy}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
