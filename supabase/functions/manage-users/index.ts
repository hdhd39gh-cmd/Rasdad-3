// وظيفة «manage-users» — ملف مولد تلقائيًا من server/api/manage-users.ts عبر: npm run functions
// للنشر: Supabase ← Edge Functions ← Deploy a new function ← Via Editor ← الاسم: manage-users ← الصقي هذا الملف كاملًا ← Deploy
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
/** أبجدية بلا محارف ملتبسة (0/O، 1/I/L) لسهولة الإملاء من الجوال */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** توليد رمز تفعيل عشوائي آمن تشفيريًا بصيغة XXXX-XXXX (≈ 40 بت، مع قفل بعد المحاولات الفاشلة) */
function generateAccessCode(length = 8) {
	const out = [];
	const max = 248;
	while (out.length < length) {
		const buf = new Uint8Array(length * 2);
		crypto.getRandomValues(buf);
		for (const b of buf) if (b < max && out.length < length) out.push(CODE_ALPHABET[b % 31]);
	}
	return out.join("").replace(/(.{4})(?=.)/g, "$1-");
}
/** توحيد صيغة الرمز المدخل: إزالة الفواصل والمسافات وتحويله لأحرف كبيرة */
function normalizeCode(input) {
	return input.toUpperCase().replace(/[\s\-_]/g, "");
}
/** SHA-256 مع ملح سري (pepper) من متغيرات البيئة — لا يُخزن الرمز الأصلي إطلاقًا */
async function hashSecret(value, pepper) {
	if (!pepper || pepper.length < 16) throw new Error("ACCESS_CODE_PEPPER غير مضبوط أو قصير");
	const data = new TextEncoder().encode(`${pepper}:${value}`);
	const digest = await crypto.subtle.digest("SHA-256", data);
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** آخر محرفين فقط للتعرف على الرمز في القوائم */
function codeHint(code) {
	return "…" + normalizeCode(code).slice(-2);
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
/** التحقق من JWT ثم جلب الدور والصلاحيات من قاعدة البيانات (لا نثق بأي دور مرسل من المتصفح) */
async function getCaller(req) {
	const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
	if (!token) throw new HttpError(401, "يلزم تسجيل الدخول", "unauthenticated");
	const db = adminClient();
	const { data, error } = await db.auth.getUser(token);
	if (error || !data.user) throw new HttpError(401, "انتهت الجلسة، سجلي الدخول مجددًا", "unauthenticated");
	const { data: profile } = await db.from("profiles").select("id, role, full_name, is_active").eq("id", data.user.id).maybeSingle();
	if (!profile || !profile.is_active) throw new HttpError(403, "الحساب غير مفعل", "inactive");
	const { data: perms } = await db.from("role_permissions").select("permission_key").eq("role_key", profile.role);
	return {
		id: profile.id,
		role: profile.role,
		full_name: profile.full_name,
		permissions: new Set((perms ?? []).map((p) => p.permission_key))
	};
}
function requirePerm(caller, perm) {
	if (!caller.permissions.has(perm)) throw new HttpError(403, "لا تملكين صلاحية تنفيذ هذه العملية", "forbidden");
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
async function audit(actor, action, table, record, details = {}) {
	await adminClient().from("audit_logs").insert({
		actor_id: actor,
		action,
		table_name: table,
		record_id: record,
		details
	});
}
async function settings() {
	const { data } = await adminClient().from("school_settings").select("*").eq("id", 1).single();
	return data;
}
// server/lib/accounts.ts
/** Supabase Auth يتطلب بريدًا؛ نستخدم بريدًا داخليًا لا يُرسل إليه شيء، والدخول الفعلي برقم الهوية */
function internalEmail() {
	const domain = env("STAFF_EMAIL_DOMAIN") || "staff.example.org";
	return `u-${crypto.randomUUID()}@${domain}`;
}
/** إصدار رمز تفعيل جديد (يلغي أي رمز نشط سابق). يُعاد الرمز مرة واحدة ويُخزن كتجزئة فقط */
async function issueActivationCode(db, profileId, actor, validDays) {
	const now = (/* @__PURE__ */ new Date()).toISOString();
	await db.from("access_codes").update({
		status: "revoked",
		revoked_at: now
	}).eq("profile_id", profileId).eq("status", "active");
	const days = validDays ?? (await settings()).access_code_valid_days ?? 30;
	const code = generateAccessCode();
	const expires = new Date(Date.now() + days * 864e5).toISOString();
	const { data, error } = await db.from("access_codes").insert({
		profile_id: profileId,
		code_hash: await hashSecret(code.replace(/-/g, ""), pepper()),
		code_hint: codeHint(code),
		expires_at: expires,
		created_by: actor
	}).select("id").single();
	if (error) throw error;
	return {
		id: data.id,
		code,
		expires_at: expires
	};
}
// server/api/manage-users.ts
const Role = z.enum([
	"owner",
	"coordinator",
	"teacher",
	"supervisor"
]);
const opt = (max) => z.string().trim().max(max).optional().or(z.literal("").transform(() => void 0));
const phone = z.string().trim().regex(/^[0-9+ ]{7,20}$/, "رقم جوال غير صحيح").optional().or(z.literal("").transform(() => void 0));
const UserFields = z.object({
	full_name: z.string().trim().min(3, "الاسم قصير").max(120),
	national_id: z.string().max(20).transform(normalizeNationalId).refine(isValidNationalId, "رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2"),
	role: Role.default("teacher"),
	phone,
	job_title: opt(120),
	specialty: opt(120),
	employee_no: opt(30)
});
const Body = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("create"),
		user: UserFields
	}),
	z.object({
		action: z.literal("import"),
		users: z.array(UserFields).min(1).max(300)
	}),
	z.object({
		action: z.literal("update"),
		id: z.uuid(),
		patch: z.object({
			role: Role.optional(),
			is_active: z.boolean().optional(),
			full_name: z.string().trim().min(3).max(120).optional(),
			job_title: opt(120),
			specialty: opt(120),
			phone
		})
	})
]);
async function createOne(db, u, actor) {
	const { data: exists } = await db.from("user_identities").select("profile_id").eq("national_id", u.national_id).maybeSingle();
	if (exists) throw new HttpError(400, `«${u.full_name}»: رقم الهوية مسجل مسبقًا`, "duplicate");
	const { data, error } = await db.auth.admin.createUser({
		email: internalEmail(),
		password: crypto.randomUUID() + crypto.randomUUID(),
		email_confirm: true,
		user_metadata: { full_name: u.full_name }
	});
	if (error || !data.user) throw new HttpError(400, `«${u.full_name}»: تعذر إنشاء الحساب`, "create_failed");
	const uid = data.user.id;
	const { error: pErr } = await db.from("profiles").insert({
		id: uid,
		full_name: u.full_name,
		role: u.role,
		phone: u.phone ?? null,
		job_title: u.job_title ?? null,
		specialty: u.specialty ?? null,
		employee_no: u.employee_no ?? null,
		created_by: actor
	});
	const { error: iErr } = pErr ? { error: pErr } : await db.from("user_identities").insert({
		profile_id: uid,
		national_id: u.national_id,
		created_by: actor
	});
	if (pErr || iErr) {
		await db.auth.admin.deleteUser(uid);
		throw new HttpError(400, `«${u.full_name}»: ${(pErr ?? iErr).code === "23505" ? "بيانات مكررة (رقم الهوية أو الرقم الوظيفي)" : "بيانات غير صالحة"}`, "create_failed");
	}
	const code = await issueActivationCode(db, uid, actor);
	return {
		id: uid,
		code: code.code,
		expires_at: code.expires_at
	};
}
var manage_users_default = handler(async (req) => {
	if (req.method !== "POST") throw new HttpError(405, "طريقة غير مدعومة");
	const caller = await getCaller(req);
	requirePerm(caller, "users.manage");
	await rateLimit("users:" + caller.id, 60, 600);
	const parsed = Body.safeParse(await readJson(req, 1e6));
	if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), "validation");
	const body = parsed.data;
	const db = adminClient();
	switch (body.action) {
		case "create": {
			if (body.user.role === "owner" && caller.role !== "owner") throw new HttpError(403, "لا يمكن إنشاء مسؤولة منصة إلا من مسؤولة المنصة");
			const r = await createOne(db, body.user, caller.id);
			await audit(caller.id, "create_user", "profiles", r.id, { role: body.user.role });
			return json(req, {
				...r,
				full_name: body.user.full_name,
				national_id: body.user.national_id
			}, 201);
		}
		case "import": {
			const results = [];
			for (const u of body.users) {
				if (u.role === "owner") {
					results.push({
						name: u.full_name,
						national_id: u.national_id,
						ok: false,
						error: "لا يمكن استيراد مسؤولة منصة"
					});
					continue;
				}
				try {
					const r = await createOne(db, u, caller.id);
					results.push({
						name: u.full_name,
						national_id: u.national_id,
						ok: true,
						code: r.code,
						expires_at: r.expires_at
					});
				} catch (e) {
					results.push({
						name: u.full_name,
						national_id: u.national_id,
						ok: false,
						error: e.message
					});
				}
			}
			await audit(caller.id, "import_users", "profiles", null, {
				total: body.users.length,
				created: results.filter((r) => r.ok).length
			});
			return json(req, { results });
		}
		case "update": {
			if (body.id === caller.id && (body.patch.role && body.patch.role !== caller.role || body.patch.is_active === false)) throw new HttpError(400, "لا يمكنك تغيير صلاحيتك أو تعطيل حسابك", "self_lock");
			const { data: target } = await db.from("profiles").select("role").eq("id", body.id).single();
			if ((body.patch.role === "owner" || target?.role === "owner") && caller.role !== "owner") throw new HttpError(403, "لا يمكن تعديل صلاحية مسؤولة المنصة");
			const patch = Object.fromEntries(Object.entries(body.patch).filter(([, v]) => v !== void 0));
			if ("is_active" in patch) patch.status = patch.is_active ? "active" : "disabled";
			const { error } = await db.from("profiles").update({
				...patch,
				updated_by: caller.id
			}).eq("id", body.id);
			if (error) throw error;
			if (body.patch.is_active === false) {
				await db.from("access_codes").update({
					status: "revoked",
					revoked_at: (/* @__PURE__ */ new Date()).toISOString()
				}).eq("profile_id", body.id).eq("status", "active");
				await db.auth.admin.updateUserById(body.id, { ban_duration: "876000h" });
			} else if (body.patch.is_active === true) await db.auth.admin.updateUserById(body.id, { ban_duration: "none" });
			await audit(caller.id, "update_user", "profiles", body.id, { fields: Object.keys(patch) });
			return json(req, { ok: true });
		}
	}
});
// node_modules/.tmp/functions/manage-users.ts
Deno.serve(manage_users_default);
