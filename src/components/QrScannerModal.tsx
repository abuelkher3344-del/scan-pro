import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, Check, Copy, ExternalLink, Image as ImageIcon, QrCode, RefreshCw, Upload, X } from 'lucide-react';
import { CameraFacingMode, Lang } from '../types';
import { getT } from '../i18n';
import { getCameraErrorMessage, openCameraStream, stopMediaStream } from '../utils/cameraHelper';
import { fileToDataUrl, loadImage } from '../utils/imageEngine';

interface Props {
  lang: Lang;
  onClose: () => void;
}

type NativeBarcodeDetector = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
};

async function decodeCanvas(canvas: HTMLCanvasElement): Promise<string | null> {
  const win = window as unknown as {
    BarcodeDetector?: new (opts?: { formats: string[] }) => NativeBarcodeDetector;
  };
  if (win.BarcodeDetector) {
    try {
      const detector = new win.BarcodeDetector({
        formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'pdf417', 'data_matrix'],
      });
      const codes = await detector.detect(canvas);
      if (codes.length > 0 && codes[0].rawValue) {
        return codes[0].rawValue;
      }
    } catch {
      // Fall through to jsQR
    }
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const qr = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' });
  return qr?.data || null;
}

function isUrl(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text.trim());
}

export const QrScannerModal: React.FC<Props> = ({ lang, onClose }) => {
  const t = getT(lang);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacingMode>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(true);
  const [result, setResult] = useState<string>('');
  const [history, setHistory] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [isCameraErr, setIsCameraErr] = useState(false);
  const [copied, setCopied] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    setCameraOn(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const recordResult = (val: string) => {
    setResult(val);
    setStatusMsg('');
    setIsCameraErr(false);
    setHistory((prev) => [val, ...prev.filter((x) => x !== val)].slice(0, 6));
  };

  const startCamera = async (facingOverride?: CameraFacingMode) => {
    const targetFacing = facingOverride || cameraFacing;
    setStatusMsg('');
    setIsCameraErr(false);
    stopCamera();

    const res = await openCameraStream(targetFacing);
    if (!res.stream) {
      setIsCameraErr(true);
      setStatusMsg(getCameraErrorMessage(res.errorCode || 'unknown', lang));
      return;
    }

    streamRef.current = res.stream;
    setCameraFacing(res.actualFacing);
    setHasMultipleCameras(res.hasMultipleCameras);
    setCameraOn(true);

    setTimeout(() => {
      const video = videoRef.current;
      if (!video || !streamRef.current) return;
      video.srcObject = streamRef.current;
      video.play().catch(() => {});

      const canvas = document.createElement('canvas');
      let lastScan = 0;

      const tick = async (ts: number) => {
        if (!streamRef.current) return;
        if (ts - lastScan > 250 && video.videoWidth > 0 && video.readyState >= 2) {
          lastScan = ts;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          canvas.getContext('2d')!.drawImage(video, 0, 0);
          const decoded = await decodeCanvas(canvas);
          if (decoded) {
            recordResult(decoded);
            stopCamera();
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    }, 80);
  };

  const handleToggleFacing = async () => {
    const nextFacing: CameraFacingMode = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    if (cameraOn) {
      await startCamera(nextFacing);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg('');
    setIsCameraErr(false);
    try {
      const url = await fileToDataUrl(file);
      const img = await loadImage(url);
      const c = document.createElement('canvas');
      const maxDim = 1200;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (w > maxDim || h > maxDim) {
        const s = Math.min(maxDim / w, maxDim / h);
        w = Math.round(w * s);
        h = Math.round(h * s);
      }
      c.width = w;
      c.height = h;
      c.getContext('2d')!.drawImage(img, 0, 0, w, h);
      const decoded = await decodeCanvas(c);
      if (decoded) {
        recordResult(decoded);
      } else {
        setStatusMsg(t.qrNoCodeFound);
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/20 text-[#2563EB] dark:text-sky-400 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-[#0F172A] dark:text-white">{t.qrTitle}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.qrDesc}</p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => (cameraOn ? stopCamera() : startCamera())}
              className="py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Camera className="w-4 h-4" />
              {cameraOn ? t.qrStopCamera : t.qrStartCamera}
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="py-3 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-slate-600 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
              {t.qrUploadImage}
            </button>
            <input ref={fileRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </div>

          {cameraOn && (
            <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-[#2563EB]">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full max-h-64 object-cover ${cameraFacing === 'user' ? 'scale-x-[-1]' : ''}`}
              />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-44 h-44 border-2 border-[#10B981] rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              {hasMultipleCameras && (
                <button
                  type="button"
                  onClick={handleToggleFacing}
                  className="absolute top-2.5 end-2.5 px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  {cameraFacing === 'environment' ? t.frontCamera : t.rearCamera}
                </button>
              )}
              <div className="p-2 bg-slate-900 text-center text-xs font-bold text-sky-300">{t.qrScanning}</div>
            </div>
          )}

          {statusMsg && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>{statusMsg}</span>
              {isCameraErr && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {t.qrUploadImage}
                </button>
              )}
            </div>
          )}

          {result && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 space-y-3">
              <div className="text-xs font-extrabold text-[#10B981]">{t.qrResultLabel}</div>
              <div className="p-3 rounded-xl bg-white dark:bg-[#0F172A] border border-emerald-200 dark:border-slate-700 text-sm font-mono text-[#0F172A] dark:text-slate-100 break-all">
                {result}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleCopy(result)}
                  className="flex-1 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? t.ocrCopied : t.qrCopy}
                </button>
                {isUrl(result) && (
                  <a
                    href={result.trim()}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {t.qrOpenLink}
                  </a>
                )}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-slate-700">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.qrHistory}</div>
              <div className="space-y-1.5">
                {history.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700"
                  >
                    <span className="text-xs font-mono text-slate-700 dark:text-slate-200 truncate">{item}</span>
                    <button
                      onClick={() => handleCopy(item)}
                      className="p-1.5 rounded-lg bg-blue-50 dark:bg-slate-800 text-[#2563EB] dark:text-sky-300 cursor-pointer shrink-0"
                      title={t.qrCopy}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
