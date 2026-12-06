import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Download,
  FilePlus2,
  Images,
  RotateCw,
  Save,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { Lang, SavedSignature, ScannedDocument, ScannedPage, VaultFolder } from '../types';
import { getT } from '../i18n';
import { fileToDataUrl, generateSampleInvoiceDataUrl, renderProcessedPage } from '../utils/imageEngine';
import { PageEditorModal } from './PageEditorModal';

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
  const [pages, setPages] = useState<ScannedPage[]>(initialDoc?.pages || []);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);

  // Live Batch Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError(t.cameraError);
    }
  };

  const addDataUrlPage = async (rawDataUrl: string) => {
    const rendered = await renderProcessedPage({
      originalDataUrl: rawDataUrl,
      rotation: 0,
      filter: 'magic',
      brightness: 0,
      contrast: 0,
    });
    const newPage: ScannedPage = {
      id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      originalDataUrl: rawDataUrl,
      processedDataUrl: rendered.dataUrl,
      rotation: 0,
      filter: 'magic',
      brightness: 0,
      contrast: 0,
      width: rendered.width,
      height: rendered.height,
    };
    setPages((prev) => [...prev, newPage]);
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d')!.drawImage(video, 0, 0);
    await addDataUrlPage(c.toDataURL('image/jpeg', 0.92));
  };

  const handleGalleryImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const dataUrl = await fileToDataUrl(file);
      await addDataUrlPage(dataUrl);
    }
    e.target.value = '';
  };

  const handleAddSamplePage = async () => {
    const sampleUrl = generateSampleInvoiceDataUrl(pages.length + 1);
    await addDataUrlPage(sampleUrl);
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

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setPages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  };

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
    if (pages.length === 0) return;
    const doc = buildDocObject();
    onSaveDocument(doc);
    onOpenExport(doc);
  };

  const editingPage = pages.find((p) => p.id === editingPageId) || null;

  return (
    <div className="space-y-5">
      {/* Header & Action Bar */}
      <div className="bg-[#1E293B] dark:bg-[#1E293B] rounded-2xl border border-slate-700/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-white">{t.batchScannerTitle}</h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{t.batchScannerDesc}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-400 font-bold text-sm">
              {pages.length} {t.pagesCount}
            </span>
          </div>
        </div>

        {/* Capture Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            onClick={cameraOpen ? stopCamera : startCamera}
            className="py-3 px-4 rounded-xl bg-[#0EA5E9] hover:bg-sky-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {cameraOpen ? <X className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
            {cameraOpen ? t.closeCamera : t.openCamera}
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Images className="w-5 h-5 text-sky-400" />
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

          <button
            onClick={handleAddSamplePage}
            className="py-3 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <FilePlus2 className="w-5 h-5" />
            {t.addSampleDemo}
          </button>
        </div>

        {cameraError && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-semibold">
            {cameraError}
          </div>
        )}

        {/* Live Continuous Batch Camera Panel */}
        {cameraOpen && (
          <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-sky-500">
            <video ref={videoRef} playsInline muted className="w-full max-h-[52vh] object-cover" />
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-slate-900/90 text-sky-400 text-xs font-bold border border-sky-500/40">
                {t.capturedPages}: {pages.length}
              </span>
              <button
                onClick={stopCamera}
                className="p-2 rounded-full bg-slate-900/90 text-white cursor-pointer"
                aria-label="Close Camera"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-950 flex items-center justify-between gap-3">
              <div className="flex gap-1.5 overflow-x-auto max-w-[60%]">
                {pages.slice(-5).map((p, idx) => (
                  <img
                    key={p.id}
                    src={p.processedDataUrl}
                    alt={`Thumb ${idx}`}
                    className="w-10 h-12 object-cover rounded border border-sky-500/60 shrink-0"
                  />
                ))}
              </div>
              <button
                onClick={captureFromCamera}
                className="px-5 py-2.5 rounded-full bg-[#0EA5E9] hover:bg-sky-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Camera className="w-5 h-5" />
                {t.capturePage}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Document Metadata & Export Actions */}
      <div className="bg-[#1E293B] rounded-2xl border border-slate-700/80 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-400 mb-1">{t.docTitleLabel}</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-sky-400"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-400 mb-1">{t.docFolderLabel}</label>
          <select
            value={folder}
            onChange={(e) => setFolder(e.target.value as Exclude<VaultFolder, 'all'>)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-slate-100 text-sm"
          >
            <option value="invoices">{t.folderInvoices}</option>
            <option value="ids">{t.folderIds}</option>
            <option value="contracts">{t.folderContracts}</option>
            <option value="cvs">{t.folderCvs}</option>
          </select>
        </div>
        <div className="md:col-span-4 flex gap-2">
          <button
            onClick={handleSave}
            disabled={pages.length === 0}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {t.saveToVault}
          </button>
          <button
            onClick={handleExport}
            disabled={pages.length === 0}
            className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {t.exportCenter}
          </button>
        </div>
      </div>

      {/* Pages Grid with Drag & Drop Reorder */}
      {pages.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-slate-400">{t.dragReorderHint}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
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
                className="bg-[#1E293B] rounded-2xl border border-slate-700 overflow-hidden flex flex-col"
              >
                <div className="relative bg-slate-900 aspect-[3/4] flex items-center justify-center p-2">
                  <img
                    src={p.processedDataUrl}
                    alt={`Page ${index + 1}`}
                    className="max-h-full max-w-full object-contain rounded"
                  />
                  <span className="absolute top-2 start-2 px-2 py-0.5 rounded-lg bg-slate-950/90 text-sky-400 text-xs font-extrabold border border-slate-700">
                    #{index + 1}
                  </span>
                </div>
                <div className="p-2.5 space-y-2">
                  <button
                    onClick={() => setEditingPageId(p.id)}
                    className="w-full py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    {t.editPage}
                  </button>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      onClick={() => movePage(index, index - 1)}
                      disabled={index === 0}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 cursor-pointer"
                      aria-label="Move Prev"
                    >
                      {lang === 'ar' ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => movePage(index, index + 1)}
                      disabled={index === pages.length - 1}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 cursor-pointer"
                      aria-label="Move Next"
                    >
                      {lang === 'ar' ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => rotatePage(p.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      title={t.rotate}
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setPages((prev) => prev.filter((item) => item.id !== p.id))}
                      className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 cursor-pointer"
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

      {editingPage && (
        <PageEditorModal
          page={editingPage}
          lang={lang}
          savedSignatures={savedSignatures}
          onSaveSignature={onSaveSignature}
          onDeleteSignature={onDeleteSignature}
          onSavePage={(updated) => {
            setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            setEditingPageId(null);
          }}
          onClose={() => setEditingPageId(null)}
        />
      )}
    </div>
  );
};
