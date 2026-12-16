export type Lang = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';

export type NavTab = 'vault' | 'scanner' | 'id-mode' | 'cv' | 'settings';

export type VaultFolder = 'all' | 'ids' | 'invoices' | 'books' | 'contracts' | 'cvs';

export type FilterPreset = 'magic' | 'faded' | 'id-clarity' | 'receipt' | 'bw' | 'original' | 'high-contrast';

export type CameraFacingMode = 'environment' | 'user';
export type ScanMode = 'document' | 'book' | 'invoice';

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
  angle: number; // -35 default
  style?: 'tiled' | 'stamp'; // tiled diagonal or bold official stamp box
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
  sharpness?: number; // 0..100
  excludedFromPdf?: boolean;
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
export type PdfMarginPreset = 'none' | 'narrow' | 'standard' | 'book';

export interface PdfExportOptions {
  pageSize: PdfPageSize;
  compression: CompressionLevel;
  marginPreset: PdfMarginPreset;
  showPageNumbers: boolean;
  autoOrientation: boolean;
  cleanBorder: boolean;
}

export type CvLangMode = 'ar' | 'en' | 'bilingual';
export type CvTemplateId = 'executive' | 'modern' | 'creative' | 'academic' | 'classic';
export type CvPhotoShape = 'circle' | 'rounded';

export interface CvExperience {
  id: string;
  role: string;
  roleEn?: string;
  company: string;
  companyEn?: string;
  period: string;
  description: string;
  descriptionEn?: string;
}

export interface CvEducation {
  id: string;
  degree: string;
  degreeEn?: string;
  school: string;
  schoolEn?: string;
  year: string;
}

export interface CvDraft {
  id: string;
  title: string;
  lang: CvLangMode;
  template: CvTemplateId;
  accentColor: string;
  updatedAt: number;
  photoDataUrl?: string;
  photoShape?: CvPhotoShape;
  photoZoom?: number; // 1.0 .. 2.2
  fullName: string;
  fullNameEn?: string;
  jobTitle: string;
  jobTitleEn?: string;
  email: string;
  phone: string;
  location: string;
  locationEn?: string;
  website: string;
  summary: string;
  summaryEn?: string;
  experiences: CvExperience[];
  education: CvEducation[];
  skills: string[];
  skillsEn?: string[];
  languages: string[];
  languagesEn?: string[];
  courses: string[];
  coursesEn?: string[];
}

export interface AppSettings {
  lang: Lang;
  theme: ThemeMode;
  themeVersion?: number;
  pinEnabled: boolean;
  pinScope: 'app' | 'ids';
  pinCode: string; // stored locally in IndexedDB
}
