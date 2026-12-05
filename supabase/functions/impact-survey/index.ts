// وظيفة «impact-survey» — ملف مولد تلقائيًا من server/api/impact-survey.ts عبر: npm run functions
// للنشر: Supabase ← Edge Functions ← Deploy a new function ← Via Editor ← الاسم: impact-survey ← الصقي هذا الملف كاملًا ← Deploy
import { z } from "npm:zod@4.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
// server/lib/env.ts
function env(name) {
	const deno = globalThis.Deno;
	if (deno) return deno.env.get(name);
	return typeof process !== "undefined" ? process.env[name] : void 0;
}
// server/lib/http.ts
var HttpError = class extends Error {
	status;
	code;
	constructor(status, message, code = "error") {
		super(message);
		this.status = status;
		this.code = code;
	}
};
function allowedOrigins() {
	return (env("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}
function corsHeaders(req) {
	const origin = req.headers.get("origin") ?? "";
	const list = allowedOrigins();
	return {
		"Access-Control-Allow-Origin": list.length === 0 ? origin || "*" : list.includes(origin) ? origin : list[0],
		"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
		"Access-Control-Allow-Methods": "POST, GET, OPTIONS",
		"Access-Control-Max-Age": "86400",
		Vary: "Origin"
	};
}
const securityHeaders = {
	"Content-Type": "application/json; charset=utf-8",
	"Cache-Control": "no-store",
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "no-referrer"
};
function json(req, body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			...corsHeaders(req),
			...securityHeaders
		}
	});
}
/** غلاف موحد: OPTIONS، فحص الأصل، تحويل الأخطاء لرسائل آمنة دون تسريب تفاصيل داخلية */
function handler(fn) {
	return async (req) => {
		if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
		const origin = req.headers.get("origin");
		const list = allowedOrigins();
		if (origin && list.length > 0 && !list.includes(origin)) return json(req, {
			error: "مصدر الطلب غير مسموح",
			code: "origin_denied"
		}, 403);
		try {
			return await fn(req);
		} catch (e) {
			if (e instanceof HttpError) return json(req, {
				error: e.message,
				code: e.code
			}, e.status);
			console.error("[api-error]", e?.name, e?.message?.slice(0, 200));
			return json(req, {
				error: "حدث خطأ غير متوقع في الخادم، حاولي مرة أخرى",
				code: "internal"
			}, 500);
		}
	};
}
async function readJson(req, maxBytes = 512e3) {
	if (Number(req.headers.get("content-length") ?? "0") > maxBytes) throw new HttpError(413, "حجم الطلب كبير جدًا", "too_large");
	const text = await req.text();
	if (text.length > maxBytes) throw new HttpError(413, "حجم الطلب كبير جدًا", "too_large");
	try {
		return JSON.parse(text);
	} catch {
		throw new HttpError(400, "صيغة الطلب غير صحيحة", "bad_json");
	}
}
function clientIp(req) {
	return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";
}
function requireEnv(name) {
	const v = env(name);
	if (!v) throw new Error(`متغير البيئة ${name} غير مضبوط`);
	return v;
}
/** تحويل أخطاء Zod لرسالة عربية مختصرة */
function zodMessage(issues) {
	return issues.slice(0, 3).map((i) => (i.path.length ? `${i.path.join(".")}: ` : "") + i.message).join("، ");
}
// server/lib/codes.ts
/** SHA-256 مع ملح سري (pepper) من متغيرات البيئة — لا يُخزن الرمز الأصلي إطلاقًا */
async function hashSecret(value, pepper) {
	if (!pepper || pepper.length < 16) throw new Error("ACCESS_CODE_PEPPER غير مضبوط أو قصير");
	const data = new TextEncoder().encode(`${pepper}:${value}`);
	const digest = await crypto.subtle.digest("SHA-256", data);
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// server/lib/supabase.ts
let admin = null;
/** عميل بصلاحية service_role — داخل الوظائف الخادمية فقط، لا يصل للمتصفح أبدًا */
function adminClient() {
	if (!admin) admin = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), { auth: {
		persistSession: false,
		autoRefreshToken: false
	} });
	return admin;
}
/** الملح السري لتجزئة الرموز: ACCESS_CODE_PEPPER إن وُجد، وإلا يُشتق من مفتاح الخدمة
*  (المتوفر تلقائيًا في Supabase Edge Functions) — فلا يلزم ضبط أي سر يدويًا. */
function pepper() {
	return env("ACCESS_CODE_PEPPER") || "derived-from-service-key:" + requireEnv("SUPABASE_SERVICE_ROLE_KEY");
}
/** حد معدل عام: يرمي 429 عند التجاوز */
async function rateLimit(key, limit, windowSeconds) {
	const { data, error } = await adminClient().rpc("rate_limit_hit", {
		p_key: key,
		p_limit: limit,
		p_window_seconds: windowSeconds
	});
	if (error) throw error;
	if (data === false) throw new HttpError(429, "محاولات كثيرة، انتظري قليلًا ثم أعيدي المحاولة", "rate_limited");
}
async function ipHash(req) {
	return (await hashSecret("ip:" + clientIp(req), pepper())).slice(0, 32);
}
// server/api/impact-survey.ts
const Submit = z.object({
	token: z.uuid(),
	respondent_type: z.enum([
		"student",
		"parent",
		"teacher",
		"other"
	]).default("student"),
	phase: z.enum(["pre", "post"]).default("post"),
	satisfaction: z.number().int().min(1).max(5).optional(),
	answers: z.record(z.uuid(), z.union([
		z.number().int().min(1).max(5),
		z.boolean(),
		z.string().trim().max(500)
	]))
});
async function loadSurvey(token) {
	const db = adminClient();
	const { data: m } = await db.from("impact_measurements").select("id, title, survey_open, status, programs(title, code)").eq("survey_token", token).maybeSingle();
	if (!m || !m.survey_open || m.status !== "active") throw new HttpError(404, "الاستبانة غير متاحة أو مغلقة", "closed");
	const { data: qs } = await db.from("impact_questions").select("id, question, qtype, sort_order").eq("measurement_id", m.id).eq("status", "active").order("sort_order");
	return {
		m,
		qs: qs ?? []
	};
}
var impact_survey_default = handler(async (req) => {
	const ip = await ipHash(req);
	if (req.method === "GET") {
		await rateLimit("survey-get:" + ip, 120, 600);
		const token = new URL(req.url).searchParams.get("token") ?? "";
		if (!z.uuid().safeParse(token).success) throw new HttpError(400, "رابط غير صحيح");
		const { m, qs } = await loadSurvey(token);
		const program = m.programs;
		return json(req, {
			title: m.title,
			program_title: program?.title ?? "",
			questions: qs
		});
	}
	if (req.method !== "POST") throw new HttpError(405, "طريقة غير مدعومة");
	const parsed = Submit.safeParse(await readJson(req, 16e3));
	if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), "validation");
	const body = parsed.data;
	await rateLimit(`survey-post:${ip}:${body.token}`, 10, 3600);
	const { m, qs } = await loadSurvey(body.token);
	const allowed = new Map(qs.map((q) => [q.id, q.qtype]));
	const answers = {};
	const ratings = [];
	for (const [qid, val] of Object.entries(body.answers)) {
		const type = allowed.get(qid);
		if (!type) continue;
		if (type === "rating" && typeof val === "number") {
			answers[qid] = val;
			ratings.push(val);
		} else if (type === "yesno" && typeof val === "boolean") {
			answers[qid] = val;
			ratings.push(val ? 5 : 1);
		} else if (type === "text" && typeof val === "string") answers[qid] = val;
	}
	const score = ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length / 5 * 1e4) / 100 : null;
	const { error } = await adminClient().from("impact_responses").insert({
		measurement_id: m.id,
		respondent_type: body.respondent_type,
		phase: body.phase,
		answers,
		satisfaction: body.satisfaction ?? null,
		score
	});
	if (error) throw error;
	return json(req, {
		ok: true,
		message: "شكرًا لك، تم استلام إجابتك"
	}, 201);
});
// node_modules/.tmp/functions/impact-survey.ts
Deno.serve(impact_survey_default);
