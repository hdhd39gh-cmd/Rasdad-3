// قراءة متغيرات البيئة في Node (خادم اختياري) وفي Deno (Supabase Edge Functions)
export function env(name: string): string | undefined {
  const deno = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno;
  if (deno) return deno.env.get(name);
  return typeof process !== 'undefined' ? process.env[name] : undefined;
}
