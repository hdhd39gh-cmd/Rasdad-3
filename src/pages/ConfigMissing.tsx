export function ConfigMissing() {
  return (
    <div dir="rtl" className="grid min-h-dvh place-items-center bg-sand-50 p-6">
      <div className="max-w-lg rounded-2xl bg-white p-8 shadow ring-1 ring-stone-200">
        <h1 className="text-xl font-bold text-brand-900">إعداد المنصة غير مكتمل</h1>
        <p className="mt-3 text-sm leading-7 text-stone-700">
          لم يتم ضبط متغيرات Supabase. أنشئي ملف <code className="rounded bg-stone-100 px-1">.env</code> من <code className="rounded bg-stone-100 px-1">.env.example</code>
          أو أضيفي في Render المتغيرين <code>SUPABASE_URL</code> و<code>SUPABASE_ANON_KEY</code> ثم أعيدي النشر. راجعي README.
        </p>
      </div>
    </div>
  );
}
