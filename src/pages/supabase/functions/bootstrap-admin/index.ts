// وظيفة «bootstrap-admin» — ملف مولد تلقائيًا من server/api/bootstrap-admin.ts عبر: npm run functions
// للنشر: Supabase ← Edge Functions ← Deploy a new function ← Via Editor ← الاسم: bootstrap-admin ← الصقي هذا الملف كاملًا ← Deploy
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
/** رقم الهوية الوطنية/الإقامة: 10 أرقام يبدأ بـ 1 أو 2 */
function normalizeNationalId(input) {
	return String(input ?? "").replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/\D/g, "");
}
function isValidNationalId(input) {
	return /^[12][0-9]{9}$/.test(normalizeNationalId(input));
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
/** عميل عام لعمليات الدخول (signInWithPassword / verifyOtp) دون حفظ جلسة */
function anonClient() {
	return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), { auth: {
		persistSession: false,
		autoRefreshToken: false
	} });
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
async function audit(actor, action, table, record, details = {}) {
	await adminClient().from("audit_logs").insert({
		actor_id: actor,
		action,
		table_name: table,
		record_id: record,
		details
	});
}
// server/lib/accounts.ts
/** Supabase Auth يتطلب بريدًا؛ نستخدم بريدًا داخليًا لا يُرسل إليه شيء، والدخول الفعلي برقم الهوية */
function internalEmail() {
	const domain = env("STAFF_EMAIL_DOMAIN") || "staff.example.org";
	return `u-${crypto.randomUUID()}@${domain}`;
}
// server/api/bootstrap-admin.ts
const Body = z.object({
	full_name: z.string().trim().min(3, "الاسم قصير").max(120),
	national_id: z.string().max(20).transform(normalizeNationalId).refine(isValidNationalId, "رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2"),
	job_title: z.enum(["مديرة المدرسة", "رائدة النشاط"]),
	school_name: z.string().trim().min(3, "اسم المدرسة مطلوب").max(200),
	password: z.string().min(8, "كلمة المرور 8 أحرف على الأقل").max(128).regex(/[A-Za-z؀-ۿ]/, "يجب أن تحتوي حرفًا").regex(/[0-9]/, "يجب أن تحتوي رقمًا")
});
var bootstrap_admin_default = handler(async (req) => {
	const db = adminClient();
	const { data: state } = await db.from("setup_state").select("completed_at").eq("id", 1).single();
	if (req.method === "GET") return json(req, { completed: Boolean(state?.completed_at) });
	if (req.method !== "POST") throw new HttpError(405, "طريقة غير مدعومة");
	if (state?.completed_at) throw new HttpError(410, "تم تسجيل مسؤولة المنصة مسبقًا. استخدمي تسجيل الدخول", "setup_closed");
	await rateLimit("setup:" + await ipHash(req), 10, 3600);
	const parsed = Body.safeParse(await readJson(req));
	if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), "validation");
	const b = parsed.data;
	const { data: locked } = await db.from("setup_state").update({ completed_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", 1).is("completed_at", null).select("id");
	if (!locked?.length) throw new HttpError(410, "تم تسجيل مسؤولة المنصة مسبقًا", "setup_closed");
	const rollback = async (uid) => {
		if (uid) await db.auth.admin.deleteUser(uid);
		await db.from("setup_state").update({ completed_at: null }).eq("id", 1);
	};
	const email = internalEmail();
	const { data: created, error } = await db.auth.admin.createUser({
		email,
		password: b.password,
		email_confirm: true,
		user_metadata: { full_name: b.full_name }
	});
	if (error || !created.user) {
		await rollback();
		throw new HttpError(400, "تعذر إنشاء الحساب: " + (error?.message ?? ""), "create_failed");
	}
	const uid = created.user.id;
	const now = (/* @__PURE__ */ new Date()).toISOString();
	const { error: pErr } = await db.from("profiles").insert({
		id: uid,
		full_name: b.full_name,
		role: "owner",
		job_title: b.job_title,
		activated_at: now,
		created_by: uid
	});
	const { error: iErr } = pErr ? { error: pErr } : await db.from("user_identities").insert({
		profile_id: uid,
		national_id: b.national_id,
		created_by: uid
	});
	if (pErr || iErr) {
		await rollback(uid);
		throw pErr ?? iErr;
	}
	await db.from("setup_state").update({ owner_id: uid }).eq("id", 1);
	await db.from("school_settings").update({
		school_name: b.school_name,
		...b.job_title === "مديرة المدرسة" ? { principal_name: b.full_name } : { coordinator_name: b.full_name }
	}).eq("id", 1);
	await audit(uid, "bootstrap_owner", "profiles", uid, {});
	const { data: s } = await anonClient().auth.signInWithPassword({
		email,
		password: b.password
	});
	return json(req, {
		ok: true,
		session: s?.session ? {
			access_token: s.session.access_token,
			refresh_token: s.session.refresh_token
		} : null
	}, 201);
});
// node_modules/.tmp/functions/bootstrap-admin.ts
Deno.serve(bootstrap_admin_default);
