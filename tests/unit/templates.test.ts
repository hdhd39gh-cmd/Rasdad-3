// التأكد أن قوالب Excel المرفقة تُقرأ وتُحوّل بشكل صحيح (تطابق العناوين مع خرائط الاستيراد)
import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { readExcel, TEACHER_IMPORT_MAP, PROGRAM_IMPORT_MAP, INDICATOR_IMPORT_MAP } from '@/lib/excel';
import { mapProgramRows, mapUserRows, mapIndicatorRows } from '@/lib/importers';

async function load(name: string) {
  const buf = await readFile(`public/templates/${name}`);
  return { size: buf.length, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) } as unknown as File;
}

describe('قوالب الاستيراد', () => {
  it('قالب المعلمات', async () => {
    const rows = await readExcel(await load('teachers-import-template.xlsx'), TEACHER_IMPORT_MAP);
    const r = mapUserRows(rows);
    expect(r.valid).toHaveLength(2);
    expect(r.valid[0]).toMatchObject({ role: 'teacher', specialty: 'لغة عربية', national_id: '1000000001' });
  });
  it('قالب البرامج', async () => {
    const rows = await readExcel(await load('programs-import-template.xlsx'), PROGRAM_IMPORT_MAP);
    const r = mapProgramRows(rows, []);
    expect(r.errors).toEqual([]);
    expect(r.valid[0]).toMatchObject({ program_type: 'occasion', start_date: '2027-02-22', grades: ['1', '2', '3', '4', '5', '6'], impact_tool: 'survey', priority: 'high', reference_url: 'https://ien.edu.sa/' });
  });
  it('قالب المؤشرات', async () => {
    const rows = await readExcel(await load('indicators-import-template.xlsx'), INDICATOR_IMPORT_MAP);
    expect(mapIndicatorRows(rows).valid[0]).toMatchObject({ number: '5.1.1', due_date: '2027-01-15' });
  });
});
