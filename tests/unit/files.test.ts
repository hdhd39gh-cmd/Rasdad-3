import { describe, expect, it } from 'vitest';
import { checkFileMeta, sniffMatches, validateFile, extensionOf, randomFileName, safeDisplayName, EVIDENCE_CATEGORIES } from '@/lib/files';

const MB = 1024 * 1024;
const limits = { maxMb: 10, maxVideoMb: 40 };

describe('التحقق من الملفات المرفوعة', () => {
  it('يقبل الصور وPDF ضمن الحد', () => {
    expect(checkFileMeta({ name: 'a.JPG', type: 'image/jpeg', size: 2 * MB }, EVIDENCE_CATEGORIES, limits).ok).toBe(true);
    expect(checkFileMeta({ name: 'r.pdf', type: 'application/pdf', size: MB }, EVIDENCE_CATEGORIES, limits).ok).toBe(true);
  });
  it('يرفض الأنواع غير المسموحة', () => {
    const r = checkFileMeta({ name: 'virus.exe', type: 'application/x-msdownload', size: 100 }, EVIDENCE_CATEGORIES, limits);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('غير مسموح');
    expect(checkFileMeta({ name: 'page.html', type: 'text/html', size: 100 }, EVIDENCE_CATEGORIES, limits).ok).toBe(false);
    expect(checkFileMeta({ name: 'x.svg', type: 'image/svg+xml', size: 100 }, EVIDENCE_CATEGORIES, limits).ok).toBe(false);
  });
  it('يرفض عدم تطابق MIME مع الامتداد', () => {
    expect(checkFileMeta({ name: 'a.jpg', type: 'application/pdf', size: 100 }, EVIDENCE_CATEGORIES, limits).error).toContain('لا يطابق');
  });
  it('يرفض الحجم الزائد والفارغ، ويطبق حد الفيديو', () => {
    expect(checkFileMeta({ name: 'a.png', type: 'image/png', size: 11 * MB }, EVIDENCE_CATEGORIES, limits).error).toContain('يتجاوز');
    expect(checkFileMeta({ name: 'a.png', type: 'image/png', size: 0 }, EVIDENCE_CATEGORIES, limits).ok).toBe(false);
    expect(checkFileMeta({ name: 'v.mp4', type: 'video/mp4', size: 30 * MB }, EVIDENCE_CATEGORIES, limits).ok).toBe(true);
    expect(checkFileMeta({ name: 'v.mp4', type: 'video/mp4', size: 41 * MB }, EVIDENCE_CATEGORIES, limits).ok).toBe(false);
  });
  it('يتحقق من التوقيع الثنائي', () => {
    expect(sniffMatches(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'jpg')).toBe(true);
    expect(sniffMatches(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'pdf')).toBe(true);
    expect(sniffMatches(new Uint8Array([0x3c, 0x68, 0x74, 0x6d]), 'jpg')).toBe(false);
  });
  it('يرفض ملفًا امتداده صورة ومحتواه HTML', async () => {
    const f = new File(['<html><script>alert(1)</script>'], 'fake.jpg', { type: 'image/jpeg' });
    const r = await validateFile(f, EVIDENCE_CATEGORIES, limits);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('محتوى الملف');
  });
  it('يقبل PDF حقيقيًا', async () => {
    const f = new File(['%PDF-1.7\n...'], 'r.pdf', { type: 'application/pdf' });
    expect((await validateFile(f, EVIDENCE_CATEGORIES, limits)).ok).toBe(true);
  });
  it('أسماء التخزين عشوائية لا تعتمد على الاسم الأصلي', () => {
    const n = randomFileName('JPG');
    expect(n).toMatch(/^[0-9a-f]{24}\.jpg$/);
    expect(randomFileName('jpg')).not.toBe(n);
    expect(extensionOf('my.photo.PNG')).toBe('png');
    expect(safeDisplayName('../../etc/<x>.png')).not.toMatch(/[/<>]/);
  });
});
