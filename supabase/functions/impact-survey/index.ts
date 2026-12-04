// استبانة قياس الأثر العامة (رابط أو QR): عرض الأسئلة واستقبال الإجابات دون تسجيل دخول،
// مع حدود معدل وتحقق صارم. لا تُعرض أي بيانات أخرى من المنصة.
import { z } from 'npm:zod@4.6.7';
import { handler, json, readJson, HttpError, zodMessage } from '../_shared/http.ts';
import { adminClient, rateLimit, ipHash } from '../_shared/supabase.ts';

const Submit = z.object({
  token: z.uuid(),
  respondent_type: z.enum(['student', 'parent', 'teacher', 'other']).default('student'),
  phase: z.enum(['pre', 'post']).default('post'),
  satisfaction: z.number().int().min(1).max(5).optional(),
  answers: z.record(z.uuid(), z.union([z.number().int().min(1).max(5), z.boolean(), z.string().trim().max(500)])),
});

async function loadSurvey(token: string) {
  const db = adminClient();
  const { data: m } = await db.from('impact_measurements')
    .select('id, title, survey_open, status, programs(title, code)')
    .eq('survey_token', token).maybeSingle();
  if (!m || !m.survey_open || m.status !== 'active') throw new HttpError(404, 'الاستبانة غير متاحة أو مغلقة', 'closed');
  const { data: qs } = await db.from('impact_questions').select('id, question, qtype, sort_order')
    .eq('measurement_id', m.id).eq('status', 'active').order('sort_order');
  return { m, qs: qs ?? [] };
}

Deno.serve(handler(async (req) => {
  const ip = await ipHash(req);
  if (req.method === 'GET') {
    await rateLimit('survey-get:' + ip, 120, 600);
    const token = new URL(req.url).searchParams.get('token') ?? '';
    if (!z.uuid().safeParse(token).success) throw new HttpError(400, 'رابط غير صحيح');
    const { m, qs } = await loadSurvey(token);
    const program = (m as any).programs;
    return json(req, { title: m.title, program_title: program?.title ?? '', questions: qs });
  }
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const parsed = Submit.safeParse(await readJson(req, 16_000));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');
  const body = parsed.data;
  await rateLimit(`survey-post:${ip}:${body.token}`, 10, 3600);
  const { m, qs } = await loadSurvey(body.token);

  const allowed = new Map(qs.map((q: any) => [q.id, q.qtype]));
  const answers: Record<string, unknown> = {};
  const ratings: number[] = [];
  for (const [qid, val] of Object.entries(body.answers)) {
    const type = allowed.get(qid);
    if (!type) continue; // تجاهل أسئلة غير معروفة
    if (type === 'rating' && typeof val === 'number') { answers[qid] = val; ratings.push(val); }
    else if (type === 'yesno' && typeof val === 'boolean') { answers[qid] = val; ratings.push(val ? 5 : 1); }
    else if (type === 'text' && typeof val === 'string') answers[qid] = val;
  }
  // درجة من 100 محسوبة من أسئلة التقييم
  const score = ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length / 5) * 10000) / 100 : null;
  const { error } = await adminClient().from('impact_responses').insert({
    measurement_id: m.id, respondent_type: body.respondent_type, phase: body.phase,
    answers, satisfaction: body.satisfaction ?? null, score,
  });
  if (error) throw error;
  return json(req, { ok: true, message: 'شكرًا لك، تم استلام إجابتك' }, 201);
}));
