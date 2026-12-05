// وظيفة «backup-export» — ملف مولد تلقائيًا من server/api/backup-export.ts عبر: npm run functions
// للنشر: Supabase ← Edge Functions ← Deploy a new function ← Via Editor ← الاسم: backup-export ← الصقي هذا الملف كاملًا ← Deploy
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
function requireEnv(name) {
	const v = env(name);
	if (!v) throw new Error(`متغير البيئة ${name} غير مضبوط`);
	return v;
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
// server/api/backup-export.ts
const TABLES = [
	"school_settings",
	"academic_terms",
	"roles",
	"permissions",
	"role_permissions",
	"profiles",
	"activity_fields",
	"activity_plans",
	"programs",
	"program_assignments",
	"program_collaborators",
	"teacher_tasks",
	"execution_reports",
	"report_versions",
	"report_reviews",
	"approvals",
	"attachments",
	"signatures",
	"impact_measurements",
	"impact_questions",
	"impact_responses",
	"evaluation_indicators",
	"indicator_programs",
	"indicator_evidence",
	"folders",
	"documents",
	"notifications"
];
var backup_export_default = handler(async (req) => {
	if (req.method !== "POST") throw new HttpError(405, "طريقة غير مدعومة");
	const caller = await getCaller(req);
	requirePerm(caller, "backup.export");
	await rateLimit("backup:" + caller.id, 5, 3600);
	const db = adminClient();
	const out = {};
	for (const t of TABLES) {
		const rows = [];
		for (let from = 0;; from += 1e3) {
			const { data, error } = await db.from(t).select("*").range(from, from + 999);
			if (error) throw error;
			rows.push(...data ?? []);
			if (!data || data.length < 1e3) break;
		}
		out[t] = rows;
	}
	const { data: codes } = await db.from("access_codes").select("id, profile_id, code_hint, expires_at, status, created_at");
	out["access_codes_meta"] = codes ?? [];
	await audit(caller.id, "backup_export", null, null, { tables: TABLES.length });
	return json(req, {
		exported_at: (/* @__PURE__ */ new Date()).toISOString(),
		format: "school-activity-platform/v1",
		tables: out
	});
});
// node_modules/.tmp/functions/backup-export.ts
Deno.serve(backup_export_default);
