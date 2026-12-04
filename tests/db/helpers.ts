// أدوات اختبار RLS: تشغيل الاستعلامات بدور authenticated وهوية مستخدمة محددة
// كما يفعل PostgREST في Supabase (request.jwt.claims + set role).
import pg from 'pg';
import { randomUUID } from 'node:crypto';

export const DB_URL = process.env.TEST_DATABASE_URL;

export async function connect() {
  const client = new pg.Client({ connectionString: DB_URL });
  await client.connect();
  await client.query("set client_min_messages = warning");
  return client;
}

export type Role = 'owner' | 'coordinator' | 'teacher' | 'supervisor';

/** إنشاء مستخدمة في auth.users و profiles (بصلاحية المشرف العام كما تفعل Edge Function) */
export async function createUser(client: pg.Client, role: Role, name = `${role}-${Math.random().toString(36).slice(2, 7)}`) {
  const id = randomUUID();
  await client.query('insert into auth.users(id, email) values ($1, $2)', [id, `${id}@test.local`]);
  await client.query('insert into public.profiles(id, full_name, role) values ($1, $2, $3)', [id, name, role]);
  return id;
}

async function withRole<T>(client: pg.Client, role: 'authenticated' | 'anon' | 'service_role', uid: string | null, fn: () => Promise<T>): Promise<T> {
  await client.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(uid ? { sub: uid, role } : { role })]);
  await client.query(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await client.query('reset role');
    await client.query("select set_config('request.jwt.claims', '', false)");
  }
}

/** تشغيل استعلام كمستخدمة مسجلة */
export function as<T extends pg.QueryResultRow = any>(client: pg.Client, uid: string, sql: string, params: unknown[] = []) {
  return withRole(client, 'authenticated', uid, () => client.query<T>(sql, params));
}

/** تشغيل استعلام كزائر غير مسجل */
export function asAnon<T extends pg.QueryResultRow = any>(client: pg.Client, sql: string, params: unknown[] = []) {
  return withRole(client, 'anon', null, () => client.query<T>(sql, params));
}

/** تشغيل استعلام كخادم (Edge Function بمفتاح service_role) */
export function asService<T extends pg.QueryResultRow = any>(client: pg.Client, sql: string, params: unknown[] = []) {
  return withRole(client, 'service_role', null, () => client.query<T>(sql, params));
}

/** التحقق من أن الاستعلام يُرفض */
export async function expectDenied(p: Promise<unknown>, pattern?: RegExp) {
  try {
    await p;
  } catch (e) {
    if (pattern && !pattern.test(String((e as Error).message))) throw e;
    return;
  }
  throw new Error('كان يُتوقع رفض العملية لكنها نجحت');
}
