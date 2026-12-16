import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crop,
  Eraser,
  Eye,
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
import {
  defaultCrop,
  detectDocumentEdgesFromDataUrl,
  fullFrameCrop,
  renderProcessedPage,
  renderRotatedBaseDataUrl,
} from '../utils/imageEngine';

export type EditorTab = 'crop' | 'filter' | 'watermark' | 'signature' | 'ocr';

interface Props {
  page: ScannedPage;
  lang: Lang;
  initialTab?: EditorTab;
  savedSignatures: SavedSignature[];
  onSaveSignature: (sig: SavedSignature) => void;
  onDeleteSignature: (id: string) => void;
  onSavePage: (updated: ScannedPage) => void;
  onClose: () => void;
}

function lerpPt(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export const PageEditorModal: React.FC<Props> = ({
  page,
  lang,
  initialTab = 'filter',
  savedSignatures,
  onSaveSignature,
  onDeleteSignature,
  onSavePage,
  onClose,
}) => {
  const t = getT(lang);
  const [tab, setTab] = useState<EditorTab>(initialTab);
  const [filter, setFilter] = useState<FilterPreset>(page.filter === 'high-contrast' ? 'receipt' : page.filter);
  const [brightness, setBrightness] = useState(page.brightness);
  const [contrast, setContrast] = useState(page.contrast);
  const [sharpness, setSharpness] = useState(page.sharpness ?? 15);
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
  const [rotatedBaseUrl, setRotatedBaseUrl] = useState(page.originalDataUrl);
  const [rendering, setRendering] = useState(false);
  const [compareOriginal, setCompareOriginal] = useState(false);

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
    renderRotatedBaseDataUrl(page.originalDataUrl, page.rotation, 1200).then((url) => {
      if (active) setRotatedBaseUrl(url);
    });
    return () => {
      active = false;
    };
  }, [page.originalDataUrl, page.rotation]);

  useEffect(() => {
    let active = true;
    setRendering(true);
    const timer = setTimeout(async () => {
      try {
        const res = await renderProcessedPage(
          {
            originalDataUrl: page.originalDataUrl,
            rotation: page.rotation,
            filter,
            brightness,
            contrast,
            sharpness,
            crop: cropApplied,
            watermark,
            signature,
          },
          960
        );
        if (active) setPreviewUrl(res.dataUrl);
      } finally {
        if (active) setRendering(false);
      }
    }, 60);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page.originalDataUrl, page.rotation, filter, brightness, contrast, sharpness, cropApplied, watermark, signature]);

  const handlePointerMoveCrop = (e: React.PointerEvent) => {
    if (!draggingCorner || !cropBoxRef.current) return;
    const rect = cropBoxRef.current.getBoundingClientRect();
    const x = Math.min(0.99, Math.max(0.01, (e.clientX - rect.left) / rect.width));
    const y = Math.min(0.99, Math.max(0.01, (e.clientY - rect.top) / rect.height));
    setCrop((prev) => ({ ...prev, [draggingCorner]: { x, y } }));
  };

  const handleAutoDetectEdges = async () => {
    const detected = await detectDocumentEdgesFromDataUrl(rotatedBaseUrl);
    setCrop(detected);
    setCropApplied(detected);
  };

  const handleTrim5Percent = () => {
    const trimmed: CropPoints = {
      tl: { x: 0.05, y: 0.05 },
      tr: { x: 0.95, y: 0.05 },
      br: { x: 0.95, y: 0.95 },
      bl: { x: 0.05, y: 0.95 },
    };
    setCrop(trimmed);
    setCropApplied(trimmed);
  };

  const handleFullFrame = () => {
    const full = fullFrameCrop();
    setCrop(full);
    setCropApplied(full);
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
    setRendering(true);
    try {
      const res = await renderProcessedPage(
        {
          originalDataUrl: page.originalDataUrl,
          rotation: page.rotation,
          filter,
          brightness,
          contrast,
          sharpness,
          crop: cropApplied,
          watermark,
          signature,
        },
        1750
      );
      onSavePage({
        ...page,
        filter,
        brightness,
        contrast,
        sharpness,
        crop: cropApplied,
        watermark,
        signature,
        ocrText,
        processedDataUrl: res.dataUrl,
        width: res.width,
        height: res.height,
      });
    } finally {
      setRendering(false);
    }
  };

  const tabs: { id: EditorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'crop', label: t.tabCrop, icon: <Crop className="w-4 h-4" /> },
    { id: 'filter', label: t.tabFilter, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'watermark', label: t.tabWatermark, icon: <Shield className="w-4 h-4" /> },
    { id: 'signature', label: t.tabSignature, icon: <PenTool className="w-4 h-4" /> },
    { id: 'ocr', label: t.tabOcr, icon: <FileText className="w-4 h-4" /> },
  ];

  const filterList: { id: FilterPreset; label: string; desc: string }[] = [
    { id: 'magic', label: t.filterMagic, desc: t.filterMagicDesc },
    { id: 'faded', label: t.filterFaded, desc: t.filterFadedDesc },
    { id: 'id-clarity', label: t.filterIdClarity, desc: t.filterIdClarityDesc },
    { id: 'receipt', label: t.filterReceipt, desc: t.filterReceiptDesc },
    { id: 'bw', label: t.filterBw, desc: t.filterBwDesc },
    { id: 'original', label: t.filterOriginal, desc: t.filterOriginalDesc },
  ];

  // Grid guide points inside crop quad
  const gTop1 = lerpPt(crop.tl, crop.tr, 1 / 3);
  const gTop2 = lerpPt(crop.tl, crop.tr, 2 / 3);
  const gBot1 = lerpPt(crop.bl, crop.br, 1 / 3);
  const gBot2 = lerpPt(crop.bl, crop.br, 2 / 3);
  const gLeft1 = lerpPt(crop.tl, crop.bl, 1 / 3);
  const gLeft2 = lerpPt(crop.tl, crop.bl, 2 / 3);
  const gRight1 = lerpPt(crop.tr, crop.br, 1 / 3);
  const gRight2 = lerpPt(crop.tr, crop.br, 2 / 3);

  const quadPoly = `${crop.tl.x * 100},${crop.tl.y * 100} ${crop.tr.x * 100},${crop.tr.y * 100} ${crop.br.x * 100},${crop.br.y * 100} ${crop.bl.x * 100},${crop.bl.y * 100}`;
  const maskPath = `M 0 0 H 100 V 100 H 0 Z M ${crop.tl.x * 100} ${crop.tl.y * 100} L ${crop.bl.x * 100} ${crop.bl.y * 100} L ${crop.br.x * 100} ${crop.br.y * 100} L ${crop.tr.x * 100} ${crop.tr.y * 100} Z`;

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
            disabled={rendering}
            className="px-4 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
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
        <div className="lg:col-span-7 flex flex-col items-center justify-center bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-4 min-h-[300px] gap-3">
          {tab === 'crop' ? (
            <div
              ref={cropBoxRef}
              onPointerMove={handlePointerMoveCrop}
              onPointerUp={() => setDraggingCorner(null)}
              onPointerLeave={() => setDraggingCorner(null)}
              className="relative inline-block max-h-[60vh] select-none touch-none"
            >
              <img
                src={rotatedBaseUrl}
                alt="Crop Source"
                className="max-h-[60vh] w-auto rounded-lg block pointer-events-none"
              />
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <path d={maskPath} fill="rgba(15, 23, 42, 0.48)" fillRule="evenodd" />
                <polygon
                  points={quadPoly}
                  fill="rgba(37, 99, 235, 0.08)"
                  stroke="#0EA5E9"
                  strokeWidth="0.9"
                />
                {/* 3x3 alignment grid inside document */}
                <line x1={gTop1.x * 100} y1={gTop1.y * 100} x2={gBot1.x * 100} y2={gBot1.y * 100} stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" strokeDasharray="1.5 1.5" />
                <line x1={gTop2.x * 100} y1={gTop2.y * 100} x2={gBot2.x * 100} y2={gBot2.y * 100} stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" strokeDasharray="1.5 1.5" />
                <line x1={gLeft1.x * 100} y1={gLeft1.y * 100} x2={gRight1.x * 100} y2={gRight1.y * 100} stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" strokeDasharray="1.5 1.5" />
                <line x1={gLeft2.x * 100} y1={gLeft2.y * 100} x2={gRight2.x * 100} y2={gRight2.y * 100} stroke="rgba(255,255,255,0.55)" strokeWidth="0.35" strokeDasharray="1.5 1.5" />
              </svg>
              {draggingCorner && (
                <div className="absolute top-2 start-2 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-[11px] font-mono pointer-events-none">
                  {draggingCorner.toUpperCase()}: {Math.round(crop[draggingCorner].x * 100)}%, {Math.round(crop[draggingCorner].y * 100)}%
                </div>
              )}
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
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#2563EB] border-2 border-white shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing"
                  aria-label={corner}
                >
                  <span className="w-2 h-2 rounded-full bg-white" />
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="w-full flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {compareOriginal ? t.comparingOriginal : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setCompareOriginal((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    compareOriginal
                      ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                      : 'bg-[#F8FAFC] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-[#E2E8F0] dark:border-slate-700 hover:border-blue-300'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  {t.compareBeforeAfter}
                </button>
              </div>
              <div className="relative flex items-center justify-center">
                <img
                  src={compareOriginal ? rotatedBaseUrl : previewUrl}
                  alt="Processed Preview"
                  className="max-h-[58vh] w-auto rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white shadow-sm"
                />
                {rendering && !compareOriginal && (
                  <span className="absolute bottom-3 px-3 py-1 rounded-full bg-[#2563EB] text-white text-xs font-bold shadow">
                    ...
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Controls Column */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-4 space-y-4 overflow-y-auto">
          {tab === 'crop' && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'ar'
                  ? 'اسحب النقاط الأربع بدقة على زوايا الورقة أو البطاقة أو الباسبور أو الفاتورة، ثم اضغط تطبيق القص لفرد المستند وقص الزوائد الخارجية.'
                  : 'Drag the 4 corner points onto the document, card, passport, or invoice edges, then apply perspective crop to straighten and remove outer margins.'}
              </p>
              <button
                onClick={handleAutoDetectEdges}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-500/40 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Scan className="w-4 h-4" />
                {t.autoDetectEdges}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleFullFrame}
                  className="py-2 px-3 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t.fullFrameCrop}
                </button>
                <button
                  onClick={handleTrim5Percent}
                  className="py-2 px-3 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t.trimMargins5}
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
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
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                {filterList.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setFilter(item.id)}
                    className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
                      filter === item.id
                        ? 'bg-blue-50 dark:bg-blue-500/20 border-[#2563EB] text-[#2563EB] dark:text-sky-300'
                        : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-300'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-extrabold leading-snug">{item.label}</div>
                    <div className="text-[11px] opacity-80 mt-0.5 leading-snug">{item.desc}</div>
                  </button>
                ))}
              </div>

              <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-slate-700">
                <div>
                  <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    <span>{t.sharpness}</span>
                    <span className="font-mono">{sharpness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sharpness}
                    onChange={(e) => setSharpness(Number(e.target.value))}
                    className="w-full accent-[#10B981]"
                  />
                </div>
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
                <button
                  type="button"
                  onClick={() => {
                    setBrightness(0);
                    setContrast(0);
                    setSharpness(15);
                  }}
                  className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t.resetAdjustments}
                </button>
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
                  onClick={() =>
                    setWatermark({ ...watermark, style: 'stamp', opacity: Math.max(0.6, watermark.opacity), enabled: true })
                  }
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
