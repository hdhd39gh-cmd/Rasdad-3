// استيراد وتصدير Excel عبر ExcelJS (تحميل كسول لتقليل حجم الحزمة)
export interface Column<T> { header: string; key: keyof T | string; width?: number; value?: (row: T) => unknown }

/** تصدير صفوف إلى ملف xlsx باتجاه RTL */
export async function exportExcel<T>(fileName: string, sheetName: string, columns: Column<T>[], rows: T[], title?: string) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'منصة إدارة النشاط المدرسي';
  const ws = wb.addWorksheet(sheetName.slice(0, 31), { views: [{ rightToLeft: true, state: 'frozen', ySplit: title ? 2 : 1 }] });
  if (title) {
    ws.addRow([title]);
    ws.mergeCells(1, 1, 1, columns.length);
    ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF0F4C5C' } };
    ws.getRow(1).alignment = { horizontal: 'center' };
  }
  const header = ws.addRow(columns.map((c) => c.header));
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C5C' } };
  header.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  columns.forEach((c, i) => (ws.getColumn(i + 1).width = c.width ?? 18));
  for (const r of rows) {
    ws.addRow(columns.map((c) => {
      const v = c.value ? c.value(r) : (r as Record<string, unknown>)[c.key as string];
      return Array.isArray(v) ? v.join('، ') : v ?? '';
    })).alignment = { wrapText: true, vertical: 'top' };
  }
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileName}.xlsx`);
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** قراءة أول ورقة من ملف Excel وتحويلها لكائنات حسب خريطة العناوين العربية */
export async function readExcel(file: File, headerMap: Record<string, string>, maxRows = 1000): Promise<Record<string, string>[]> {
  if (file.size > 5 * 1024 * 1024) throw new Error('ملف Excel أكبر من 5 ميجابايت');
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('الملف لا يحتوي على أوراق');
  // البحث عن صف العناوين في أول 5 صفوف
  let headerRow = 1;
  const known = Object.keys(headerMap);
  for (let r = 1; r <= Math.min(5, ws.rowCount); r++) {
    const vals = (ws.getRow(r).values as unknown[]).map((v) => String(v ?? '').trim());
    if (vals.some((v) => known.includes(v))) { headerRow = r; break; }
  }
  const headers = (ws.getRow(headerRow).values as unknown[]).map((v) => String(v ?? '').trim());
  const out: Record<string, string>[] = [];
  ws.eachRow((row, idx) => {
    if (idx <= headerRow || out.length >= maxRows) return;
    const obj: Record<string, string> = {};
    let any = false;
    headers.forEach((h, col) => {
      const key = headerMap[h];
      if (!key) return;
      const cell = row.getCell(col);
      let v: unknown = cell.value;
      if (v instanceof Date) v = v.toISOString().slice(0, 10);
      else if (v && typeof v === 'object' && 'text' in (v as object)) v = (v as { text: string }).text;
      else if (v && typeof v === 'object' && 'result' in (v as object)) v = (v as { result: unknown }).result;
      const s = String(v ?? '').trim();
      if (s) any = true;
      obj[key] = s;
    });
    if (any) out.push(obj);
  });
  return out;
}

/** خرائط عناوين قوالب الاستيراد (templates/*.xlsx) */
export const TEACHER_IMPORT_MAP: Record<string, string> = {
  'الاسم الكامل': 'full_name', 'رقم الهوية': 'national_id', 'الصلاحية': 'role', 'الدور': 'role', 'الجوال': 'phone',
  'المسمى الوظيفي': 'job_title', 'التخصص': 'specialty', 'الرقم الوظيفي': 'employee_no',
};
export const PROGRAM_IMPORT_MAP: Record<string, string> = {
  'اسم البرنامج': 'title', 'النوع': 'program_type', 'المجال': 'field', 'الوصف': 'description', 'الهدف العام': 'general_goal',
  'الأهداف التفصيلية': 'detailed_goals', 'الفئة المستهدفة': 'target_group', 'الصفوف': 'grades', 'العدد المتوقع': 'expected_beneficiaries',
  'تاريخ التنفيذ': 'start_date', 'المكان': 'location', 'المدة': 'duration_label', 'الموارد': 'resources', 'الميزانية': 'budget',
  'مؤشر النجاح': 'success_indicator', 'أداة قياس الأثر': 'impact_tool', 'رابط المحتوى المرجعي': 'reference_url', 'الأولوية': 'priority',
};
export const INDICATOR_IMPORT_MAP: Record<string, string> = {
  'رقم المؤشر': 'number', 'المعيار': 'standard', 'المجال': 'domain', 'نص المؤشر': 'text', 'المطلوب': 'requirement', 'موعد الاستحقاق': 'due_date',
};
