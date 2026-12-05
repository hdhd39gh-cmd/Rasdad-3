// وظيفة «password-login» — ملف مولد تلقائيًا من server/api/password-login.ts عبر: npm run functions
// للنشر: Supabase ← Edge Functions ← Deploy a new function ← Via Editor ← الاسم: password-login ← الصقي هذا الملف كاملًا ← Deploy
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
async function findByNationalId(db, nationalId) {
	const { data: ident } = await db.from("user_identities").select("profile_id, profiles!inner(id, is_active, full_name, role)").eq("national_id", nationalId).maybeSingle();
	if (!ident) return null;
	const p = ident.profiles;
	const { data: u } = await db.auth.admin.getUserById(ident.profile_id);
	if (!u?.user?.email) return null;
	return {
		profile_id: ident.profile_id,
		is_active: p.is_active,
		full_name: p.full_name,
		role: p.role,
		email: u.user.email
	};
}
// server/api/password-login.ts
const Body = z.object({
	national_id: z.string().max(20),
	password: z.string().min(1).max(128)
});
const GENERIC = "رقم الهوية أو كلمة المرور غير صحيحة";
var password_login_default = handler(async (req) => {
	if (req.method !== "POST") throw new HttpError(405, "طريقة غير مدعومة");
	const ip = await ipHash(req);
	await rateLimit("pwd-ip:" + ip, 30, 900);
	const parsed = Body.safeParse(await readJson(req, 4096));
	const nid = parsed.success ? normalizeNationalId(parsed.data.national_id) : "";
	if (!parsed.success || !isValidNationalId(nid)) throw new HttpError(400, "أدخلي رقم هوية صحيحًا (10 أرقام)", "invalid_credentials");
	const ident = await hashSecret("nid:" + nid, pepper());
	const db = adminClient();
	const { data: lock } = await db.rpc("login_lock_status", { p_identifier_hash: ident });
	if (lock?.locked) throw new HttpError(423, `تم قفل الدخول مؤقتًا بسبب محاولات فاشلة متكررة. حاولي بعد ${new Date(lock.until).toLocaleTimeString("ar-SA")}`, "locked");
	const account = await findByNationalId(db, nid);
	let session = null;
	if (account?.is_active) {
		const { data, error } = await anonClient().auth.signInWithPassword({
			email: account.email,
			password: parsed.data.password
		});
		if (!error && data.session) session = {
			access_token: data.session.access_token,
			refresh_token: data.session.refresh_token
		};
	}
	await db.from("login_attempts").insert({
		identifier_hash: ident,
		kind: "password",
		success: !!session,
		ip_hash: ip,
		profile_id: account?.profile_id ?? null
	});
	if (!session) {
		const remaining = Math.max(0, (lock?.remaining ?? 1) - 1);
		throw new HttpError(401, remaining > 0 ? `${GENERIC} (المتبقي ${remaining} محاولات)` : GENERIC, "invalid_credentials");
	}
	await audit(account.profile_id, "login", "profiles", account.profile_id, { method: "national_id" });
	return json(req, { session });
});
// node_modules/.tmp/functions/password-login.ts
Deno.serve(password_login_default);
