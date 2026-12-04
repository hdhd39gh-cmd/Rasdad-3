// جدول عام قابل للفرز مع ترقيم صفحات؛ البحث والتصفية تتم من المصدر (الخادم) في الصفحات
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cx, Spinner, EmptyState, ErrorState } from './ui';

export interface ColumnDef<T> {
  key: string; header: string; render: (row: T) => ReactNode; sortable?: boolean; className?: string; hideOnMobile?: boolean;
}

export interface SortState { key: string; asc: boolean }

export function DataTable<T extends { id: string | number }>({ columns, rows, loading, error, onRetry, sort, onSort, page, pageSize, total, onPage, empty, onRowClick, caption }: {
  columns: ColumnDef<T>[]; rows: T[] | undefined; loading?: boolean; error?: string | null; onRetry?: () => void;
  sort?: SortState; onSort?: (s: SortState) => void; page?: number; pageSize?: number; total?: number | null;
  onPage?: (p: number) => void; empty?: ReactNode; onRowClick?: (row: T) => void; caption?: string;
}) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading && !rows) return <Spinner />;
  if (!rows?.length) return <>{empty ?? <EmptyState title="لا توجد بيانات" description="لا توجد سجلات مطابقة للتصفية الحالية." />}</>;
  const pages = total != null && pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/80">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-sand-100">
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th key={c.key} scope="col" aria-sort={active ? (sort!.asc ? 'ascending' : 'descending') : undefined}
                    className={cx('whitespace-nowrap px-3 py-3 text-start text-xs font-bold text-brand-900', c.hideOnMobile && 'hidden md:table-cell', c.className)}>
                    {c.sortable && onSort ? (
                      <button type="button" className="inline-flex items-center gap-1 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
                        onClick={() => onSort({ key: c.key, asc: active ? !sort!.asc : true })}>
                        {c.header}
                        {active ? (sort!.asc ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />) : <ArrowUpDown className="size-3.5 opacity-40" />}
                      </button>
                    ) : c.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={cx('divide-y divide-stone-100', loading && 'opacity-60')}>
            {rows.map((r) => (
              <tr key={r.id} className={cx('align-top', onRowClick && 'cursor-pointer hover:bg-brand-50/50')}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(r); } : undefined}
                tabIndex={onRowClick ? 0 : undefined}>
                {columns.map((c) => <td key={c.key} className={cx('px-3 py-3 text-stone-800', c.hideOnMobile && 'hidden md:table-cell', c.className)}>{c.render(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {onPage && page != null && total != null && total > (pageSize ?? 0) && (
        <nav aria-label="ترقيم الصفحات" className="flex items-center justify-between border-t border-stone-200 px-4 py-2.5 text-sm print:hidden">
          <span className="text-stone-500">الصفحة {page + 1} من {pages} — {total} سجل</span>
          <div className="flex gap-1">
            <button type="button" className="rounded-lg p-1.5 hover:bg-stone-100 disabled:opacity-40" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="الصفحة السابقة"><ChevronRight className="size-5" /></button>
            <button type="button" className="rounded-lg p-1.5 hover:bg-stone-100 disabled:opacity-40" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)} aria-label="الصفحة التالية"><ChevronLeft className="size-5" /></button>
          </div>
        </nav>
      )}
    </div>
  );
}
