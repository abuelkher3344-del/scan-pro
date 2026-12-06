import React, { useRef, useState } from 'react';
import {
  Camera,
  Download,
  FileText,
  Plus,
  Printer,
  Save,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { CvDraft, CvLangMode, CvPhotoShape, CvTemplateId, Lang } from '../types';
import { getT } from '../i18n';
import { fileToDataUrl } from '../utils/imageEngine';
import { exportCvToA4Pdf } from '../utils/cvPdfExporter';

interface Props {
  lang: Lang;
  drafts: CvDraft[];
  onSaveDraft: (draft: CvDraft) => void;
  onDeleteDraft: (id: string) => void;
}

function createDefaultDraft(uiLang: Lang): CvDraft {
  return {
    id: `cv-${Date.now()}`,
    title: uiLang === 'ar' ? 'سيرتي الذاتية الاحترافية' : 'My Pro ATS Resume',
    lang: uiLang === 'ar' ? 'ar' : 'en',
    template: 'executive',
    accentColor: '#2563EB',
    updatedAt: Date.now(),
    photoShape: 'circle',
    photoZoom: 1,
    fullName: 'أحمد محمد العتيبي',
    fullNameEn: 'Ahmed Mohammed Al-Otaibi',
    jobTitle: 'مهندس برمجيات أول — تطوير تطبيقات الويب والموبايل',
    jobTitleEn: 'Senior Frontend & PWA Software Engineer',
    email: 'ahmed.dev@example.com',
    phone: '+966 50 123 4567',
    location: 'الرياض، المملكة العربية السعودية',
    locationEn: 'Riyadh, Saudi Arabia',
    website: 'linkedin.com/in/ahmed-dev',
    summary:
      'مهندس برمجيات بخبرة تزيد عن 6 سنوات في تصميم وبناء تطبيقات ويب تقدمية سريعة وآمنة، مع تركيز قوي على تجربة المستخدم والأداء العالي.',
    summaryEn:
      'Results-driven software engineer with 6+ years of experience building ultra-fast offline-first web applications and mobile PWAs.',
    experiences: [
      {
        id: 'exp-1',
        role: 'قائد فريق تطوير الواجهات الأمامية',
        roleEn: 'Lead Frontend Engineer',
        company: 'شركة التقنية المتقدمة',
        companyEn: 'Advanced Tech Corp',
        period: '2023 — Present',
        description:
          'قيادة تطوير منصة خدمات رقمية تخدم أكثر من 250 ألف مستخدم شهرياً، وتحسين سرعة التحميل بنسبة 48%.',
        descriptionEn:
          'Architected customer portal serving 250k+ monthly active users and improved Core Web Vitals performance by 48%.',
      },
      {
        id: 'exp-2',
        role: 'مطور React & TypeScript',
        roleEn: 'React & TypeScript Developer',
        company: 'استوديو الحلول الذكية',
        companyEn: 'Smart Solutions Studio',
        period: '2020 — 2023',
        description:
          'تطوير أنظمة إدارة مستندات وفواتير إلكترونية متكاملة تعمل أوفلاين بالكامل وتدعم الطباعة الفورية.',
        descriptionEn:
          'Engineered offline-first document scanning and e-invoicing suites with instant A4 PDF export.',
      },
    ],
    education: [
      {
        id: 'edu-1',
        degree: 'بكالوريوس علوم الحاسب الآلي',
        degreeEn: 'B.Sc. in Computer Science',
        school: 'جامعة الملك سعود',
        schoolEn: 'King Saud University',
        year: '2020',
      },
    ],
    skills: ['React & TypeScript', 'تطوير تطبيقات PWA', 'تصميم قواعد البيانات', 'UI/UX', 'إدارة المشاريع Agile'],
    skillsEn: ['React & TypeScript', 'PWA & TWA', 'Canvas & Web APIs', 'UI/UX Engineering', 'Agile Leadership'],
    languages: ['العربية (اللغة الأم)', 'الإنجليزية (متقدم)'],
    languagesEn: ['Arabic (Native)', 'English (Fluent)'],
    courses: ['شهادة تطوير الويب الاحترافية — Google', 'أساسيات أمن المعلومات'],
    coursesEn: ['Google Mobile Web Specialist', 'Cloud Security Fundamentals'],
  };
}

const ACCENT_SWATCHES = ['#2563EB', '#0EA5E9', '#10B981', '#4F46E5', '#BE123C', '#0F172A'];

export const CvBuilderView: React.FC<Props> = ({ lang, drafts, onSaveDraft, onDeleteDraft }) => {
  const t = getT(lang);
  const [cv, setCv] = useState<CvDraft>(() => drafts[0] || createDefaultDraft(lang));
  const [exporting, setExporting] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const isBilingual = cv.lang === 'bilingual';
  const isEnOnly = cv.lang === 'en';
  const isCvRtl = cv.lang === 'ar' || isBilingual;
  const photoShape: CvPhotoShape = cv.photoShape || 'circle';
  const photoZoom = cv.photoZoom || 1;

  const cvLabels = isBilingual
    ? {
        summary: 'الملخص المهني | Professional Summary',
        experience: 'الخبرات العملية | Work Experience',
        education: 'التعليم والمؤهلات | Education',
        skills: 'المهارات | Core Skills',
        languages: 'اللغات | Languages',
        courses: 'الدورات والشهادات | Certifications',
      }
    : cv.lang === 'ar'
      ? {
          summary: 'الملخص المهني',
          experience: 'الخبرات العملية',
          education: 'التعليم والمؤهلات',
          skills: 'المهارات',
          languages: 'اللغات',
          courses: 'الدورات والشهادات',
        }
      : {
          summary: 'Professional Summary',
          experience: 'Work Experience',
          education: 'Education',
          skills: 'Core Skills',
          languages: 'Languages',
          courses: 'Courses & Certifications',
        };

  const loadPhotoFile = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await fileToDataUrl(file);
    setCv((prev) => ({ ...prev, photoDataUrl: url }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await loadPhotoFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handlePhotoDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    await loadPhotoFile(e.dataTransfer.files?.[0]);
  };

  const handleSave = () => {
    const updated = { ...cv, title: cv.fullName || cv.fullNameEn || cv.title, updatedAt: Date.now() };
    setCv(updated);
    onSaveDraft(updated);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      await exportCvToA4Pdf(cv);
    } finally {
      setExporting(false);
    }
  };

  const parseCommaList = (val: string) =>
    val
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);

  const displayName = isBilingual
    ? [cv.fullName, cv.fullNameEn].filter(Boolean).join(' | ')
    : isEnOnly
      ? cv.fullNameEn || cv.fullName
      : cv.fullName;

  const displayJobTitle = isBilingual
    ? [cv.jobTitle, cv.jobTitleEn].filter(Boolean).join(' • ')
    : isEnOnly
      ? cv.jobTitleEn || cv.jobTitle
      : cv.jobTitle;

  const displayLocation = isBilingual
    ? [cv.location, cv.locationEn].filter(Boolean).join(' / ')
    : isEnOnly
      ? cv.locationEn || cv.location
      : cv.location;

  const displaySkills = isBilingual
    ? [...cv.skills, ...(cv.skillsEn || [])]
    : isEnOnly && cv.skillsEn?.length
      ? cv.skillsEn
      : cv.skills;

  const displayLanguages = isBilingual
    ? [...cv.languages, ...(cv.languagesEn || [])]
    : isEnOnly && cv.languagesEn?.length
      ? cv.languagesEn
      : cv.languages;

  const displayCourses = isBilingual
    ? [...cv.courses, ...(cv.coursesEn || [])]
    : isEnOnly && cv.coursesEn?.length
      ? cv.coursesEn
      : cv.courses;

  const renderPreviewPhoto = (sizeClass = 'w-20 h-20', borderClass = 'border-2 border-white') => {
    if (!cv.photoDataUrl) return null;
    const shapeClass = photoShape === 'circle' ? 'rounded-full' : 'rounded-2xl';
    return (
      <div className={`${sizeClass} ${shapeClass} ${borderClass} overflow-hidden shrink-0 bg-slate-100 shadow-xs`}>
        <img
          src={cv.photoDataUrl}
          alt={displayName}
          style={{ transform: `scale(${photoZoom})` }}
          className="w-full h-full object-cover transition-transform"
        />
      </div>
    );
  };

  const inputCls =
    'w-full px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 text-[#0F172A] dark:text-white text-xs font-medium focus:outline-none focus:border-[#2563EB]';

  const templateOptions: { id: CvTemplateId; label: string }[] = [
    { id: 'executive', label: t.cvExecutive },
    { id: 'modern', label: t.cvModern },
    { id: 'creative', label: t.cvCreative },
    { id: 'academic', label: t.cvAcademic },
    { id: 'classic', label: t.cvClassic },
  ];

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A] dark:text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-[#2563EB]" />
            {t.cvTitle}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {drafts.map((d) => (
              <div
                key={d.id}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  cv.id === d.id
                    ? 'bg-blue-50 dark:bg-sky-500/20 border-[#2563EB] text-[#2563EB] dark:text-sky-300'
                    : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <button onClick={() => setCv(d)} className="cursor-pointer">
                  {d.fullName || d.fullNameEn || d.title}
                </button>
                <button
                  onClick={() => onDeleteDraft(d.id)}
                  className="text-rose-500 hover:text-rose-600 cursor-pointer"
                  aria-label="Delete draft"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            <button
              onClick={() => setCv(createDefaultDraft(lang))}
              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-slate-800 text-[#2563EB] dark:text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.cvNewDraft}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleSave}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savedToast ? t.savedToast : t.cvSaveDraft}
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={exporting}
            className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Download className="w-4 h-4" />
            {exporting ? '...' : t.cvExportPdf}
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/40 text-[#10B981] dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t.cvPrintAts}
          </button>
        </div>
      </div>

      {/* Main Split: Editor + Live A4 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Form Editor */}
        <div className="xl:col-span-6 space-y-4 bg-white dark:bg-[#1E293B] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-sm p-4 sm:p-5">
          {/* 3-Mode Language Switcher */}
          <div className="space-y-2 pb-4 border-b border-[#E2E8F0] dark:border-slate-700">
            <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 block">{t.cvLang}</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['ar', t.cvLangAr],
                  ['en', t.cvLangEn],
                  ['bilingual', t.cvLangBilingual],
                ] as [CvLangMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => setCv({ ...cv, lang: mode })}
                  className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                    cv.lang === mode
                      ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                      : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:border-blue-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 5 ATS Templates & Accent Swatches */}
          <div className="space-y-3 pb-4 border-b border-[#E2E8F0] dark:border-slate-700">
            <div>
              <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 block mb-1.5">
                {t.cvTemplate}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {templateOptions.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => setCv({ ...cv, template: tpl.id })}
                    className={`py-2 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      cv.template === tpl.id
                        ? 'bg-[#0EA5E9] text-white border-[#0EA5E9]'
                        : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.cvAccent}</span>
              <div className="flex gap-2 items-center">
                {ACCENT_SWATCHES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setCv({ ...cv, accentColor: c })}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                      cv.accentColor === c ? 'border-[#0F172A] dark:border-white scale-115' : 'border-slate-300'
                    }`}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Dedicated Profile Photo Dropzone + Frame Shape + Zoom */}
          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#2563EB] dark:text-sky-400 flex items-center gap-1.5">
                <Camera className="w-4 h-4" />
                {t.cvPhotoTitle}
              </span>
              {cv.photoDataUrl && (
                <button
                  onClick={() => setCv({ ...cv, photoDataUrl: undefined, photoZoom: 1 })}
                  className="text-xs font-bold text-rose-500 hover:underline cursor-pointer"
                >
                  {t.cvRemovePhoto}
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handlePhotoDrop}
              onClick={() => photoRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-4 flex flex-col sm:flex-row items-center gap-4 cursor-pointer transition-colors ${
                dragActive
                  ? 'border-[#2563EB] bg-blue-50 dark:bg-blue-500/15'
                  : 'border-slate-300 dark:border-slate-600 hover:border-[#2563EB]'
              }`}
            >
              {cv.photoDataUrl ? (
                renderPreviewPhoto('w-16 h-16', 'border-2 border-[#2563EB]')
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-slate-800 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Upload className="w-6 h-6" />
                </div>
              )}
              <div className="text-center sm:text-start">
                <p className="text-xs font-bold text-[#0F172A] dark:text-slate-200">{t.cvPhotoDrop}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">PNG, JPG, WEBP</p>
              </div>
              <input ref={photoRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </div>

            {/* Frame Shape & Zoom Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">{t.cvPhotoShape}</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCv({ ...cv, photoShape: 'circle' })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      photoShape === 'circle'
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
                    }`}
                  >
                    {t.cvShapeCircle}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCv({ ...cv, photoShape: 'rounded' })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      photoShape === 'rounded'
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
                    }`}
                  >
                    {t.cvShapeRounded}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <ZoomIn className="w-3.5 h-3.5" />
                    {t.cvPhotoZoom}
                  </span>
                  <span className="font-mono">{photoZoom.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2.2}
                  step={0.1}
                  value={photoZoom}
                  onChange={(e) => setCv({ ...cv, photoZoom: Number(e.target.value) })}
                  className="w-full accent-[#2563EB]"
                />
              </div>
            </div>
          </div>

          {/* Personal Details */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-[#2563EB] dark:text-sky-400">{t.cvPersonal}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(cv.lang === 'ar' || isBilingual) && (
                <>
                  <input
                    type="text"
                    placeholder={t.cvFullName}
                    value={cv.fullName}
                    onChange={(e) => setCv({ ...cv, fullName: e.target.value })}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    placeholder={t.cvJobTitle}
                    value={cv.jobTitle}
                    onChange={(e) => setCv({ ...cv, jobTitle: e.target.value })}
                    className={inputCls}
                  />
                </>
              )}
              {(isEnOnly || isBilingual) && (
                <>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder={t.cvFullNameEn}
                    value={cv.fullNameEn || ''}
                    onChange={(e) => setCv({ ...cv, fullNameEn: e.target.value })}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    dir="ltr"
                    placeholder={t.cvJobTitleEn}
                    value={cv.jobTitleEn || ''}
                    onChange={(e) => setCv({ ...cv, jobTitleEn: e.target.value })}
                    className={inputCls}
                  />
                </>
              )}
              <input
                type="email"
                placeholder={t.cvEmail}
                value={cv.email}
                onChange={(e) => setCv({ ...cv, email: e.target.value })}
                className={inputCls}
              />
              <input
                type="text"
                placeholder={t.cvPhone}
                value={cv.phone}
                onChange={(e) => setCv({ ...cv, phone: e.target.value })}
                className={inputCls}
              />
              {(cv.lang === 'ar' || isBilingual) && (
                <input
                  type="text"
                  placeholder={t.cvLocation}
                  value={cv.location}
                  onChange={(e) => setCv({ ...cv, location: e.target.value })}
                  className={inputCls}
                />
              )}
              {(isEnOnly || isBilingual) && (
                <input
                  type="text"
                  dir="ltr"
                  placeholder={t.cvLocationEn}
                  value={cv.locationEn || ''}
                  onChange={(e) => setCv({ ...cv, locationEn: e.target.value })}
                  className={inputCls}
                />
              )}
              <input
                type="text"
                placeholder={t.cvWebsite}
                value={cv.website}
                onChange={(e) => setCv({ ...cv, website: e.target.value })}
                className={`${inputCls} sm:col-span-2`}
              />
            </div>
          </div>

          {/* Summary */}
          <div className="space-y-2">
            <h3 className="text-sm font-extrabold text-[#2563EB] dark:text-sky-400">{t.cvSummary}</h3>
            {(cv.lang === 'ar' || isBilingual) && (
              <textarea
                rows={3}
                placeholder={t.cvSummary}
                value={cv.summary}
                onChange={(e) => setCv({ ...cv, summary: e.target.value })}
                className={inputCls}
              />
            )}
            {(isEnOnly || isBilingual) && (
              <textarea
                rows={3}
                dir="ltr"
                placeholder={t.cvSummaryEn}
                value={cv.summaryEn || ''}
                onChange={(e) => setCv({ ...cv, summaryEn: e.target.value })}
                className={inputCls}
              />
            )}
          </div>

          {/* Experience */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2563EB] dark:text-sky-400">{t.cvExperience}</h3>
              <button
                onClick={() =>
                  setCv({
                    ...cv,
                    experiences: [
                      ...cv.experiences,
                      {
                        id: `exp-${Date.now()}`,
                        role: '',
                        roleEn: '',
                        company: '',
                        companyEn: '',
                        period: '',
                        description: '',
                        descriptionEn: '',
                      },
                    ],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-sky-500/20 text-[#2563EB] dark:text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.cvAddExp}
              </button>
            </div>
            {cv.experiences.map((exp, idx) => (
              <div
                key={exp.id}
                className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(cv.lang === 'ar' || isBilingual) && (
                    <>
                      <input
                        type="text"
                        placeholder="المسمى الوظيفي (عربي)"
                        value={exp.role}
                        onChange={(e) => {
                          const next = [...cv.experiences];
                          next[idx] = { ...exp, role: e.target.value };
                          setCv({ ...cv, experiences: next });
                        }}
                        className={inputCls}
                      />
                      <input
                        type="text"
                        placeholder="الشركة (عربي)"
                        value={exp.company}
                        onChange={(e) => {
                          const next = [...cv.experiences];
                          next[idx] = { ...exp, company: e.target.value };
                          setCv({ ...cv, experiences: next });
                        }}
                        className={inputCls}
                      />
                    </>
                  )}
                  <div className="flex gap-1">
                    <input
                      type="text"
                      placeholder={isCvRtl ? 'الفترة' : 'Period'}
                      value={exp.period}
                      onChange={(e) => {
                        const next = [...cv.experiences];
                        next[idx] = { ...exp, period: e.target.value };
                        setCv({ ...cv, experiences: next });
                      }}
                      className={inputCls}
                    />
                    <button
                      onClick={() => setCv({ ...cv, experiences: cv.experiences.filter((x) => x.id !== exp.id) })}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {(isEnOnly || isBilingual) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="Role (English)"
                      value={exp.roleEn || ''}
                      onChange={(e) => {
                        const next = [...cv.experiences];
                        next[idx] = { ...exp, roleEn: e.target.value };
                        setCv({ ...cv, experiences: next });
                      }}
                      className={inputCls}
                    />
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="Company (English)"
                      value={exp.companyEn || ''}
                      onChange={(e) => {
                        const next = [...cv.experiences];
                        next[idx] = { ...exp, companyEn: e.target.value };
                        setCv({ ...cv, experiences: next });
                      }}
                      className={inputCls}
                    />
                  </div>
                )}
                {(cv.lang === 'ar' || isBilingual) && (
                  <textarea
                    rows={2}
                    placeholder="أهم الإنجازات والمسؤوليات (عربي)..."
                    value={exp.description}
                    onChange={(e) => {
                      const next = [...cv.experiences];
                      next[idx] = { ...exp, description: e.target.value };
                      setCv({ ...cv, experiences: next });
                    }}
                    className={inputCls}
                  />
                )}
                {(isEnOnly || isBilingual) && (
                  <textarea
                    rows={2}
                    dir="ltr"
                    placeholder="Key achievements & responsibilities (English)..."
                    value={exp.descriptionEn || ''}
                    onChange={(e) => {
                      const next = [...cv.experiences];
                      next[idx] = { ...exp, descriptionEn: e.target.value };
                      setCv({ ...cv, experiences: next });
                    }}
                    className={inputCls}
                  />
                )}
              </div>
            ))}
          </div>

          {/* Education */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2563EB] dark:text-sky-400">{t.cvEducation}</h3>
              <button
                onClick={() =>
                  setCv({
                    ...cv,
                    education: [
                      ...cv.education,
                      { id: `edu-${Date.now()}`, degree: '', degreeEn: '', school: '', schoolEn: '', year: '' },
                    ],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-sky-500/20 text-[#2563EB] dark:text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.cvAddEdu}
              </button>
            </div>
            {cv.education.map((edu, idx) => (
              <div
                key={edu.id}
                className="p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  {(cv.lang === 'ar' || isBilingual) && (
                    <>
                      <input
                        type="text"
                        placeholder="الدرجة العلمية"
                        value={edu.degree}
                        onChange={(e) => {
                          const next = [...cv.education];
                          next[idx] = { ...edu, degree: e.target.value };
                          setCv({ ...cv, education: next });
                        }}
                        className={`sm:col-span-5 ${inputCls}`}
                      />
                      <input
                        type="text"
                        placeholder="الجامعة / المعهد"
                        value={edu.school}
                        onChange={(e) => {
                          const next = [...cv.education];
                          next[idx] = { ...edu, school: e.target.value };
                          setCv({ ...cv, education: next });
                        }}
                        className={`sm:col-span-4 ${inputCls}`}
                      />
                    </>
                  )}
                  <div className="sm:col-span-3 flex gap-1">
                    <input
                      type="text"
                      placeholder={isCvRtl ? 'السنة' : 'Year'}
                      value={edu.year}
                      onChange={(e) => {
                        const next = [...cv.education];
                        next[idx] = { ...edu, year: e.target.value };
                        setCv({ ...cv, education: next });
                      }}
                      className={inputCls}
                    />
                    <button
                      onClick={() => setCv({ ...cv, education: cv.education.filter((x) => x.id !== edu.id) })}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {(isEnOnly || isBilingual) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="Degree (English)"
                      value={edu.degreeEn || ''}
                      onChange={(e) => {
                        const next = [...cv.education];
                        next[idx] = { ...edu, degreeEn: e.target.value };
                        setCv({ ...cv, education: next });
                      }}
                      className={inputCls}
                    />
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="University (English)"
                      value={edu.schoolEn || ''}
                      onChange={(e) => {
                        const next = [...cv.education];
                        next[idx] = { ...edu, schoolEn: e.target.value };
                        setCv({ ...cv, education: next });
                      }}
                      className={inputCls}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Skills, Languages, Courses */}
          <div className="space-y-2.5">
            {(cv.lang === 'ar' || isBilingual) && (
              <>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{t.cvSkills}</label>
                  <input
                    type="text"
                    value={cv.skills.join(', ')}
                    onChange={(e) => setCv({ ...cv, skills: parseCommaList(e.target.value) })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{t.cvLanguages}</label>
                  <input
                    type="text"
                    value={cv.languages.join(', ')}
                    onChange={(e) => setCv({ ...cv, languages: parseCommaList(e.target.value) })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{t.cvCourses}</label>
                  <input
                    type="text"
                    value={cv.courses.join(', ')}
                    onChange={(e) => setCv({ ...cv, courses: parseCommaList(e.target.value) })}
                    className={inputCls}
                  />
                </div>
              </>
            )}
            {(isEnOnly || isBilingual) && (
              <>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{t.cvSkillsEn}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={(cv.skillsEn || []).join(', ')}
                    onChange={(e) => setCv({ ...cv, skillsEn: parseCommaList(e.target.value) })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{t.cvLanguagesEn}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={(cv.languagesEn || []).join(', ')}
                    onChange={(e) => setCv({ ...cv, languagesEn: parseCommaList(e.target.value) })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{t.cvCoursesEn}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={(cv.coursesEn || []).join(', ')}
                    onChange={(e) => setCv({ ...cv, coursesEn: parseCommaList(e.target.value) })}
                    className={inputCls}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Live A4 Preview Sheet */}
        <div className="xl:col-span-6 space-y-2 xl:sticky xl:top-4">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
            <span>{t.cvLivePreview}</span>
            <span className="text-[#2563EB] dark:text-sky-400 font-extrabold">210 × 297 mm (A4 ATS)</span>
          </div>

          <div
            id="cv-print-sheet"
            dir={isCvRtl ? 'rtl' : 'ltr'}
            className="bg-white text-slate-900 rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-slate-700 shadow-md min-h-[760px]"
          >
            {cv.template === 'creative' ? (
              <div className="grid grid-cols-12 min-h-[760px]">
                {/* Creative Sidebar */}
                <div
                  className="col-span-4 bg-[#0F172A] text-white p-5 space-y-5"
                  style={{ borderTop: `6px solid ${cv.accentColor}` }}
                >
                  {cv.photoDataUrl && <div className="flex justify-center">{renderPreviewPhoto('w-24 h-24')}</div>}
                  <div>
                    <h2 className="text-base font-extrabold leading-tight">{displayName}</h2>
                    <p className="text-xs font-semibold mt-1" style={{ color: '#38BDF8' }}>
                      {displayJobTitle}
                    </p>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300 break-words">
                    {cv.email && <div>{cv.email}</div>}
                    {cv.phone && <div>{cv.phone}</div>}
                    {displayLocation && <div>{displayLocation}</div>}
                    {cv.website && <div>{cv.website}</div>}
                  </div>
                  {displaySkills.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: '#38BDF8' }}>
                        {cvLabels.skills}
                      </h3>
                      <div className="flex flex-wrap gap-1">
                        {displaySkills.map((s, i) => (
                          <span key={i} className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-200">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {displayLanguages.length > 0 && (
                    <div className="space-y-1">
                      <h3 className="text-xs font-extrabold uppercase" style={{ color: '#38BDF8' }}>
                        {cvLabels.languages}
                      </h3>
                      <ul className="text-[11px] text-slate-300 space-y-0.5">
                        {displayLanguages.map((l, i) => (
                          <li key={i}>• {l}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {displayCourses.length > 0 && (
                    <div className="space-y-1">
                      <h3 className="text-xs font-extrabold uppercase" style={{ color: '#38BDF8' }}>
                        {cvLabels.courses}
                      </h3>
                      <ul className="text-[11px] text-slate-300 space-y-0.5">
                        {displayCourses.map((c, i) => (
                          <li key={i}>• {c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Creative Main */}
                <div className="col-span-8 p-6 space-y-5">
                  {(cv.summary || (isBilingual && cv.summaryEn)) && (
                    <section>
                      <h3
                        className="text-xs font-extrabold pb-1 mb-2 border-b-2"
                        style={{ color: cv.accentColor, borderColor: cv.accentColor }}
                      >
                        {cvLabels.summary}
                      </h3>
                      {(cv.lang === 'ar' || isBilingual) && (
                        <p className="text-xs text-slate-700 leading-relaxed">{cv.summary}</p>
                      )}
                      {(isEnOnly || isBilingual) && cv.summaryEn && (
                        <p dir="ltr" className="text-[11px] text-slate-600 leading-relaxed mt-1.5 text-left">
                          {cv.summaryEn}
                        </p>
                      )}
                    </section>
                  )}
                  {cv.experiences.length > 0 && (
                    <section className="space-y-3">
                      <h3
                        className="text-xs font-extrabold pb-1 border-b-2"
                        style={{ color: cv.accentColor, borderColor: cv.accentColor }}
                      >
                        {cvLabels.experience}
                      </h3>
                      {cv.experiences.map((exp) => (
                        <div key={exp.id} className="space-y-0.5">
                          <div className="font-bold text-xs text-slate-900">
                            {isBilingual
                              ? [exp.role, exp.roleEn].filter(Boolean).join(' | ')
                              : isEnOnly
                                ? exp.roleEn || exp.role
                                : exp.role}
                          </div>
                          <div className="text-[11px] font-semibold" style={{ color: cv.accentColor }}>
                            {isBilingual
                              ? [exp.company, exp.companyEn].filter(Boolean).join(' / ')
                              : isEnOnly
                                ? exp.companyEn || exp.company
                                : exp.company}{' '}
                            • {exp.period}
                          </div>
                          {(cv.lang === 'ar' || isBilingual) && exp.description && (
                            <p className="text-[11px] text-slate-600 leading-relaxed">{exp.description}</p>
                          )}
                          {(isEnOnly || isBilingual) && exp.descriptionEn && (
                            <p dir="ltr" className="text-[11px] text-slate-500 leading-relaxed text-left">
                              {exp.descriptionEn}
                            </p>
                          )}
                        </div>
                      ))}
                    </section>
                  )}
                  {cv.education.length > 0 && (
                    <section className="space-y-2">
                      <h3
                        className="text-xs font-extrabold pb-1 border-b-2"
                        style={{ color: cv.accentColor, borderColor: cv.accentColor }}
                      >
                        {cvLabels.education}
                      </h3>
                      {cv.education.map((edu) => (
                        <div key={edu.id}>
                          <div className="font-bold text-xs text-slate-900">
                            {isBilingual
                              ? [edu.degree, edu.degreeEn].filter(Boolean).join(' | ')
                              : isEnOnly
                                ? edu.degreeEn || edu.degree
                                : edu.degree}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {isBilingual
                              ? [edu.school, edu.schoolEn].filter(Boolean).join(' / ')
                              : isEnOnly
                                ? edu.schoolEn || edu.school
                                : edu.school}{' '}
                            — {edu.year}
                          </div>
                        </div>
                      ))}
                    </section>
                  )}
                </div>
              </div>
            ) : (
              <div>
                {/* Executive Top Stripe */}
                {cv.template === 'executive' && (
                  <div className="h-2.5 w-full bg-[#0F172A]">
                    <div className="h-1 w-full" style={{ backgroundColor: cv.accentColor }} />
                  </div>
                )}

                {/* Header for Executive / Modern / Academic / Classic */}
                <div
                  className={
                    cv.template === 'modern'
                      ? 'p-6 text-white'
                      : cv.template === 'academic'
                        ? 'p-6 pb-4 text-center border-b-2'
                        : 'p-6 pb-4 border-b-2'
                  }
                  style={
                    cv.template === 'modern'
                      ? { backgroundColor: cv.accentColor }
                      : { borderColor: cv.accentColor }
                  }
                >
                  {cv.template === 'academic' ? (
                    <div className="flex flex-col items-center gap-2">
                      {renderPreviewPhoto('w-20 h-20', 'border-2 border-slate-300')}
                      <h2 className="text-xl font-extrabold text-slate-900">{displayName}</h2>
                      <p className="text-xs font-bold" style={{ color: cv.accentColor }}>
                        {displayJobTitle}
                      </p>
                      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        {[cv.email, cv.phone, displayLocation, cv.website].filter(Boolean).map((item, i) => (
                          <span key={i}>{item}</span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h2
                          className={`text-xl font-extrabold ${
                            cv.template === 'modern' ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {displayName}
                        </h2>
                        <p
                          className="text-xs font-bold mt-0.5"
                          style={{ color: cv.template === 'modern' ? '#E0F2FE' : cv.accentColor }}
                        >
                          {displayJobTitle}
                        </p>
                        <div
                          className={`flex flex-wrap gap-x-3 gap-y-1 text-[11px] mt-2 ${
                            cv.template === 'modern' ? 'text-slate-100' : 'text-slate-600'
                          }`}
                        >
                          {[cv.email, cv.phone, displayLocation, cv.website].filter(Boolean).map((item, i) => (
                            <span key={i}>{item}</span>
                          ))}
                        </div>
                      </div>
                      {renderPreviewPhoto('w-20 h-20', cv.template === 'modern' ? 'border-2 border-white' : 'border-2 border-slate-200')}
                    </div>
                  )}
                </div>

                {/* Body */}
                <div className="p-6 space-y-5">
                  {(cv.summary || (isBilingual && cv.summaryEn)) && (
                    <section>
                      <h3
                        className="text-xs font-extrabold pb-1 mb-2 border-b border-slate-300"
                        style={{ color: cv.accentColor }}
                      >
                        {cvLabels.summary}
                      </h3>
                      {(cv.lang === 'ar' || isBilingual) && (
                        <p className="text-xs text-slate-700 leading-relaxed">{cv.summary}</p>
                      )}
                      {(isEnOnly || isBilingual) && cv.summaryEn && (
                        <p dir="ltr" className="text-[11px] text-slate-600 leading-relaxed mt-1 text-left">
                          {cv.summaryEn}
                        </p>
                      )}
                    </section>
                  )}

                  {/* Academic puts Education before Experience */}
                  {cv.template === 'academic' && cv.education.length > 0 && (
                    <section className="space-y-2">
                      <h3
                        className="text-xs font-extrabold pb-1 border-b border-slate-300"
                        style={{ color: cv.accentColor }}
                      >
                        {cvLabels.education}
                      </h3>
                      {cv.education.map((edu) => (
                        <div key={edu.id} className="flex items-center justify-between">
                          <div>
                            <div className="font-bold text-xs text-slate-900">
                              {isBilingual
                                ? [edu.degree, edu.degreeEn].filter(Boolean).join(' | ')
                                : isEnOnly
                                  ? edu.degreeEn || edu.degree
                                  : edu.degree}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {isBilingual
                                ? [edu.school, edu.schoolEn].filter(Boolean).join(' / ')
                                : isEnOnly
                                  ? edu.schoolEn || edu.school
                                  : edu.school}
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500">{edu.year}</span>
                        </div>
                      ))}
                    </section>
                  )}

                  {cv.experiences.length > 0 && (
                    <section className="space-y-3">
                      <h3
                        className="text-xs font-extrabold pb-1 border-b border-slate-300"
                        style={{ color: cv.accentColor }}
                      >
                        {cvLabels.experience}
                      </h3>
                      {cv.experiences.map((exp) => (
                        <div key={exp.id} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-slate-900">
                              {isBilingual
                                ? [exp.role, exp.roleEn].filter(Boolean).join(' | ')
                                : isEnOnly
                                  ? exp.roleEn || exp.role
                                  : exp.role}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">{exp.period}</span>
                          </div>
                          <div className="text-[11px] font-semibold" style={{ color: cv.accentColor }}>
                            {isBilingual
                              ? [exp.company, exp.companyEn].filter(Boolean).join(' / ')
                              : isEnOnly
                                ? exp.companyEn || exp.company
                                : exp.company}
                          </div>
                          {(cv.lang === 'ar' || isBilingual) && exp.description && (
                            <p className="text-[11px] text-slate-600 leading-relaxed">{exp.description}</p>
                          )}
                          {(isEnOnly || isBilingual) && exp.descriptionEn && (
                            <p dir="ltr" className="text-[11px] text-slate-500 leading-relaxed text-left">
                              {exp.descriptionEn}
                            </p>
                          )}
                        </div>
                      ))}
                    </section>
                  )}

                  {cv.template !== 'academic' && cv.education.length > 0 && (
                    <section className="space-y-2">
                      <h3
                        className="text-xs font-extrabold pb-1 border-b border-slate-300"
                        style={{ color: cv.accentColor }}
                      >
                        {cvLabels.education}
                      </h3>
                      {cv.education.map((edu) => (
                        <div key={edu.id} className="flex items-center justify-between">
                          <div>
                            <div className="font-bold text-xs text-slate-900">
                              {isBilingual
                                ? [edu.degree, edu.degreeEn].filter(Boolean).join(' | ')
                                : isEnOnly
                                  ? edu.degreeEn || edu.degree
                                  : edu.degree}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {isBilingual
                                ? [edu.school, edu.schoolEn].filter(Boolean).join(' / ')
                                : isEnOnly
                                  ? edu.schoolEn || edu.school
                                  : edu.school}
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500">{edu.year}</span>
                        </div>
                      ))}
                    </section>
                  )}

                  {displaySkills.length > 0 && (
                    <section>
                      <h3
                        className="text-xs font-extrabold pb-1 mb-2 border-b border-slate-300"
                        style={{ color: cv.accentColor }}
                      >
                        {cvLabels.skills}
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {displaySkills.map((s, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {displayLanguages.length > 0 && (
                      <section>
                        <h3
                          className="text-xs font-extrabold pb-1 mb-1.5 border-b border-slate-300"
                          style={{ color: cv.accentColor }}
                        >
                          {cvLabels.languages}
                        </h3>
                        <p className="text-xs text-slate-700">{displayLanguages.join(' • ')}</p>
                      </section>
                    )}
                    {displayCourses.length > 0 && (
                      <section>
                        <h3
                          className="text-xs font-extrabold pb-1 mb-1.5 border-b border-slate-300"
                          style={{ color: cv.accentColor }}
                        >
                          {cvLabels.courses}
                        </h3>
                        <ul className="text-xs text-slate-700 space-y-0.5">
                          {displayCourses.map((c, i) => (
                            <li key={i}>• {c}</li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
