// رفع الملفات لمسارات مبنية على المعرفات، وروابط عرض موقعة قصيرة العمر
import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';
import { randomFileName } from './files';

export type Bucket = 'report-evidence' | 'activity-documents' | 'signatures-stamps' | 'school-branding';
export const SIGNED_URL_TTL = 300; // 5 دقائق

export async function uploadFile(bucket: Bucket, prefix: string, file: File, ext: string): Promise<string> {
  const path = `${prefix.replace(/\/$/, '')}/${randomFileName(ext)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: file.type || undefined, upsert: false, cacheControl: '300',
  });
  if (error) throw error;
  return path;
}

export async function removeFile(bucket: Bucket, path: string) {
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) throw error;
}

export async function signedUrl(bucket: Bucket, path: string, download?: string): Promise<string> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL, download ? { download } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

/** رابط موقع مع تخزين مؤقت أقصر من مدة صلاحيته */
export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed', bucket, path],
    queryFn: () => signedUrl(bucket, path!),
    enabled: !!path,
    staleTime: (SIGNED_URL_TTL - 60) * 1000,
    gcTime: (SIGNED_URL_TTL - 30) * 1000,
    retry: 1,
  });
}

/** تحويل صورة خاصة إلى Data URL (لتضمينها في PDF دون مشاكل CORS) */
export async function toDataUrl(bucket: Bucket, path: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error || !data) return null;
    return await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => res(null);
      r.readAsDataURL(data);
    });
  } catch {
    return null;
  }
}

export async function openSigned(bucket: Bucket, path: string, download?: string) {
  const url = await signedUrl(bucket, path, download);
  window.open(url, '_blank', 'noopener,noreferrer');
}
