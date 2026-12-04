// توليد قوالب Excel للاستيراد (معلمات، برامج، مؤشرات) في public/templates و templates/
// التشغيل: npm run templates
import ExcelJS from 'exceljs';
import { mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const outPublic = path.join(root, 'public/templates');
const outRoot = path.join(root, 'templates');
await mkdir(outPublic, { recursive: true });
await mkdir(outRoot, { recursive: true });

async function build(name, title, headers, samples, notes) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'منصة إدارة النشاط المدرسي';
  const ws = wb.addWorksheet('البيانات', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  const h = ws.addRow(headers.map((x) => x.label));
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C5C' } };
  h.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  headers.forEach((x, i) => { ws.getColumn(i + 1).width = x.width ?? 20; });
  samples.forEach((r) => ws.addRow(r));
  headers.forEach((x, i) => {
    if (x.list) for (let r = 2; r <= 500; r++) ws.getCell(r, i + 1).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${x.list.join(',')}"`] };
  });
  const info = wb.addWorksheet('تعليمات', { views: [{ rightToLeft: true }] });
  info.getColumn(1).width = 110;
  info.addRow([title]).font = { bold: true, size: 14, color: { argb: 'FF0F4C5C' } };
  notes.forEach((n) => info.addRow([`• ${n}`]));
  const file = path.join(outPublic, name);
  await wb.xlsx.writeFile(file);
  await copyFile(file, path.join(outRoot, name));
  console.log('✓', name);
}

await build('teachers-import-template.xlsx', 'قالب استيراد المستخدمات (معلمات ورائدات نشاط ومشرفات)', [
  { label: 'الاسم الكامل', width: 28 }, { label: 'رقم الهوية', width: 14 }, { label: 'الصلاحية', width: 16, list: ['معلمة', 'رائدة النشاط', 'مشرفة / مراجعة'] },
  { label: 'الجوال', width: 16 }, { label: 'المسمى الوظيفي', width: 18 }, { label: 'التخصص', width: 18 }, { label: 'الرقم الوظيفي', width: 16 },
], [
  ['نورة عبدالله (مثال)', '1000000001', 'معلمة', '0500000001', 'معلمة', 'لغة عربية', 'T-1001'],
  ['سارة محمد (مثال)', '1000000002', 'معلمة', '0500000002', 'معلمة', 'علوم', 'T-1002'],
], [
  'احذفي صفوف الأمثلة قبل الاستيراد. الاسم الكامل ورقم الهوية مطلوبان.',
  'رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2، ويُستخدم لتسجيل الدخول.',
  'الصلاحية: معلمة، أو رائدة النشاط، أو مشرفة / مراجعة. إذا تُركت فارغة تكون «معلمة».',
  'بعد الاستيراد تظهر رموز التفعيل مرة واحدة مع زر لتنزيلها في Excel؛ أعطي كل موظفة رمزها.',
  'تدخل الموظفة المنصة ← «تفعيل الحساب» ← رقم الهوية والرمز ← تختار كلمة مرورها.',
  'لا تضعي كلمات مرور في هذا الملف.',
]);

await build('programs-import-template.xlsx', 'قالب استيراد بنك البرامج والمناسبات', [
  { label: 'اسم البرنامج', width: 30 }, { label: 'النوع', width: 12, list: ['برنامج', 'مبادرة', 'مناسبة', 'مسابقة', 'حملة', 'ورشة', 'زيارة', 'تطوع', 'أخرى'] },
  { label: 'المجال', width: 22 }, { label: 'الوصف', width: 34 }, { label: 'الهدف العام', width: 28 }, { label: 'الأهداف التفصيلية', width: 34 },
  { label: 'الفئة المستهدفة', width: 18 }, { label: 'الصفوف', width: 12 }, { label: 'العدد المتوقع', width: 12 }, { label: 'تاريخ التنفيذ', width: 14 },
  { label: 'المكان', width: 16 }, { label: 'المدة', width: 12 }, { label: 'الموارد', width: 24 }, { label: 'الميزانية', width: 10 },
  { label: 'مؤشر النجاح', width: 24 }, { label: 'أداة قياس الأثر', width: 16, list: ['استبانة', 'ملاحظة', 'اختبار قبلي وبعدي', 'مقابلة', 'نسبة مشاركة', 'أخرى'] },
  { label: 'رابط المحتوى المرجعي', width: 30 }, { label: 'الأولوية', width: 10, list: ['منخفضة', 'متوسطة', 'عالية'] },
], [
  ['يوم التأسيس (مثال)', 'مناسبة', 'المجال الوطني', 'فعاليات ذكرى التأسيس', 'تعزيز الهوية', 'التعريف بتاريخ الدولة السعودية الأولى، تنمية الانتماء', 'جميع الطالبات', '1,2,3,4,5,6', 300, '2027-02-22', 'الساحة', 'يوم', 'أزياء تراثية', 1500, 'مشاركة 90%', 'استبانة', 'https://ien.edu.sa', 'عالية'],
], [
  'احذفي صف المثال قبل الاستيراد. اسم البرنامج مطلوب (3 أحرف على الأقل).',
  'المجال يجب أن يطابق اسم مجال موجود في الإعدادات تمامًا، وإلا يُستورد البرنامج بدون مجال.',
  'الصفوف أرقام من 1 إلى 6 مفصولة بفاصلة. التاريخ بصيغة YYYY-MM-DD أو DD/MM/YYYY.',
  'الرابط المرجعي يجب أن يبدأ بـ https:// (مثل روابط بوابة عين).',
]);

await build('indicators-import-template.xlsx', 'قالب استيراد مؤشرات التقويم الخارجي', [
  { label: 'رقم المؤشر', width: 12 }, { label: 'المعيار', width: 22 }, { label: 'المجال', width: 22 }, { label: 'نص المؤشر', width: 50 },
  { label: 'المطلوب', width: 40 }, { label: 'موعد الاستحقاق', width: 16 },
], [
  ['5.1.1', 'النشاط الطلابي (مثال)', 'التعليم والتعلم', 'تنفذ المدرسة برامج نشاط متنوعة', 'الخطة + تقارير البرامج', '2027-01-15'],
], [
  'احذفي صف المثال قبل الاستيراد. رقم المؤشر والمجال ونص المؤشر مطلوبة.',
  'إذا تكرر رقم مؤشر موجود يتم تحديثه بدل إنشاء مؤشر مكرر.',
]);
