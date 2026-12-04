// توليد PDF عربي من عناصر الصفحة (الخط والتشكيل العربي يرسمهما المتصفح بدقة)
// يُقسم المحتوى إلى كتل [data-pdf-block] ولا تُقسم الكتلة بين صفحتين إلا إن كانت أطول من صفحة كاملة،
// فتبقى الصور والعناوين متماسكة على مقاس A4.

const A4 = { w: 210, h: 297, margin: 10 };

export async function exportElementToPdf(root: HTMLElement, fileName: string, opts: { footer?: string } = {}) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const usableW = A4.w - A4.margin * 2;
  const usableH = A4.h - A4.margin * 2 - 6; // مساحة التذييل
  let y = A4.margin;
  root.classList.add('pdf-mode');
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
  // الكتل العليا فقط (تجاهل الكتل المتداخلة داخل كتلة أخرى) والظاهرة فعليًا
  const blocks = Array.from(root.querySelectorAll<HTMLElement>('[data-pdf-block]')).filter((b) => {
    const parent = b.parentElement?.closest('[data-pdf-block]');
    return (!parent || !root.contains(parent)) && b.offsetParent !== null;
  });
  const targets = blocks.length ? blocks : [root];

  for (const el of targets) {
    if (el.dataset.pdfBlock === 'break') {
      if (y > A4.margin) { pdf.addPage(); y = A4.margin; }
      continue;
    }
    const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    if (!canvas.width || !canvas.height) continue;
    const ratio = usableW / canvas.width;
    const h = canvas.height * ratio;
    if (h <= usableH) {
      if (y + h > A4.margin + usableH) { pdf.addPage(); y = A4.margin; }
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', A4.margin, y, usableW, h);
      y += h + 3;
    } else {
      // كتلة أطول من صفحة: تُقطع على شرائح بارتفاع الصفحة
      const sliceHpx = Math.floor(usableH / ratio);
      for (let sy = 0; sy < canvas.height; sy += sliceHpx) {
        if (y > A4.margin) { pdf.addPage(); y = A4.margin; }
        const slice = document.createElement('canvas');
        slice.width = canvas.width;
        slice.height = Math.min(sliceHpx, canvas.height - sy);
        slice.getContext('2d')!.drawImage(canvas, 0, sy, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
        const sh = slice.height * ratio;
        pdf.addImage(slice.toDataURL('image/jpeg', 0.9), 'JPEG', A4.margin, y, usableW, sh);
        y += sh + 3;
      }
    }
  }
  } finally {
    root.classList.remove('pdf-mode');
  }
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.setTextColor(120);
    pdf.text(`${i} / ${pages}`, A4.w / 2, A4.h - 5, { align: 'center' });
    if (opts.footer) pdf.text(opts.footer.replace(/[^\x20-\x7E]/g, ''), A4.margin, A4.h - 5);
  }
  pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}

/** طباعة صفحة A4 مع أنماط الطباعة المخصصة في index.css */
export function printPage() {
  window.print();
}
