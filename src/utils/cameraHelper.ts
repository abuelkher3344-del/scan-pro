import { CameraFacingMode, Lang } from '../types';

export type CameraErrorCode =
  | 'unsupported'
  | 'insecure'
  | 'permission-denied'
  | 'not-found'
  | 'in-use'
  | 'unknown';

export interface OpenCameraResult {
  stream?: MediaStream;
  actualFacing: CameraFacingMode;
  hasMultipleCameras: boolean;
  errorCode?: CameraErrorCode;
}

export function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore track stop failure
      }
    });
  } catch {
    // ignore stream cleanup failure
  }
}

function classifyCameraError(err: unknown): CameraErrorCode {
  if (!err || typeof err !== 'object') return 'unknown';
  const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'permission-denied';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'not-found';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'in-use';
  }
  return 'unknown';
}

export async function openCameraStream(preferredFacing: CameraFacingMode): Promise<OpenCameraResult> {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return {
      actualFacing: preferredFacing,
      hasMultipleCameras: false,
      errorCode: 'insecure',
    };
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return {
      actualFacing: preferredFacing,
      hasMultipleCameras: false,
      errorCode: 'unsupported',
    };
  }

  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { exact: preferredFacing },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    },
    {
      video: {
        facingMode: { ideal: preferredFacing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let stream: MediaStream | undefined;
  let lastError: unknown = null;

  for (const constraints of attempts) {
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!stream) {
    return {
      actualFacing: preferredFacing,
      hasMultipleCameras: false,
      errorCode: classifyCameraError(lastError),
    };
  }

  let actualFacing: CameraFacingMode = preferredFacing;
  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack && typeof videoTrack.getSettings === 'function') {
    const settings = videoTrack.getSettings();
    if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
      actualFacing = settings.facingMode;
    }
  }

  let hasMultipleCameras = true;
  try {
    if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      if (videoInputs.length > 0) {
        hasMultipleCameras = videoInputs.length > 1;
      }
    }
  } catch {
    // Keep switch available if enumeration is restricted
    hasMultipleCameras = true;
  }

  return {
    stream,
    actualFacing,
    hasMultipleCameras,
  };
}

export function getCameraErrorMessage(code: CameraErrorCode, lang: Lang): string {
  if (lang === 'ar') {
    switch (code) {
      case 'insecure':
        return 'تحتاج الكاميرا إلى اتصال آمن (HTTPS). يمكنك رفع الصور والملفات مباشرة من جهازك الآن.';
      case 'unsupported':
        return 'المتصفح أو الجهاز لا يدعم فتح الكاميرا مباشرة. يمكنك رفع الصور والملفات من الجهاز بسلاسة.';
      case 'permission-denied':
        return 'تم رفض إذن الكاميرا. اسمح بالوصول من إعدادات المتصفح أو ارفع الصور والملفات من جهازك فوراً.';
      case 'not-found':
        return 'لم يتم العثور على كاميرا متصلة أو متاحة على هذا الجهاز. يمكنك رفع الصور والملفات مباشرة.';
      case 'in-use':
        return 'الكاميرا مستخدمة حالياً في تطبيق آخر. أغلق التطبيق الآخر أو ارفع الصور مباشرة من جهازك.';
      default:
        return 'تعذّر تشغيل الكاميرا حالياً. يمكنك رفع الصور والملفات من جهازك مباشرة دون توقف.';
    }
  }

  switch (code) {
    case 'insecure':
      return 'Camera requires a secure (HTTPS) connection. You can upload images from your device right away.';
    case 'unsupported':
      return 'Direct camera access is not supported here. Upload images directly from your device instead.';
    case 'permission-denied':
      return 'Camera permission was denied. Enable camera access in browser settings or upload images directly.';
    case 'not-found':
      return 'No camera was found on this device. You can upload photos or files directly from your device.';
    case 'in-use':
      return 'Camera is currently in use by another app. Close it or upload photos directly from your device.';
    default:
      return 'Could not start camera right now. You can upload images directly from your device.';
  }
}
