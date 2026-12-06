import React, { useRef, useState } from 'react';
import {
  Download,
  FileText,
  Plus,
  Printer,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { CvDraft, CvTemplateId, Lang } from '../types';
import { getT } from '../i18n';
import { fileToDataUrl } from '../utils/imageEngine';
import { exportCvToA4Pdf } from '../utils/cvPdfExporter';

interface Props {
  lang: Lang;
  drafts: CvDraft[];
  onSaveDraft: (draft: CvDraft) => void;
  onDeleteDraft: (id: string) => void;
}

function createDefaultDraft(lang: Lang): CvDraft {
  if (lang === 'ar') {
    return {
      id: `cv-${Date.now()}`,
      title: 'سيرتي الذاتية الاحترافية',
      lang: 'ar',
      template: 'modern',
      accentColor: '#0EA5E9',
      updatedAt: Date.now(),
      fullName: 'أحمد محمد العتيبي',
      jobTitle: 'مهندس برمجيات أول — تطوير تطبيقات الويب والموبايل',
      email: 'ahmed.dev@example.com',
      phone: '+966 50 123 4567',
      location: 'الرياض، المملكة العربية السعودية',
      website: 'linkedin.com/in/ahmed-dev',
      summary:
        'مهندس برمجيات بخبرة تزيد عن 6 سنوات في تصميم وبناء تطبيقات ويب تقدمية سريعة وآمنة، مع تركيز قوي على تجربة المستخدم والأداء العالي وبنية الأنظمة القابلة للتوسع.',
      experiences: [
        {
          id: 'exp-1',
          role: 'قائد فريق تطوير الواجهات الأمامية',
          company: 'شركة التقنية المتقدمة',
          period: '2023 — حتى الآن',
          description:
            'قيادة تطوير منصة خدمات رقمية تخدم أكثر من 250 ألف مستخدم شهرياً، وتحسين سرعة التحميل بنسبة 48%.',
        },
        {
          id: 'exp-2',
          role: 'مطور React & TypeScript',
          company: 'استوديو الحلول الذكية',
          period: '2020 — 2023',
          description:
            'تطوير أنظمة إدارة مستندات وفواتير إلكترونية متكاملة تعمل أوفلاين بالكامل وتدعم الطباعة الفورية.',
        },
      ],
      education: [
        {
          id: 'edu-1',
          degree: 'بكالوريوس علوم الحاسب الآلي',
          school: 'جامعة الملك سعود',
          year: '2020',
        },
      ],
      skills: ['React & TypeScript', 'تطوير تطبيقات PWA', 'تصميم قواعد البيانات', 'UI/UX', 'إدارة المشاريع Agile'],
      languages: ['العربية (اللغة الأم)', 'الإنجليزية (متقدم)'],
      courses: ['شهادة تطوير الويب الاحترافية — Google', 'أساسيات أمن المعلومات وحماية البيانات'],
    };
  }
  return {
    id: `cv-${Date.now()}`,
    title: 'My Pro ATS Resume',
    lang: 'en',
    template: 'modern',
    accentColor: '#0EA5E9',
    updatedAt: Date.now(),
    fullName: 'Ahmed Al-Otaibi',
    jobTitle: 'Senior Frontend & PWA Software Engineer',
    email: 'ahmed.dev@example.com',
    phone: '+966 50 123 4567',
    location: 'Riyadh, Saudi Arabia',
    website: 'linkedin.com/in/ahmed-dev',
    summary:
      'Results-driven software engineer with 6+ years of experience building ultra-fast offline-first web applications and mobile PWAs with high reliability and clean UX.',
    experiences: [
      {
        id: 'exp-1',
        role: 'Lead Frontend Engineer',
        company: 'Advanced Tech Corp',
        period: '2023 — Present',
        description:
          'Architected customer portal serving 250k+ monthly active users and improved Core Web Vitals performance by 48%.',
      },
    ],
    education: [
      {
        id: 'edu-1',
        degree: 'B.Sc. in Computer Science',
        school: 'King Saud University',
        year: '2020',
      },
    ],
    skills: ['React & TypeScript', 'PWA & TWA', 'Canvas & Web APIs', 'UI/UX Engineering', 'Agile Leadership'],
    languages: ['Arabic (Native)', 'English (Fluent)'],
    courses: ['Google Mobile Web Specialist', 'Cloud Security Fundamentals'],
  };
}

const ACCENT_SWATCHES = ['#0EA5E9', '#10B981', '#1D4ED8', '#4F46E5', '#BE123C', '#334155'];

export const CvBuilderView: React.FC<Props> = ({ lang, drafts, onSaveDraft, onDeleteDraft }) => {
  const t = getT(lang);
  const [cv, setCv] = useState<CvDraft>(() => drafts[0] || createDefaultDraft(lang));
  const [exporting, setExporting] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const isCvRtl = cv.lang === 'ar';
  const cvLabels = isCvRtl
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

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await fileToDataUrl(file);
    setCv((prev) => ({ ...prev, photoDataUrl: url }));
    e.target.value = '';
  };

  const handleSave = () => {
    const updated = { ...cv, title: cv.fullName || cv.title, updatedAt: Date.now() };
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

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="bg-[#1E293B] rounded-2xl border border-slate-700 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-sky-400" />
            {t.cvTitle}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {drafts.map((d) => (
              <div
                key={d.id}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  cv.id === d.id
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-[#0F172A] border-slate-700 text-slate-300'
                }`}
              >
                <button onClick={() => setCv(d)} className="cursor-pointer">
                  {d.fullName || d.title}
                </button>
                <button
                  onClick={() => onDeleteDraft(d.id)}
                  className="text-rose-400 hover:text-rose-300 cursor-pointer"
                  aria-label="Delete draft"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            <button
              onClick={() => setCv(createDefaultDraft(lang))}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.cvNewDraft}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleSave}
            className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savedToast ? t.savedToast : t.cvSaveDraft}
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={exporting}
            className="px-4 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? '...' : t.cvExportPdf}
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t.cvPrintAts}
          </button>
        </div>
      </div>

      {/* Main Split: Editor (Left) + Live A4 Preview (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Form Editor */}
        <div className="xl:col-span-6 space-y-4 bg-[#1E293B] rounded-2xl border border-slate-700 p-4 sm:p-5">
          {/* Template, Language & Accent */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-slate-700">
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1.5">{t.cvTemplate}</label>
              <select
                value={cv.template}
                onChange={(e) => setCv({ ...cv, template: e.target.value as CvTemplateId })}
                className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs font-bold"
              >
                <option value="classic">{t.cvClassic}</option>
                <option value="modern">{t.cvModern}</option>
                <option value="creative">{t.cvCreative}</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1.5">{t.cvLang}</label>
              <select
                value={cv.lang}
                onChange={(e) => setCv({ ...cv, lang: e.target.value as Lang })}
                className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs font-bold"
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1.5">{t.cvAccent}</label>
              <div className="flex gap-1.5 items-center pt-1">
                {ACCENT_SWATCHES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setCv({ ...cv, accentColor: c })}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                      cv.accentColor === c ? 'border-white scale-110' : 'border-slate-600'
                    }`}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Photo */}
          <div className="flex items-center gap-3">
            {cv.photoDataUrl && (
              <img src={cv.photoDataUrl} alt="Profile" className="w-12 h-12 rounded-full object-cover border border-sky-400" />
            )}
            <button
              onClick={() => photoRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {t.cvPhoto}
            </button>
            {cv.photoDataUrl && (
              <button
                onClick={() => setCv({ ...cv, photoDataUrl: undefined })}
                className="text-xs text-rose-400 hover:underline cursor-pointer"
              >
                {t.cvRemovePhoto}
              </button>
            )}
            <input ref={photoRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </div>

          {/* Personal Info */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-sky-400">{t.cvPersonal}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder={t.cvFullName}
                value={cv.fullName}
                onChange={(e) => setCv({ ...cv, fullName: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
              <input
                type="text"
                placeholder={t.cvJobTitle}
                value={cv.jobTitle}
                onChange={(e) => setCv({ ...cv, jobTitle: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
              <input
                type="email"
                placeholder={t.cvEmail}
                value={cv.email}
                onChange={(e) => setCv({ ...cv, email: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
              <input
                type="text"
                placeholder={t.cvPhone}
                value={cv.phone}
                onChange={(e) => setCv({ ...cv, phone: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
              <input
                type="text"
                placeholder={t.cvLocation}
                value={cv.location}
                onChange={(e) => setCv({ ...cv, location: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
              <input
                type="text"
                placeholder={t.cvWebsite}
                value={cv.website}
                onChange={(e) => setCv({ ...cv, website: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
            </div>
          </div>

          {/* Summary */}
          <div className="space-y-1.5">
            <h3 className="text-sm font-extrabold text-sky-400">{t.cvSummary}</h3>
            <textarea
              rows={3}
              value={cv.summary}
              onChange={(e) => setCv({ ...cv, summary: e.target.value })}
              className="w-full p-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs leading-relaxed"
            />
          </div>

          {/* Experience */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-sky-400">{t.cvExperience}</h3>
              <button
                onClick={() =>
                  setCv({
                    ...cv,
                    experiences: [
                      ...cv.experiences,
                      { id: `exp-${Date.now()}`, role: '', company: '', period: '', description: '' },
                    ],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.cvAddExp}
              </button>
            </div>
            {cv.experiences.map((exp, idx) => (
              <div key={exp.id} className="p-3 rounded-xl bg-[#0F172A] border border-slate-700 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder={isCvRtl ? 'المسمى الوظيفي' : 'Role'}
                    value={exp.role}
                    onChange={(e) => {
                      const next = [...cv.experiences];
                      next[idx] = { ...exp, role: e.target.value };
                      setCv({ ...cv, experiences: next });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                  <input
                    type="text"
                    placeholder={isCvRtl ? 'الشركة' : 'Company'}
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...cv.experiences];
                      next[idx] = { ...exp, company: e.target.value };
                      setCv({ ...cv, experiences: next });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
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
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                    />
                    <button
                      onClick={() => setCv({ ...cv, experiences: cv.experiences.filter((x) => x.id !== exp.id) })}
                      className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  placeholder={isCvRtl ? 'أهم الإنجازات والمسؤوليات...' : 'Key achievements...'}
                  value={exp.description}
                  onChange={(e) => {
                    const next = [...cv.experiences];
                    next[idx] = { ...exp, description: e.target.value };
                    setCv({ ...cv, experiences: next });
                  }}
                  className="w-full p-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                />
              </div>
            ))}
          </div>

          {/* Education */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-sky-400">{t.cvEducation}</h3>
              <button
                onClick={() =>
                  setCv({
                    ...cv,
                    education: [...cv.education, { id: `edu-${Date.now()}`, degree: '', school: '', year: '' }],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.cvAddEdu}
              </button>
            </div>
            {cv.education.map((edu, idx) => (
              <div key={edu.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-xl bg-[#0F172A] border border-slate-700">
                <input
                  type="text"
                  placeholder={isCvRtl ? 'الدرجة العلمية' : 'Degree'}
                  value={edu.degree}
                  onChange={(e) => {
                    const next = [...cv.education];
                    next[idx] = { ...edu, degree: e.target.value };
                    setCv({ ...cv, education: next });
                  }}
                  className="sm:col-span-5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                />
                <input
                  type="text"
                  placeholder={isCvRtl ? 'الجامعة / المعهد' : 'University'}
                  value={edu.school}
                  onChange={(e) => {
                    const next = [...cv.education];
                    next[idx] = { ...edu, school: e.target.value };
                    setCv({ ...cv, education: next });
                  }}
                  className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                />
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
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                  <button
                    onClick={() => setCv({ ...cv, education: cv.education.filter((x) => x.id !== edu.id) })}
                    className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Skills, Languages, Courses */}
          <div className="space-y-2.5">
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">{t.cvSkills}</label>
              <input
                type="text"
                value={cv.skills.join(', ')}
                onChange={(e) => setCv({ ...cv, skills: parseCommaList(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">{t.cvLanguages}</label>
              <input
                type="text"
                value={cv.languages.join(', ')}
                onChange={(e) => setCv({ ...cv, languages: parseCommaList(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">{t.cvCourses}</label>
              <input
                type="text"
                value={cv.courses.join(', ')}
                onChange={(e) => setCv({ ...cv, courses: parseCommaList(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs"
              />
            </div>
          </div>
        </div>

        {/* Live A4 Preview Sheet */}
        <div className="xl:col-span-6 space-y-2">
          <div className="text-xs font-bold text-slate-400 flex items-center justify-between px-1">
            <span>{t.cvLivePreview}</span>
            <span className="text-sky-400">210 × 297 mm (A4)</span>
          </div>

          <div
            id="cv-print-sheet"
            dir={isCvRtl ? 'rtl' : 'ltr'}
            className="bg-white text-slate-900 rounded-xl overflow-hidden border border-slate-700 shadow-lg min-h-[760px]"
          >
            {cv.template === 'creative' ? (
              <div className="grid grid-cols-12 min-h-[760px]">
                {/* Sidebar */}
                <div className="col-span-4 bg-[#0F172A] text-white p-5 space-y-5" style={{ borderTop: `6px solid ${cv.accentColor}` }}>
                  {cv.photoDataUrl && (
                    <img
                      src={cv.photoDataUrl}
                      alt={cv.fullName}
                      className="w-24 h-24 rounded-full object-cover mx-auto border-2 border-white"
                    />
                  )}
                  <div>
                    <h2 className="text-lg font-extrabold leading-tight">{cv.fullName}</h2>
                    <p className="text-xs font-semibold mt-1" style={{ color: cv.accentColor }}>
                      {cv.jobTitle}
                    </p>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300 break-words">
                    {cv.email && <div>{cv.email}</div>}
                    {cv.phone && <div>{cv.phone}</div>}
                    {cv.location && <div>{cv.location}</div>}
                    {cv.website && <div>{cv.website}</div>}
                  </div>
                  {cv.skills.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: cv.accentColor }}>
                        {cvLabels.skills}
                      </h3>
                      <div className="flex flex-wrap gap-1">
                        {cv.skills.map((s, i) => (
                          <span key={i} className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-200">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {cv.languages.length > 0 && (
                    <div className="space-y-1">
                      <h3 className="text-xs font-extrabold uppercase" style={{ color: cv.accentColor }}>
                        {cvLabels.languages}
                      </h3>
                      <ul className="text-[11px] text-slate-300 space-y-0.5">
                        {cv.languages.map((l, i) => (
                          <li key={i}>• {l}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {cv.courses.length > 0 && (
                    <div className="space-y-1">
                      <h3 className="text-xs font-extrabold uppercase" style={{ color: cv.accentColor }}>
                        {cvLabels.courses}
                      </h3>
                      <ul className="text-[11px] text-slate-300 space-y-0.5">
                        {cv.courses.map((c, i) => (
                          <li key={i}>• {c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Main Content */}
                <div className="col-span-8 p-6 space-y-5">
                  {cv.summary && (
                    <section>
                      <h3 className="text-sm font-extrabold pb-1 mb-2 border-b-2" style={{ color: cv.accentColor, borderColor: cv.accentColor }}>
                        {cvLabels.summary}
                      </h3>
                      <p className="text-xs text-slate-700 leading-relaxed">{cv.summary}</p>
                    </section>
                  )}
                  {cv.experiences.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="text-sm font-extrabold pb-1 border-b-2" style={{ color: cv.accentColor, borderColor: cv.accentColor }}>
                        {cvLabels.experience}
                      </h3>
                      {cv.experiences.map((exp) => (
                        <div key={exp.id} className="space-y-0.5">
                          <div className="font-bold text-xs text-slate-900">{exp.role}</div>
                          <div className="text-[11px] font-semibold" style={{ color: cv.accentColor }}>
                            {exp.company} • {exp.period}
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">{exp.description}</p>
                        </div>
                      ))}
                    </section>
                  )}
                  {cv.education.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-sm font-extrabold pb-1 border-b-2" style={{ color: cv.accentColor, borderColor: cv.accentColor }}>
                        {cvLabels.education}
                      </h3>
                      {cv.education.map((edu) => (
                        <div key={edu.id}>
                          <div className="font-bold text-xs text-slate-900">{edu.degree}</div>
                          <div className="text-[11px] text-slate-600">
                            {edu.school} — {edu.year}
                          </div>
                        </div>
                      ))}
                    </section>
                  )}
                </div>
              </div>
            ) : (
              <div>
                {/* Classic or Modern Header */}
                <div
                  className={cv.template === 'modern' ? 'p-6 text-white' : 'p-6 pb-4 border-b-2'}
                  style={
                    cv.template === 'modern'
                      ? { backgroundColor: cv.accentColor }
                      : { borderColor: cv.accentColor }
                  }
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className={`text-2xl font-extrabold ${cv.template === 'modern' ? 'text-white' : 'text-slate-900'}`}>
                        {cv.fullName}
                      </h2>
                      <p
                        className="text-sm font-bold mt-0.5"
                        style={{ color: cv.template === 'modern' ? '#E0F2FE' : cv.accentColor }}
                      >
                        {cv.jobTitle}
                      </p>
                      <div
                        className={`flex flex-wrap gap-x-3 gap-y-1 text-[11px] mt-2 ${
                          cv.template === 'modern' ? 'text-slate-100' : 'text-slate-600'
                        }`}
                      >
                        {[cv.email, cv.phone, cv.location, cv.website].filter(Boolean).map((item, i) => (
                          <span key={i}>{item}</span>
                        ))}
                      </div>
                    </div>
                    {cv.photoDataUrl && (
                      <img
                        src={cv.photoDataUrl}
                        alt={cv.fullName}
                        className="w-20 h-20 rounded-full object-cover border-2 border-white shrink-0"
                      />
                    )}
                  </div>
                </div>

                {/* Body */}
                <div className="p-6 space-y-5">
                  {cv.summary && (
                    <section>
                      <h3 className="text-sm font-extrabold pb-1 mb-2 border-b border-slate-300" style={{ color: cv.accentColor }}>
                        {cvLabels.summary}
                      </h3>
                      <p className="text-xs text-slate-700 leading-relaxed">{cv.summary}</p>
                    </section>
                  )}

                  {cv.experiences.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="text-sm font-extrabold pb-1 border-b border-slate-300" style={{ color: cv.accentColor }}>
                        {cvLabels.experience}
                      </h3>
                      {cv.experiences.map((exp) => (
                        <div key={exp.id} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-slate-900">{exp.role}</span>
                            <span className="text-[11px] font-semibold text-slate-500">{exp.period}</span>
                          </div>
                          <div className="text-[11px] font-semibold" style={{ color: cv.accentColor }}>
                            {exp.company}
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">{exp.description}</p>
                        </div>
                      ))}
                    </section>
                  )}

                  {cv.education.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-sm font-extrabold pb-1 border-b border-slate-300" style={{ color: cv.accentColor }}>
                        {cvLabels.education}
                      </h3>
                      {cv.education.map((edu) => (
                        <div key={edu.id} className="flex items-center justify-between">
                          <div>
                            <div className="font-bold text-xs text-slate-900">{edu.degree}</div>
                            <div className="text-[11px] text-slate-600">{edu.school}</div>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500">{edu.year}</span>
                        </div>
                      ))}
                    </section>
                  )}

                  {cv.skills.length > 0 && (
                    <section>
                      <h3 className="text-sm font-extrabold pb-1 mb-2 border-b border-slate-300" style={{ color: cv.accentColor }}>
                        {cvLabels.skills}
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {cv.skills.map((s, i) => (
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
                    {cv.languages.length > 0 && (
                      <section>
                        <h3 className="text-sm font-extrabold pb-1 mb-1.5 border-b border-slate-300" style={{ color: cv.accentColor }}>
                          {cvLabels.languages}
                        </h3>
                        <p className="text-xs text-slate-700">{cv.languages.join(' • ')}</p>
                      </section>
                    )}
                    {cv.courses.length > 0 && (
                      <section>
                        <h3 className="text-sm font-extrabold pb-1 mb-1.5 border-b border-slate-300" style={{ color: cv.accentColor }}>
                          {cvLabels.courses}
                        </h3>
                        <ul className="text-xs text-slate-700 space-y-0.5">
                          {cv.courses.map((c, i) => (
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
