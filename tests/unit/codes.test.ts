import { describe, expect, it } from 'vitest';
import { generateAccessCode, normalizeCode, isValidCodeFormat, hashSecret, timingSafeEqual, lockoutMinutes, codeHint, CODE_ALPHABET, normalizeNationalId, isValidNationalId } from '../../server/lib/codes';

const PEPPER = 'test-pepper-0123456789abcdef';

describe('رموز الدخول', () => {
  it('يولد رمزًا بالصيغة الصحيحة دون محارف ملتبسة', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateAccessCode()));
    expect(codes.size).toBe(200);
    for (const c of codes) {
      expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(c).not.toMatch(/[01OIL]/);
      expect(isValidCodeFormat(c)).toBe(true);
    }
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });
  it('يوحد الإدخال', () => {
    expect(normalizeCode(' abcd-efgh ')).toBe('ABCDEFGH');
    expect(isValidCodeFormat('short')).toBe(false);
  });
  it('التجزئة حتمية وتعتمد على pepper ولا تكشف الرمز', async () => {
    const a = await hashSecret('ABCDEFGHJKMN', PEPPER);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashSecret('ABCDEFGHJKMN', PEPPER)).toBe(a);
    expect(await hashSecret('ABCDEFGHJKMN', PEPPER + 'x')).not.toBe(a);
    expect(a).not.toContain('ABCD');
    await expect(hashSecret('x', 'short')).rejects.toThrow();
  });
  it('المقارنة بزمن ثابت', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });
  it('رقم الهوية: يقبل الأرقام العربية ويرفض غير الصحيح', () => {
    expect(normalizeNationalId('١٠٢٣٤٥٦٧٨٩')).toBe('1023456789');
    expect(isValidNationalId('1023456789')).toBe(true);
    expect(isValidNationalId('2023456789')).toBe(true);
    expect(isValidNationalId('3023456789')).toBe(false);
    expect(isValidNationalId('102345678')).toBe(false);
  });
  it('القفل التدريجي يتضاعف ولا يتجاوز يومًا', () => {
    expect(lockoutMinutes(4, 5, 15)).toBe(0);
    expect(lockoutMinutes(5, 5, 15)).toBe(15);
    expect(lockoutMinutes(10, 5, 15)).toBe(30);
    expect(lockoutMinutes(15, 5, 15)).toBe(60);
    expect(lockoutMinutes(500, 5, 15)).toBe(1440);
  });
  it('تلميح الرمز يكشف محرفين فقط', () => {
    expect(codeHint('ABCD-EFGH')).toBe('…GH');
  });
});
