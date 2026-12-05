// تجميع كل وظيفة خادمية في ملف واحد مستقل لـ Supabase Edge Functions
// الناتج: supabase/functions/<الاسم>/index.ts — يُلصق كما هو في لوحة Supabase (Edge Functions ← Via Editor)
// التشغيل: npm run functions
import { rolldown } from 'rolldown';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const apiDir = path.join(root, 'server/api');
const outDir = path.join(root, 'supabase/functions');
const tmp = path.join(root, 'node_modules/.tmp/functions');
const version = async (pkg) => JSON.parse(await readFile(path.join(root, 'node_modules', pkg, 'package.json'), 'utf8')).version;
// --inline: تضمين المكتبات داخل الملف (للاختبار دون إنترنت)
const INLINE = process.argv.includes('--inline');
const deps = INLINE ? {} : { zod: `npm:zod@${await version('zod')}`, '@supabase/supabase-js': `npm:@supabase/supabase-js@${await version('@supabase/supabase-js')}` };

await rm(outDir, { recursive: true, force: true });
await mkdir(tmp, { recursive: true });
const names = (await readdir(apiDir)).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, '')).sort();
for (const name of names) {
  const entry = path.join(tmp, `${name}.ts`);
  await writeFile(entry, `import handler from ${JSON.stringify(path.join(apiDir, name + '.ts'))};\nDeno.serve(handler);\n`);
  const bundle = await rolldown({ input: entry, external: Object.keys(deps), platform: INLINE ? 'browser' : 'neutral', logLevel: 'silent' });
  const { output } = await bundle.generate({ format: 'esm' });
  await bundle.close();
  let code = output[0].code;
  for (const [bare, spec] of Object.entries(deps)) code = code.replaceAll(`from "${bare}"`, `from "${spec}"`);
  const bad = code.match(/^import[^\n]*from "(?!npm:)[^"]+"/m);
  if (bad) throw new Error(`${name}: استيراد غير متوقع ${bad[0]}`);
  const header = `// وظيفة «${name}» — ملف مولد تلقائيًا من server/api/${name}.ts عبر: npm run functions\n// للنشر: Supabase ← Edge Functions ← Deploy a new function ← Via Editor ← الاسم: ${name} ← الصقي هذا الملف كاملًا ← Deploy\n`;
  await mkdir(path.join(outDir, name), { recursive: true });
  await writeFile(path.join(outDir, name, 'index.ts'), header + code);
  console.log(`✓ ${name} (${(code.length / 1024).toFixed(1)} KB)`);
}
