// خادم واحد على Render: يقدّم واجهة الموقع (dist) ويستقبل العمليات الحساسة على /api/*
// العمليات الحساسة تستخدم مفتاح service_role من متغيرات Render فقط، ولا يصل للمتصفح أبدًا.
// التشغيل: npm start  (Node 22.18+ يشغّل TypeScript مباشرة)
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import accessCodes from './api/access-codes.ts';
import approveReport from './api/approve-report.ts';
import backupExport from './api/backup-export.ts';
import bootstrapAdmin from './api/bootstrap-admin.ts';
import activate from './api/activate.ts';
import impactSurvey from './api/impact-survey.ts';
import manageUsers from './api/manage-users.ts';
import passwordLogin from './api/password-login.ts';

type Handler = (req: Request) => Promise<Response>;
const API: Record<string, Handler> = {
  'access-codes': accessCodes, 'approve-report': approveReport, 'backup-export': backupExport, 'bootstrap-admin': bootstrapAdmin,
  'activate': activate, 'impact-survey': impactSurvey, 'manage-users': manageUsers, 'password-login': passwordLogin,
};

const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const PORT = Number(process.env.PORT ?? 3000);
const MAX_BODY = 2_000_000;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
};

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}

async function handleApi(name: string, req: IncomingMessage, res: ServerResponse) {
  const fn = API[name];
  if (!fn) { res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"غير موجود"}'); return; }
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v); else if (Array.isArray(v)) headers.set(k, v.join(', '));
  const method = req.method ?? 'GET';
  const body = method === 'GET' || method === 'HEAD' || method === 'OPTIONS' ? undefined : new Uint8Array(await readBody(req));
  const response = await fn(new Request(url, { method, headers, body }));
  const out: Record<string, string> = { ...SECURITY_HEADERS };
  response.headers.forEach((v, k) => { out[k] = v; });
  res.writeHead(response.status, out).end(Buffer.from(await response.arrayBuffer()));
}

async function serveStatic(pathname: string, res: ServerResponse) {
  const safe = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(DIST, safe);
  if (!file.startsWith(DIST)) file = join(DIST, 'index.html');
  let isAsset = true;
  try {
    const st = await stat(file);
    if (st.isDirectory()) throw new Error('dir');
  } catch {
    file = join(DIST, 'index.html'); // توجيه كل المسارات لتطبيق الصفحة الواحدة
    isAsset = false;
  }
  const data = await readFile(file);
  const cache = isAsset && safe.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream', 'Cache-Control': cache }).end(data);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/healthz') { res.writeHead(200).end('ok'); return; }
    const m = /^\/api\/([a-z-]+)\/?$/.exec(url.pathname);
    if (m) { await handleApi(m[1], req, res); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    await serveStatic(url.pathname, res);
  } catch (e) {
    const status = (e as { status?: number }).status ?? 500;
    console.error('[server]', status, (e as Error).message?.slice(0, 160));
    if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: status === 413 ? 'حجم الطلب كبير جدًا' : 'حدث خطأ في الخادم، حاولي مرة أخرى' }));
  }
});

const missing = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'ACCESS_CODE_PEPPER'].filter((k) => !process.env[k]);
if (missing.length) console.warn('[server] متغيرات ناقصة:', missing.join(', '));
server.listen(PORT, () => console.log(`[server] يعمل على المنفذ ${PORT}`));
