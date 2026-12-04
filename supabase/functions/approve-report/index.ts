// الاعتماد النهائي للتقرير من المديرة: يتم في الخادم فقط (دالة approve_report_final متاحة لـ service_role وحده)
import { z } from 'npm:zod@4.6.7';
import { handler, json, readJson, HttpError, zodMessage } from '../_shared/http.ts';
import { adminClient, getCaller, requirePerm, rateLimit } from '../_shared/supabase.ts';

const Body = z.object({ report_id: z.uuid(), notes: z.string().trim().max(2000).optional() });

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const caller = await getCaller(req);
  requirePerm(caller, 'reports.approve_final');
  await rateLimit('approve:' + caller.id, 60, 600);
  const parsed = Body.safeParse(await readJson(req, 8192));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');

  const db = adminClient();
  const { data: sig } = await db.from('signatures').select('id').eq('profile_id', caller.id).eq('kind', 'signature').eq('is_active', true).maybeSingle();
  if (!sig) throw new HttpError(400, 'ارفعي توقيعك أولًا من صفحة «التوقيع والختم» قبل الاعتماد', 'no_signature');

  const { data, error } = await db.rpc('approve_report_final', {
    p_report: parsed.data.report_id, p_actor: caller.id, p_notes: parsed.data.notes ?? null,
  });
  if (error) {
    if (error.code === '22023' || error.code === '42501') throw new HttpError(400, error.message, 'workflow');
    throw error;
  }
  return json(req, { ok: true, verification_token: data });
}));
