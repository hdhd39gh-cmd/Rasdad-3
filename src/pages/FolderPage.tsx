import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FolderOpen } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Folder } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Card, ErrorState, PageHeader, Spinner } from '@/components/ui/ui';
import { DocumentsPanel } from '@/components/DocumentsPanel';

export default function FolderPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const folder = useQuery({ queryKey: ['folder', id], queryFn: async () => unwrap(await supabase.from('folders').select('*').eq('id', id).single()) as Folder });
  if (folder.isError) return <ErrorState message={toArabicError(folder.error)} />;
  if (!folder.data) return <Spinner />;
  return (
    <div>
      <Link to="/evidence" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700"><ArrowRight className="size-4" />مكتبة ملفات النشاط</Link>
      <PageHeader icon={FolderOpen} title={folder.data.name} description={folder.data.description ?? undefined} />
      <Card><DocumentsPanel scope={{ kind: 'folder', id }} canEdit={can(P.documentsUpload)} /></Card>
    </div>
  );
}
