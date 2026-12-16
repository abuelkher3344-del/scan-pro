import { CvDraft } from '../types';
import { loadImage } from './imageEngine';
import { triggerDownload } from './pdfExporter';

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (!text) return [];
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const p of paragraphs) {
    const words = p.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${current} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Renders a crisp high-resolution A4 CV canvas (1240 x 1754) supporting:
 * - 3 Language modes: Arabic (RTL), English (LTR), Bilingual (AR + EN)
 * - 5 ATS templates: executive, modern, creative, academic, classic
 * - Custom Profile Photo with Circle / Rounded-Square frame & Zoom level
 */
export async function exportCvToA4Pdf(cv: CvDraft): Promise<void> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const isBilingual = cv.lang === 'bilingual';
  const isRtl = cv.lang === 'ar' || isBilingual;
  const accent = cv.accentColor || '#2563EB';
  const photoShape = cv.photoShape || 'circle';
  const photoZoom = cv.photoZoom || 1;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.direction = isRtl ? 'rtl' : 'ltr';

  const labels = isBilingual
    ? {
        summary: 'الملخص المهني  |  PROFESSIONAL SUMMARY',
        experience: 'الخبرات العملية  |  WORK EXPERIENCE',
        education: 'التعليم والمؤهلات  |  EDUCATION',
        skills: 'المهارات الأساسية  |  CORE SKILLS',
        languages: 'اللغات  |  LANGUAGES',
        courses: 'الدورات والشهادات  |  CERTIFICATIONS',
      }
    : cv.lang === 'ar'
      ? {
          summary: 'الملخص المهني',
          experience: 'الخبرات العملية',
          education: 'التعليم والمؤهلات',
          skills: 'المهارات الأساسية',
          languages: 'اللغات',
          courses: 'الدورات والشهادات',
        }
      : {
          summary: 'PROFESSIONAL SUMMARY',
          experience: 'WORK EXPERIENCE',
          education: 'EDUCATION',
          skills: 'CORE SKILLS',
          languages: 'LANGUAGES',
          courses: 'COURSES & CERTIFICATIONS',
        };

  const displayName = isBilingual
    ? [cv.fullName, cv.fullNameEn].filter(Boolean).join('  |  ')
    : cv.lang === 'en'
      ? cv.fullNameEn || cv.fullName
      : cv.fullName;

  const displayTitle = isBilingual
    ? [cv.jobTitle, cv.jobTitleEn].filter(Boolean).join('  •  ')
    : cv.lang === 'en'
      ? cv.jobTitleEn || cv.jobTitle
      : cv.jobTitle;

  const displayLocation = isBilingual
    ? [cv.location, cv.locationEn].filter(Boolean).join(' / ')
    : cv.lang === 'en'
      ? cv.locationEn || cv.location
      : cv.location;

  const drawPhoto = async (cx: number, cy: number, size: number, borderColor = '#FFFFFF') => {
    if (!cv.photoDataUrl) return;
    try {
      const img = await loadImage(cv.photoDataUrl);
      const half = size / 2;
      ctx.save();
      if (photoShape === 'circle') {
        ctx.beginPath();
        ctx.arc(cx, cy, half, 0, Math.PI * 2);
        ctx.closePath();
      } else {
        roundedRectPath(ctx, cx - half, cy - half, size, size, 22);
      }
      ctx.clip();

      const baseScale = Math.max(size / img.width, size / img.height);
      const s = baseScale * photoZoom;
      const dw = img.width * s;
      const dh = img.height * s;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 4;
      if (photoShape === 'circle') {
        ctx.beginPath();
        ctx.arc(cx, cy, half, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        roundedRectPath(ctx, cx - half, cy - half, size, size, 22);
        ctx.stroke();
      }
    } catch {
      // skip invalid photo
    }
  };

  if (cv.template === 'creative') {
    const sideW = 390;
    const sideX = isRtl ? W - sideW : 0;
    const mainX = isRtl ? 56 : sideW + 56;
    const mainW = W - sideW - 112;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(sideX, 0, sideW, H);
    ctx.fillStyle = accent;
    ctx.fillRect(sideX, 0, sideW, 16);

    let sy = 80;
    if (cv.photoDataUrl) {
      await drawPhoto(sideX + sideW / 2, sy + 72, 144, '#FFFFFF');
      sy += 178;
    }

    const sideTextX = isRtl ? sideX + sideW - 30 : sideX + 30;
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 30px Cairo, sans-serif';
    for (const line of wrapLines(ctx, displayName || 'ScanPro CV', sideW - 60)) {
      ctx.fillText(line, sideTextX, sy);
      sy += 40;
    }
    ctx.fillStyle = '#38BDF8';
    ctx.font = '600 20px Cairo, sans-serif';
    for (const line of wrapLines(ctx, displayTitle, sideW - 60)) {
      ctx.fillText(line, sideTextX, sy);
      sy += 30;
    }

    sy += 20;
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 18px Cairo, sans-serif';
    [cv.email, cv.phone, displayLocation, cv.website].filter(Boolean).forEach((item) => {
      for (const l of wrapLines(ctx, item, sideW - 60)) {
        ctx.fillText(l, sideTextX, sy);
        sy += 28;
      }
    });

    const drawSideList = (title: string, items: string[]) => {
      if (!items.length) return;
      sy += 22;
      ctx.fillStyle = accent;
      ctx.font = '700 20px Cairo, sans-serif';
      ctx.fillText(title, sideTextX, sy);
      sy += 10;
      ctx.fillRect(sideX + 30, sy, sideW - 60, 2);
      sy += 26;
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 18px Cairo, sans-serif';
      items.forEach((it) => {
        ctx.fillText(`• ${it}`, sideTextX, sy);
        sy += 28;
      });
    };

    const allSkills = isBilingual ? [...cv.skills, ...(cv.skillsEn || [])] : cv.lang === 'en' && cv.skillsEn?.length ? cv.skillsEn : cv.skills;
    const allLangs = isBilingual ? [...cv.languages, ...(cv.languagesEn || [])] : cv.lang === 'en' && cv.languagesEn?.length ? cv.languagesEn : cv.languages;
    const allCourses = isBilingual ? [...cv.courses, ...(cv.coursesEn || [])] : cv.lang === 'en' && cv.coursesEn?.length ? cv.coursesEn : cv.courses;

    drawSideList(labels.skills, allSkills);
    drawSideList(labels.languages, allLangs);
    drawSideList(labels.courses, allCourses);

    let my = 86;
    const mx = isRtl ? mainX + mainW : mainX;
    ctx.textAlign = isRtl ? 'right' : 'left';

    const drawMainHeading = (title: string) => {
      ctx.fillStyle = accent;
      ctx.font = '800 24px Cairo, sans-serif';
      ctx.fillText(title, mx, my);
      my += 12;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(mainX, my, mainW, 3);
      my += 32;
    };

    if (cv.summary || (isBilingual && cv.summaryEn)) {
      drawMainHeading(labels.summary);
      ctx.fillStyle = '#334155';
      ctx.font = '500 20px Cairo, sans-serif';
      const primarySum = cv.lang === 'en' ? cv.summaryEn || cv.summary : cv.summary;
      for (const l of wrapLines(ctx, primarySum, mainW)) {
        ctx.fillText(l, mx, my);
        my += 30;
      }
      if (isBilingual && cv.summaryEn) {
        my += 8;
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#475569';
        ctx.font = '500 18px Cairo, sans-serif';
        for (const l of wrapLines(ctx, cv.summaryEn, mainW)) {
          ctx.fillText(l, mainX, my);
          my += 26;
        }
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
      }
      my += 22;
    }

    if (cv.experiences.length) {
      drawMainHeading(labels.experience);
      for (const exp of cv.experiences) {
        const roleLine = isBilingual
          ? [exp.role, exp.roleEn].filter(Boolean).join('  |  ')
          : cv.lang === 'en'
            ? exp.roleEn || exp.role
            : exp.role;
        const compLine = isBilingual
          ? [exp.company, exp.companyEn].filter(Boolean).join(' / ')
          : cv.lang === 'en'
            ? exp.companyEn || exp.company
            : exp.company;

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 22px Cairo, sans-serif';
        ctx.fillText(roleLine, mx, my);
        my += 28;
        ctx.fillStyle = accent;
        ctx.font = '600 18px Cairo, sans-serif';
        ctx.fillText(`${compLine}  •  ${exp.period}`, mx, my);
        my += 28;
        ctx.fillStyle = '#334155';
        ctx.font = '500 18px Cairo, sans-serif';
        const descPrimary = cv.lang === 'en' ? exp.descriptionEn || exp.description : exp.description;
        for (const l of wrapLines(ctx, descPrimary, mainW)) {
          ctx.fillText(l, mx, my);
          my += 26;
        }
        if (isBilingual && exp.descriptionEn) {
          ctx.direction = 'ltr';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#475569';
          ctx.font = '500 17px Cairo, sans-serif';
          for (const l of wrapLines(ctx, exp.descriptionEn, mainW)) {
            ctx.fillText(l, mainX, my);
            my += 24;
          }
          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
        }
        my += 16;
      }
    }

    if (cv.education.length) {
      drawMainHeading(labels.education);
      for (const edu of cv.education) {
        const deg = isBilingual ? [edu.degree, edu.degreeEn].filter(Boolean).join(' | ') : cv.lang === 'en' ? edu.degreeEn || edu.degree : edu.degree;
        const sch = isBilingual ? [edu.school, edu.schoolEn].filter(Boolean).join(' / ') : cv.lang === 'en' ? edu.schoolEn || edu.school : edu.school;
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 21px Cairo, sans-serif';
        ctx.fillText(deg, mx, my);
        my += 26;
        ctx.fillStyle = '#475569';
        ctx.font = '500 18px Cairo, sans-serif';
        ctx.fillText(`${sch} — ${edu.year}`, mx, my);
        my += 32;
      }
    }
  } else {
    // Single-column ATS templates: executive | modern | academic | classic
    const pad = 70;
    const contentW = W - pad * 2;
    const anchorX = isRtl ? W - pad : pad;
    let y = 70;

    const contactLine = [cv.email, cv.phone, displayLocation, cv.website].filter(Boolean).join('   •   ');

    if (cv.template === 'modern') {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 224);
      if (cv.photoDataUrl) {
        await drawPhoto(isRtl ? pad + 64 : W - pad - 64, 112, 128, '#FFFFFF');
      }
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 40px Cairo, sans-serif';
      ctx.fillText(displayName, anchorX, 92);
      ctx.fillStyle = '#E0F2FE';
      ctx.font = '600 23px Cairo, sans-serif';
      ctx.fillText(displayTitle, anchorX, 134);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '500 18px Cairo, sans-serif';
      ctx.fillText(contactLine, anchorX, 182);
      y = 276;
    } else if (cv.template === 'executive') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, W, 18);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 18, W, 6);
      if (cv.photoDataUrl) {
        await drawPhoto(isRtl ? pad + 60 : W - pad - 60, 116, 120, accent);
      }
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 42px Cairo, sans-serif';
      ctx.fillText(displayName, anchorX, 98);
      ctx.fillStyle = accent;
      ctx.font = '700 24px Cairo, sans-serif';
      ctx.fillText(displayTitle, anchorX, 140);
      ctx.fillStyle = '#475569';
      ctx.font = '500 18px Cairo, sans-serif';
      ctx.fillText(contactLine, anchorX, 180);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(pad, 206, contentW, 2);
      y = 252;
    } else if (cv.template === 'academic') {
      if (cv.photoDataUrl) {
        await drawPhoto(W / 2, 92, 112, accent);
        y = 186;
      } else {
        y = 86;
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 40px Cairo, sans-serif';
      ctx.fillText(displayName, W / 2, y);
      y += 40;
      ctx.fillStyle = accent;
      ctx.font = '700 22px Cairo, sans-serif';
      ctx.fillText(displayTitle, W / 2, y);
      y += 34;
      ctx.fillStyle = '#475569';
      ctx.font = '500 18px Cairo, sans-serif';
      ctx.fillText(contactLine, W / 2, y);
      y += 22;
      ctx.fillStyle = accent;
      ctx.fillRect(pad, y, contentW, 3);
      y += 42;
      ctx.textAlign = isRtl ? 'right' : 'left';
    } else {
      // Classic
      if (cv.photoDataUrl) {
        await drawPhoto(isRtl ? pad + 56 : W - pad - 56, 105, 112, accent);
      }
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 40px Cairo, sans-serif';
      ctx.fillText(displayName, anchorX, 92);
      ctx.fillStyle = accent;
      ctx.font = '700 24px Cairo, sans-serif';
      ctx.fillText(displayTitle, anchorX, 134);
      ctx.fillStyle = '#475569';
      ctx.font = '500 18px Cairo, sans-serif';
      ctx.fillText(contactLine, anchorX, 174);
      ctx.fillStyle = accent;
      ctx.fillRect(pad, 198, contentW, 4);
      y = 248;
    }

    const drawHeading = (title: string) => {
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = accent;
      ctx.font = '800 24px Cairo, sans-serif';
      ctx.fillText(title, anchorX, y);
      y += 10;
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(pad, y, contentW, 2);
      y += 32;
    };

    const drawSummary = () => {
      if (!cv.summary && !(isBilingual && cv.summaryEn)) return;
      drawHeading(labels.summary);
      ctx.fillStyle = '#334155';
      ctx.font = '500 20px Cairo, sans-serif';
      const primary = cv.lang === 'en' ? cv.summaryEn || cv.summary : cv.summary;
      for (const line of wrapLines(ctx, primary, contentW)) {
        ctx.fillText(line, anchorX, y);
        y += 30;
      }
      if (isBilingual && cv.summaryEn) {
        y += 6;
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#475569';
        ctx.font = '500 18px Cairo, sans-serif';
        for (const line of wrapLines(ctx, cv.summaryEn, contentW)) {
          ctx.fillText(line, pad, y);
          y += 26;
        }
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
      }
      y += 20;
    };

    const drawExperience = () => {
      if (!cv.experiences.length) return;
      drawHeading(labels.experience);
      for (const exp of cv.experiences) {
        const roleLine = isBilingual
          ? [exp.role, exp.roleEn].filter(Boolean).join('  |  ')
          : cv.lang === 'en'
            ? exp.roleEn || exp.role
            : exp.role;
        const compLine = isBilingual
          ? [exp.company, exp.companyEn].filter(Boolean).join(' / ')
          : cv.lang === 'en'
            ? exp.companyEn || exp.company
            : exp.company;

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 22px Cairo, sans-serif';
        ctx.fillText(roleLine, anchorX, y);
        y += 28;
        ctx.fillStyle = accent;
        ctx.font = '600 18px Cairo, sans-serif';
        ctx.fillText(`${compLine}  —  ${exp.period}`, anchorX, y);
        y += 28;
        ctx.fillStyle = '#334155';
        ctx.font = '500 18px Cairo, sans-serif';
        const descPrimary = cv.lang === 'en' ? exp.descriptionEn || exp.description : exp.description;
        for (const line of wrapLines(ctx, descPrimary, contentW)) {
          ctx.fillText(line, anchorX, y);
          y += 26;
        }
        if (isBilingual && exp.descriptionEn) {
          ctx.direction = 'ltr';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#475569';
          ctx.font = '500 17px Cairo, sans-serif';
          for (const line of wrapLines(ctx, exp.descriptionEn, contentW)) {
            ctx.fillText(line, pad, y);
            y += 24;
          }
          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
        }
        y += 16;
      }
    };

    const drawEducation = () => {
      if (!cv.education.length) return;
      drawHeading(labels.education);
      for (const edu of cv.education) {
        const deg = isBilingual ? [edu.degree, edu.degreeEn].filter(Boolean).join(' | ') : cv.lang === 'en' ? edu.degreeEn || edu.degree : edu.degree;
        const sch = isBilingual ? [edu.school, edu.schoolEn].filter(Boolean).join(' / ') : cv.lang === 'en' ? edu.schoolEn || edu.school : edu.school;
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 21px Cairo, sans-serif';
        ctx.fillText(deg, anchorX, y);
        y += 26;
        ctx.fillStyle = '#475569';
        ctx.font = '500 18px Cairo, sans-serif';
        ctx.fillText(`${sch} (${edu.year})`, anchorX, y);
        y += 32;
      }
      y += 10;
    };

    drawSummary();
    if (cv.template === 'academic') {
      drawEducation();
      drawExperience();
    } else {
      drawExperience();
      drawEducation();
    }

    const allSkills = isBilingual
      ? [...cv.skills, ...(cv.skillsEn || [])]
      : cv.lang === 'en' && cv.skillsEn?.length
        ? cv.skillsEn
        : cv.skills;
    if (allSkills.length) {
      drawHeading(labels.skills);
      ctx.fillStyle = '#1E293B';
      ctx.font = '600 19px Cairo, sans-serif';
      for (const line of wrapLines(ctx, allSkills.join('  •  '), contentW)) {
        ctx.fillText(line, anchorX, y);
        y += 28;
      }
      y += 16;
    }

    const allLangs = isBilingual
      ? [...cv.languages, ...(cv.languagesEn || [])]
      : cv.lang === 'en' && cv.languagesEn?.length
        ? cv.languagesEn
        : cv.languages;
    if (allLangs.length) {
      drawHeading(labels.languages);
      ctx.fillStyle = '#1E293B';
      ctx.font = '600 19px Cairo, sans-serif';
      ctx.fillText(allLangs.join('  •  '), anchorX, y);
      y += 38;
    }

    const allCourses = isBilingual
      ? [...cv.courses, ...(cv.coursesEn || [])]
      : cv.lang === 'en' && cv.coursesEn?.length
        ? cv.coursesEn
        : cv.courses;
    if (allCourses.length) {
      drawHeading(labels.courses);
      ctx.fillStyle = '#1E293B';
      ctx.font = '500 19px Cairo, sans-serif';
      for (const c of allCourses) {
        ctx.fillText(`• ${c}`, anchorX, y);
        y += 28;
      }
    }
  }

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  const safeName = (cv.fullName || cv.fullNameEn || cv.title || 'ScanPro-CV').replace(/[^\w\u0600-\u06FF-]+/g, '_');
  triggerDownload(pdf.output('blob'), `${safeName}_A4.pdf`);
}
