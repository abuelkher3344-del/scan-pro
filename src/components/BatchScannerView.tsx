import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Columns2,
  Crop,
  Download,
  Eye,
  EyeOff,
  FileText,
  Images,
  Receipt,
  RefreshCw,
  RotateCw,
  Save,
  Scan,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CameraFacingMode,
  CropPoints,
  FilterPreset,
  Lang,
  SavedSignature,
  ScannedDocument,
  ScannedPage,
  ScanMode,
  VaultFolder,
} from '../types';
import { getT } from '../i18n';
import { getCameraErrorMessage, openCameraStream, stopMediaStream } from '../utils/cameraHelper';
import {
  defaultCrop,
  detectDocumentEdgesFromDataUrl,
  detectDocumentEdgesFromSource,
  fileToDataUrl,
  renderProcessedPage,
  splitPageIntoTwo,
} from '../utils/imageEngine';
import { EditorTab, PageEditorModal } from './PageEditorModal';

interface Props {
  lang: Lang;
  initialDoc: ScannedDocument | null;
  savedSignatures: SavedSignature[];
  onSaveSignature: (sig: SavedSignature) => void;
  onDeleteSignature: (id: string) => void;
  onSaveDocument: (doc: ScannedDocument) => void;
  onOpenExport: (doc: ScannedDocument) => void;
}

export const BatchScannerView: React.FC<Props> = ({
  lang,
  initialDoc,
  savedSignatures,
  onSaveSignature,
  onDeleteSignature,
  onSaveDocument,
  onOpenExport,
}) => {
  const t = getT(lang);
  const [docId, setDocId] = useState(initialDoc?.id || `doc-${Date.now()}`);
  const [title, setTitle] = useState(
    initialDoc?.title || `${lang === 'ar' ? 'مستند ممسوح' : 'Scanned Doc'} ${new Date().toISOString().slice(0, 10)}`
  );
  const [folder, setFolder] = useState<Exclude<VaultFolder, 'all'>>(initialDoc?.folder || 'invoices');
  const [scanMode, setScanMode] = useState<ScanMode>('document');
  const [pages, setPages] = useState<ScannedPage[]>(initialDoc?.pages || []);
  const [editingTarget, setEditingTarget] = useState<{ id: string; tab: EditorTab } | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterPreset>('magic');
  const [autoCrop, setAutoCrop] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [dragOverFiles, setDragOverFiles] = useState(false);

  // Live Batch Camera + Front/Rear Switch + Auto-Edge Overlay state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacingMode>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(true);
  const [cameraError, setCameraError] = useState('');
  const [liveQuad, setLiveQuad] = useState<CropPoints>(defaultCrop());
  const [flashPulse, setFlashPulse] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stripEndRef = useRef<HTMLDivElement>(null);

  // Drag reorder
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    if (initialDoc) {
      setDocId(initialDoc.id);
      setTitle(initialDoc.title);
      setFolder(initialDoc.folder);
      setPages(initialDoc.pages);
    }
  }, [initialDoc]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Periodic live edge detection overlay while camera is active
  useEffect(() => {
    if (!cameraOpen || !autoCrop) return;
    const interval = setInterval(() => {
      const video = videoRef.current;
      if (video && video.videoWidth > 0 && video.readyState >= 2) {
        const detected = detectDocumentEdgesFromSource(video);
        setLiveQuad(detected);
      }
    }, 240);
    return () => clearInterval(interval);
  }, [cameraOpen, autoCrop]);

  const stopCamera = () => {
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    setCameraOpen(false);
  };

  const startCamera = async (facingOverride?: CameraFacingMode) => {
    const targetFacing = facingOverride || cameraFacing;
    setCameraError('');
    stopMediaStream(streamRef.current);
    streamRef.current = null;

    const result = await openCameraStream(targetFacing);
    if (!result.stream) {
      setCameraOpen(false);
      setCameraError(getCameraErrorMessage(result.errorCode || 'unknown', lang));
      return;
    }

    streamRef.current = result.stream;
    setCameraFacing(result.actualFacing);
    setHasMultipleCameras(result.hasMultipleCameras);
    setCameraOpen(true);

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
    if (cameraOpen) {
      await startCamera(nextFacing);
    }
  };

  const handleSelectScanMode = (mode: ScanMode) => {
    setScanMode(mode);
    if (mode === 'book') {
      setFolder('books');
      setActiveFilter('magic');
      if (!initialDoc) {
        setTitle(`${lang === 'ar' ? 'كتاب وصفحات' : 'Book Scan'} ${new Date().toISOString().slice(0, 10)}`);
      }
    } else if (mode === 'invoice') {
      setFolder('invoices');
      setActiveFilter('faded');
      if (!initialDoc) {
        setTitle(`${lang === 'ar' ? 'فواتير وإيصالات' : 'Invoices'} ${new Date().toISOString().slice(0, 10)}`);
      }
    } else {
      setFolder('contracts');
      setActiveFilter('magic');
    }
  };

  const addDataUrlPage = async (rawDataUrl: string, detectedQuad?: CropPoints) => {
    setProcessing(true);
    try {
      const cropToUse = autoCrop ? detectedQuad || (await detectDocumentEdgesFromDataUrl(rawDataUrl)) : undefined;
      const rendered = await renderProcessedPage({
        originalDataUrl: rawDataUrl,
        rotation: 0,
        filter: activeFilter,
        brightness: 0,
        contrast: 0,
        sharpness: activeFilter === 'faded' ? 35 : 15,
        crop: cropToUse,
      });
      const newPage: ScannedPage = {
        id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        originalDataUrl: rawDataUrl,
        processedDataUrl: rendered.dataUrl,
        rotation: 0,
        filter: activeFilter,
        brightness: 0,
        contrast: 0,
        sharpness: activeFilter === 'faded' ? 35 : 15,
        crop: cropToUse,
        width: rendered.width,
        height: rendered.height,
      };
      setPages((prev) => [...prev, newPage]);
      setTimeout(() => stripEndRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' }), 50);
    } finally {
      setProcessing(false);
    }
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    setFlashPulse(true);
    setTimeout(() => setFlashPulse(false), 180);

    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    // Capture un-mirrored readable text even when previewing front camera
    c.getContext('2d')!.drawImage(video, 0, 0);
    const detected = autoCrop ? detectDocumentEdgesFromSource(c) : undefined;
    await addDataUrlPage(c.toDataURL('image/jpeg', 0.92), detected);
  };

  const importImageFiles = async (files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith('image/'));
    for (const file of valid) {
      const dataUrl = await fileToDataUrl(file);
      await addDataUrlPage(dataUrl);
    }
  };

  const handleGalleryImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await importImageFiles(files);
    e.target.value = '';
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverFiles(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      await importImageFiles(files);
    }
  };

  const applyFilterToAll = async (preset: FilterPreset) => {
    setActiveFilter(preset);
    if (pages.length === 0) return;
    setProcessing(true);
    try {
      const updated = await Promise.all(
        pages.map(async (p) => {
          const r = await renderProcessedPage({ ...p, filter: preset });
          return { ...p, filter: preset, processedDataUrl: r.dataUrl, width: r.width, height: r.height };
        })
      );
      setPages(updated);
    } finally {
      setProcessing(false);
    }
  };

  const rotatePage = async (id: string) => {
    const target = pages.find((p) => p.id === id);
    if (!target) return;
    const nextRot = (target.rotation + 90) % 360;
    const rendered = await renderProcessedPage({ ...target, rotation: nextRot });
    setPages((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, rotation: nextRot, processedDataUrl: rendered.dataUrl, width: rendered.width, height: rendered.height }
          : p
      )
    );
  };

  const toggleExcludePage = (id: string) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, excludedFromPdf: !p.excludedFromPdf } : p)));
  };

  const handleSplitBookPage = async (id: string) => {
    const index = pages.findIndex((p) => p.id === id);
    if (index === -1) return;
    setProcessing(true);
    try {
      const [p1, p2] = await splitPageIntoTwo(pages[index], lang === 'ar');
      setPages((prev) => {
        const copy = [...prev];
        copy.splice(index, 1, p1, p2);
        return copy;
      });
    } finally {
      setProcessing(false);
    }
  };

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setPages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  };

  const includedPagesCount = pages.filter((p) => !p.excludedFromPdf).length;

  const buildDocObject = (): ScannedDocument => ({
    id: docId,
    title: title.trim() || 'ScanPro Document',
    folder,
    createdAt: initialDoc?.createdAt || Date.now(),
    updatedAt: Date.now(),
    pages,
  });

  const handleSave = () => {
    if (pages.length === 0) return;
    onSaveDocument(buildDocObject());
  };

  const handleExport = () => {
    if (includedPagesCount === 0) return;
    const doc = buildDocObject();
    onSaveDocument(doc);
    onOpenExport(doc);
  };

  const editingPage = editingTarget ? pages.find((p) => p.id === editingTarget.id) || null : null;

  const quickFilters: { id: FilterPreset; label: string }[] = [
    { id: 'magic', label: t.filterMagic },
    { id: 'faded', label: t.filterFaded },
    { id: 'id-clarity', label: t.filterIdClarity },
    { id: 'receipt', label: t.filterReceipt },
    { id: 'bw', label: t.filterBw },
    { id: 'original', label: t.filterOriginal },
  ];

  const scanModes: { id: ScanMode; label: string; icon: React.ReactNode }[] = [
    { id: 'document', label: t.scanModeDoc, icon: <FileText className="w-4 h-4" /> },
    { id: 'book', label: t.scanModeBook, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'invoice', label: t.scanModeInvoice, icon: <Receipt className="w-4 h-4" /> },
  ];

  return (
    <div
      className="space-y-4"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOverFiles(true);
        }
      }}
      onDragLeave={() => setDragOverFiles(false)}
      onDrop={handleDropFiles}
    >
      {/* Header & Smart Capture Controls */}
      <div
        className={`bg-white dark:bg-[#1E293B] rounded-2xl border shadow-sm p-4 sm:p-5 space-y-4 transition-colors ${
          dragOverFiles ? 'border-[#2563EB] bg-blue-50/40 dark:bg-blue-950/20' : 'border-[#E2E8F0] dark:border-slate-700'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A] dark:text-white flex items-center gap-2">
              <Scan className="w-6 h-6 text-[#2563EB]" />
              {t.batchScannerTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t.batchScannerDesc}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-[#2563EB] dark:text-sky-300 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={autoCrop}
                onChange={(e) => setAutoCrop(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#2563EB]"
              />
              {t.autoCropToggle}
            </label>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[#10B981] font-extrabold text-xs">
              {includedPagesCount}/{pages.length} {t.includedForPdf}
            </span>
          </div>
        </div>

        {/* Scan Mode Selector (Documents / Book / Faded Invoices) */}
        <div className="grid grid-cols-3 gap-2">
          {scanModes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleSelectScanMode(m.id)}
              className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                scanMode === m.id
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                  : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:border-blue-300'
              }`}
            >
              {m.icon}
              <span className="truncate">{m.label}</span>
            </button>
          ))}
        </div>

        {/* Primary Capture & Upload Buttons + Front/Rear Camera Switch */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <button
            onClick={() => (cameraOpen ? stopCamera() : startCamera())}
            className="sm:col-span-5 py-3.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
          >
            {cameraOpen ? <X className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
            {cameraOpen ? t.closeCamera : t.openCamera}
          </button>

          <button
            type="button"
            onClick={handleToggleFacing}
            className="sm:col-span-3 py-3.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-[#E2E8F0] dark:border-slate-600 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            title={t.switchCamera}
          >
            <RefreshCw className="w-4 h-4 text-[#2563EB]" />
            {cameraFacing === 'environment' ? t.rearCamera : t.frontCamera}
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="sm:col-span-4 py-3.5 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-slate-600 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Images className="w-5 h-5" />
            {t.importGallery}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleGalleryImport}
            className="hidden"
          />
        </div>

        <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
          <Upload className="w-3.5 h-3.5" />
          <span>{t.dropHint}</span>
        </div>

        {/* One-Click Clarifier Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Sparkles className="w-4 h-4 text-[#0EA5E9] shrink-0" />
          {quickFilters.map((f) => (
            <button
              key={f.id}
              onClick={() => applyFilterToAll(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                activeFilter === f.id
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-[#F8FAFC] dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:border-blue-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {processing && (
          <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-[#2563EB] dark:text-sky-300 text-xs font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 animate-spin" />
            {t.processingPage}
          </div>
        )}

        {/* Safe Camera Fallback Banner with Direct Upload Button */}
        {cameraError && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span>{cameraError}</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {t.uploadNowFallback}
            </button>
          </div>
        )}

        {/* Live Continuous Auto-Batch Camera with Real-Time Edge Detection Frame & Numbered Thumbnail Strip */}
        {cameraOpen && (
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border-2 border-[#2563EB] shadow-md">
            <div className="relative">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full max-h-[54vh] object-cover block ${cameraFacing === 'user' ? 'scale-x-[-1]' : ''}`}
              />
              {flashPulse && <div className="absolute inset-0 bg-white/70 pointer-events-none" />}

              {/* Live Auto Edge Detection SVG Overlay */}
              {autoCrop && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  <polygon
                    points={`${liveQuad.tl.x * 100},${liveQuad.tl.y * 100} ${liveQuad.tr.x * 100},${liveQuad.tr.y * 100} ${liveQuad.br.x * 100},${liveQuad.br.y * 100} ${liveQuad.bl.x * 100},${liveQuad.bl.y * 100}`}
                    fill="rgba(14, 165, 233, 0.14)"
                    stroke="#0EA5E9"
                    strokeWidth="0.9"
                  />
                  {[liveQuad.tl, liveQuad.tr, liveQuad.br, liveQuad.bl].map((pt, idx) => (
                    <circle key={idx} cx={pt.x * 100} cy={pt.y * 100} r="1.8" fill="#10B981" stroke="#FFFFFF" strokeWidth="0.5" />
                  ))}
                </svg>
              )}

              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-slate-900/85 text-emerald-400 text-xs font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {autoCrop ? t.autoEdgeActive : `${t.capturedPages}: ${pages.length}`}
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

            {/* Seamless Auto-Batch Bottom Strip: Numbered Thumbnails + Instant Shutter */}
            <div className="p-3 bg-slate-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto flex-1 py-0.5">
                {pages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setEditingTarget({ id: p.id, tab: 'filter' })}
                    className={`relative w-11 h-14 rounded-lg overflow-hidden border-2 shrink-0 bg-white cursor-pointer ${
                      p.excludedFromPdf ? 'border-slate-500 opacity-50' : 'border-[#0EA5E9]'
                    }`}
                    title={`${t.pageLabel} ${idx + 1}`}
                  >
                    <img src={p.processedDataUrl} alt={`${t.pageLabel} ${idx + 1}`} className="w-full h-full object-cover" />
                    <span className="absolute bottom-0 inset-x-0 bg-[#2563EB] text-white text-[10px] font-extrabold text-center leading-tight">
                      {idx + 1}
                    </span>
                  </button>
                ))}
                <div ref={stripEndRef} />
              </div>

              <button
                onClick={captureFromCamera}
                disabled={processing}
                className="px-5 py-3 rounded-full bg-[#10B981] hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-sm flex items-center gap-2 cursor-pointer shrink-0 shadow-sm"
              >
                <Camera className="w-5 h-5" />
                {t.capturePage}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Document Metadata & Save/Export Bar */}
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">{t.docTitleLabel}</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-sm font-semibold focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">{t.docFolderLabel}</label>
          <select
            value={folder}
            onChange={(e) => setFolder(e.target.value as Exclude<VaultFolder, 'all'>)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-sm font-semibold"
          >
            <option value="invoices">{t.folderInvoices}</option>
            <option value="books">{t.folderBooks}</option>
            <option value="ids">{t.folderIds}</option>
            <option value="contracts">{t.folderContracts}</option>
            <option value="cvs">{t.folderCvs}</option>
          </select>
        </div>
        <div className="md:col-span-4 flex gap-2">
          <button
            onClick={handleSave}
            disabled={pages.length === 0}
            className="flex-1 py-2.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 text-[#2563EB] dark:text-white border border-blue-200 dark:border-slate-600 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {t.saveToVault}
          </button>
          <button
            onClick={handleExport}
            disabled={includedPagesCount === 0}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-40 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {t.exportCenter}
          </button>
        </div>
      </div>

      {/* Ordered PDF Draft Grid (صفحة 1، صفحة 2، صفحة 3...) */}
      {pages.length > 0 && (
        <div className="space-y-3">
          {/* Quick Numbered Thumbnail Strip */}
          <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-bold">{t.dragReorderHint}</span>
              <span className="font-extrabold text-[#2563EB]">
                {includedPagesCount}/{pages.length} {t.pagesCount}
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {pages.map((p, index) => (
                <div
                  key={`strip-${p.id}`}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null) movePage(dragIndex, index);
                    setDragIndex(null);
                  }}
                  onClick={() => setEditingTarget({ id: p.id, tab: 'filter' })}
                  className={`relative w-16 h-22 rounded-xl overflow-hidden border-2 bg-[#F8FAFC] shrink-0 cursor-pointer transition-all ${
                    p.excludedFromPdf
                      ? 'border-rose-300 opacity-50 grayscale'
                      : 'border-[#E2E8F0] hover:border-[#2563EB]'
                  }`}
                >
                  <img src={p.processedDataUrl} alt={`${t.pageLabel} ${index + 1}`} className="w-full h-full object-cover" />
                  <span className="absolute top-1 start-1 px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white text-[10px] font-extrabold shadow-sm">
                    {t.pageLabel} {index + 1}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Full Page Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {pages.map((p, index) => (
              <div
                key={p.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) movePage(dragIndex, index);
                  setDragIndex(null);
                }}
                className={`bg-white dark:bg-[#1E293B] rounded-2xl border shadow-sm overflow-hidden flex flex-col transition-opacity ${
                  p.excludedFromPdf
                    ? 'border-rose-200 dark:border-rose-500/40 opacity-65'
                    : 'border-[#E2E8F0] dark:border-slate-700'
                }`}
              >
                <div
                  onClick={() => setEditingTarget({ id: p.id, tab: 'filter' })}
                  className="relative bg-[#F1F5F9] dark:bg-slate-900 aspect-[3/4] flex items-center justify-center p-2 cursor-pointer"
                >
                  <img
                    src={p.processedDataUrl}
                    alt={`${t.pageLabel} ${index + 1}`}
                    className={`max-h-full max-w-full object-contain rounded shadow-xs bg-white ${
                      p.excludedFromPdf ? 'grayscale opacity-70' : ''
                    }`}
                  />
                  <span className="absolute top-2 start-2 px-2.5 py-0.5 rounded-lg bg-[#2563EB] text-white text-xs font-extrabold shadow-xs">
                    {t.pageLabel} {index + 1}
                  </span>
                  {p.excludedFromPdf && (
                    <span className="absolute top-2 end-2 px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold shadow-xs">
                      {t.excludedBadge}
                    </span>
                  )}
                </div>

                <div className="p-2.5 space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => setEditingTarget({ id: p.id, tab: 'filter' })}
                      className="py-1.5 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 text-[#2563EB] dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      {t.editPage}
                    </button>
                    <button
                      onClick={() => setEditingTarget({ id: p.id, tab: 'crop' })}
                      className="py-1.5 px-2 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0284C7] dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      {t.quickCropBtn}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <button
                      onClick={() => movePage(index, index - 1)}
                      disabled={index === 0}
                      className="p-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-30 text-slate-700 dark:text-slate-200 border border-[#E2E8F0] dark:border-slate-700 cursor-pointer"
                      aria-label="Move Prev"
                    >
                      {lang === 'ar' ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => movePage(index, index + 1)}
                      disabled={index === pages.length - 1}
                      className="p-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-30 text-slate-700 dark:text-slate-200 border border-[#E2E8F0] dark:border-slate-700 cursor-pointer"
                      aria-label="Move Next"
                    >
                      {lang === 'ar' ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => rotatePage(p.id)}
                      className="p-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-[#E2E8F0] dark:border-slate-700 cursor-pointer"
                      title={t.rotate}
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleSplitBookPage(p.id)}
                      disabled={processing}
                      className="p-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#2563EB] dark:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 cursor-pointer"
                      title={t.splitBookPage}
                    >
                      <Columns2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => toggleExcludePage(p.id)}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        p.excludedFromPdf
                          ? 'bg-emerald-50 border-emerald-200 text-[#059669] dark:bg-emerald-500/20 dark:border-emerald-500/30 dark:text-emerald-300'
                          : 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300'
                      }`}
                      title={p.excludedFromPdf ? t.includeInPdf : t.excludeFromPdf}
                    >
                      {p.excludedFromPdf ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => setPages((prev) => prev.filter((item) => item.id !== p.id))}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 text-rose-600 dark:text-rose-400 cursor-pointer"
                      title={t.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {editingPage && editingTarget && (
        <PageEditorModal
          page={editingPage}
          lang={lang}
          initialTab={editingTarget.tab}
          savedSignatures={savedSignatures}
          onSaveSignature={onSaveSignature}
          onDeleteSignature={onDeleteSignature}
          onSavePage={(updated) => {
            setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            setEditingTarget(null);
          }}
          onClose={() => setEditingTarget(null)}
        />
      )}
    </div>
  );
};
