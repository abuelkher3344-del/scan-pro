export type Lang = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';

export type NavTab = 'vault' | 'scanner' | 'id-mode' | 'cv' | 'settings';

export type VaultFolder = 'all' | 'ids' | 'invoices' | 'contracts' | 'cvs';

export type FilterPreset = 'original' | 'magic' | 'bw' | 'high-contrast';

export interface CropPoints {
  tl: { x: number; y: number }; // normalized 0..1
  tr: { x: number; y: number };
  br: { x: number; y: number };
  bl: { x: number; y: number };
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  color: string;
  opacity: number; // 0.05..0.8
  size: number; // 18..64
  angle: number; // -45 default
}

export interface PlacedSignature {
  id: string;
  signatureDataUrl: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0.1..0.6
}

export interface ScannedPage {
  id: string;
  originalDataUrl: string; // raw capture/upload
  processedDataUrl: string; // rendered with crop + filter + watermark + signature
  rotation: number; // 0, 90, 180, 270
  filter: FilterPreset;
  brightness: number; // -50..50
  contrast: number; // -50..50
  crop?: CropPoints;
  watermark?: WatermarkConfig;
  signature?: PlacedSignature;
  ocrText?: string;
  width: number;
  height: number;
}

export interface ScannedDocument {
  id: string;
  title: string;
  folder: Exclude<VaultFolder, 'all'>;
  createdAt: number;
  updatedAt: number;
  pages: ScannedPage[];
}

export interface SavedSignature {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export type PdfPageSize = 'a4' | 'letter' | 'auto';
export type CompressionLevel = 'high' | 'medium' | 'small';

export type CvTemplateId = 'classic' | 'modern' | 'creative';

export interface CvExperience {
  id: string;
  role: string;
  company: string;
  period: string;
  description: string;
}

export interface CvEducation {
  id: string;
  degree: string;
  school: string;
  year: string;
}

export interface CvDraft {
  id: string;
  title: string;
  lang: Lang;
  template: CvTemplateId;
  accentColor: string;
  updatedAt: number;
  photoDataUrl?: string;
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  experiences: CvExperience[];
  education: CvEducation[];
  skills: string[];
  languages: string[];
  courses: string[];
}

export interface AppSettings {
  lang: Lang;
  theme: ThemeMode;
  pinEnabled: boolean;
  pinScope: 'app' | 'ids';
  pinCode: string; // stored locally in IndexedDB
}
