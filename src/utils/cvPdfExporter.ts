import { jsPDF } from 'jspdf';
import { CvDraft } from '../types';
import { loadImage } from './imageEngine';
import { triggerDownload } from './pdfExporter';

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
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

/**
 * Renders a crisp 150-DPI A4 CV canvas (1240 x 1754) with full Arabic RTL & English LTR support,
 * then wraps it in a clean A4 jsPDF document ready for job applications.
 */
export async function exportCvToA4Pdf(cv: CvDraft): Promise<void> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const isRtl = cv.lang === 'ar';
  const accent = cv.accentColor || '#0EA5E9';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.direction = isRtl ? 'rtl' : 'ltr';

  const labels = isRtl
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

  const drawPhoto = async (cx: number, cy: number, r: number) => {
    if (!cv.photoDataUrl) return;
    try {
      const img = await loadImage(cv.photoDataUrl);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      const s = Math.max((r * 2) / img.width, (r * 2) / img.height);
      const dw = img.width * s;
      const dh = img.height * s;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } catch {
      // skip invalid photo
    }
  };

  if (cv.template === 'creative') {
    // Two-column creative layout
    const sideW = 390;
    const sideX = isRtl ? W - sideW : 0;
    const mainX = isRtl ? 56 : sideW + 56;
    const mainW = W - sideW - 112;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(sideX, 0, sideW, H);
    ctx.fillStyle = accent;
    ctx.fillRect(sideX, 0, sideW, 14);

    let sy = 80;
    if (cv.photoDataUrl) {
      await drawPhoto(sideX + sideW / 2, sy + 70, 74);
      sy += 180;
    }

    const sideTextX = isRtl ? sideX + sideW - 32 : sideX + 32;
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px Cairo, sans-serif';
    for (const line of wrapLines(ctx, cv.fullName || 'الاسم الكامل', sideW - 64)) {
      ctx.fillText(line, sideTextX, sy);
      sy += 42;
    }
    ctx.fillStyle = '#38BDF8';
    ctx.font = '600 22px Cairo, sans-serif';
    for (const line of wrapLines(ctx, cv.jobTitle || '', sideW - 64)) {
      ctx.fillText(line, sideTextX, sy);
      sy += 32;
    }

    sy += 24;
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 19px Cairo, sans-serif';
    [cv.email, cv.phone, cv.location, cv.website].filter(Boolean).forEach((item) => {
      ctx.fillText(item, sideTextX, sy);
      sy += 32;
    });

    const drawSideList = (title: string, items: string[]) => {
      if (!items.length) return;
      sy += 24;
      ctx.fillStyle = accent;
      ctx.font = '700 22px Cairo, sans-serif';
      ctx.fillText(title, sideTextX, sy);
      sy += 12;
      ctx.fillRect(sideX + 32, sy, sideW - 64, 2);
      sy += 28;
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 19px Cairo, sans-serif';
      items.forEach((it) => {
        ctx.fillText(`• ${it}`, sideTextX, sy);
        sy += 30;
      });
    };

    drawSideList(labels.skills, cv.skills);
    drawSideList(labels.languages, cv.languages);
    drawSideList(labels.courses, cv.courses);

    // Main column
    let my = 90;
    const mx = isRtl ? mainX + mainW : mainX;
    ctx.textAlign = isRtl ? 'right' : 'left';

    const drawMainHeading = (title: string) => {
      ctx.fillStyle = accent;
      ctx.font = '800 26px Cairo, sans-serif';
      ctx.fillText(title, mx, my);
      my += 12;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(mainX, my, mainW, 3);
      my += 34;
    };

    if (cv.summary) {
      drawMainHeading(labels.summary);
      ctx.fillStyle = '#334155';
      ctx.font = '500 21px Cairo, sans-serif';
      for (const l of wrapLines(ctx, cv.summary, mainW)) {
        ctx.fillText(l, mx, my);
        my += 32;
      }
      my += 26;
    }

    if (cv.experiences.length) {
      drawMainHeading(labels.experience);
      for (const exp of cv.experiences) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 23px Cairo, sans-serif';
        ctx.fillText(exp.role, mx, my);
        my += 30;
        ctx.fillStyle = accent;
        ctx.font = '600 19px Cairo, sans-serif';
        ctx.fillText(`${exp.company}  |  ${exp.period}`, mx, my);
        my += 30;
        ctx.fillStyle = '#334155';
        ctx.font = '500 19px Cairo, sans-serif';
        for (const l of wrapLines(ctx, exp.description, mainW)) {
          ctx.fillText(l, mx, my);
          my += 28;
        }
        my += 20;
      }
    }

    if (cv.education.length) {
      drawMainHeading(labels.education);
      for (const edu of cv.education) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 22px Cairo, sans-serif';
        ctx.fillText(edu.degree, mx, my);
        my += 28;
        ctx.fillStyle = '#475569';
        ctx.font = '500 19px Cairo, sans-serif';
        ctx.fillText(`${edu.school} — ${edu.year}`, mx, my);
        my += 36;
      }
    }
  } else {
    // Classic or Modern single-column ATS layout
    const pad = 74;
    const contentW = W - pad * 2;
    const anchorX = isRtl ? W - pad : pad;
    let y = 70;

    if (cv.template === 'modern') {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 220);
      if (cv.photoDataUrl) {
        await drawPhoto(isRtl ? pad + 64 : W - pad - 64, 110, 62);
      }
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 44px Cairo, sans-serif';
      ctx.fillText(cv.fullName || '', anchorX, 95);
      ctx.fillStyle = '#E0F2FE';
      ctx.font = '600 26px Cairo, sans-serif';
      ctx.fillText(cv.jobTitle || '', anchorX, 138);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '500 19px Cairo, sans-serif';
      const contactLine = [cv.email, cv.phone, cv.location, cv.website].filter(Boolean).join('   •   ');
      ctx.fillText(contactLine, anchorX, 184);
      y = 275;
    } else {
      // Classic ATS header
      if (cv.photoDataUrl) {
        await drawPhoto(isRtl ? pad + 56 : W - pad - 56, 105, 56);
      }
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 44px Cairo, sans-serif';
      ctx.fillText(cv.fullName || '', anchorX, 92);
      ctx.fillStyle = accent;
      ctx.font = '700 26px Cairo, sans-serif';
      ctx.fillText(cv.jobTitle || '', anchorX, 134);
      ctx.fillStyle = '#475569';
      ctx.font = '500 19px Cairo, sans-serif';
      const contactLine = [cv.email, cv.phone, cv.location, cv.website].filter(Boolean).join('  |  ');
      ctx.fillText(contactLine, anchorX, 174);
      ctx.fillStyle = accent;
      ctx.fillRect(pad, 198, contentW, 4);
      y = 250;
    }

    const drawHeading = (title: string) => {
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = accent;
      ctx.font = '800 26px Cairo, sans-serif';
      ctx.fillText(title, anchorX, y);
      y += 10;
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(pad, y, contentW, 2);
      y += 34;
    };

    if (cv.summary) {
      drawHeading(labels.summary);
      ctx.fillStyle = '#334155';
      ctx.font = '500 21px Cairo, sans-serif';
      for (const line of wrapLines(ctx, cv.summary, contentW)) {
        ctx.fillText(line, anchorX, y);
        y += 32;
      }
      y += 22;
    }

    if (cv.experiences.length) {
      drawHeading(labels.experience);
      for (const exp of cv.experiences) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 23px Cairo, sans-serif';
        ctx.fillText(exp.role, anchorX, y);
        y += 30;
        ctx.fillStyle = accent;
        ctx.font = '600 19px Cairo, sans-serif';
        ctx.fillText(`${exp.company}  —  ${exp.period}`, anchorX, y);
        y += 30;
        ctx.fillStyle = '#334155';
        ctx.font = '500 19px Cairo, sans-serif';
        for (const line of wrapLines(ctx, exp.description, contentW)) {
          ctx.fillText(line, anchorX, y);
          y += 28;
        }
        y += 18;
      }
    }

    if (cv.education.length) {
      drawHeading(labels.education);
      for (const edu of cv.education) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 22px Cairo, sans-serif';
        ctx.fillText(edu.degree, anchorX, y);
        y += 28;
        ctx.fillStyle = '#475569';
        ctx.font = '500 19px Cairo, sans-serif';
        ctx.fillText(`${edu.school} (${edu.year})`, anchorX, y);
        y += 34;
      }
      y += 12;
    }

    if (cv.skills.length) {
      drawHeading(labels.skills);
      ctx.fillStyle = '#1E293B';
      ctx.font = '600 20px Cairo, sans-serif';
      for (const line of wrapLines(ctx, cv.skills.join('  •  '), contentW)) {
        ctx.fillText(line, anchorX, y);
        y += 30;
      }
      y += 18;
    }

    if (cv.languages.length) {
      drawHeading(labels.languages);
      ctx.fillStyle = '#1E293B';
      ctx.font = '600 20px Cairo, sans-serif';
      ctx.fillText(cv.languages.join('  •  '), anchorX, y);
      y += 42;
    }

    if (cv.courses.length) {
      drawHeading(labels.courses);
      ctx.fillStyle = '#1E293B';
      ctx.font = '500 20px Cairo, sans-serif';
      for (const c of cv.courses) {
        ctx.fillText(`• ${c}`, anchorX, y);
        y += 30;
      }
    }
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  const safeName = (cv.fullName || cv.title || 'ScanPro-CV').replace(/[^\w\u0600-\u06FF-]+/g, '_');
  triggerDownload(pdf.output('blob'), `${safeName}_A4.pdf`);
}
