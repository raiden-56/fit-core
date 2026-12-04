import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Card, EmptyState, Pagination, Skeleton, cn } from './index';

/**
 * Responsive data table.
 * - columns: [{ key, header, render?(row), sortable?, sortValue?(row), className?, hideOnMobile? }]
 * - Client-side sorting by default; pass `pagination` ({page,pages,total,onPage}) for server paging.
 * - On small screens rows collapse into cards.
 */
export default function DataTable({ columns, rows = [], loading, empty, onRowClick, pagination, toolbar, rowKey = (r) => r.id, initialSort, pageSize = 12, className }) {
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    const val = col?.sortValue || ((r) => r[sort.key]);
    return [...rows].sort((a, b) => {
      const x = val(a); const y = val(b);
      if (x == null) return 1; if (y == null) return -1;
      return (x > y ? 1 : x < y ? -1 : 0) * (sort.dir === 'asc' ? 1 : -1);
    });
  }, [rows, sort, columns]);

  const clientPaged = !pagination;
  const pages = clientPaged ? Math.max(1, Math.ceil(sorted.length / pageSize)) : pagination.pages;
  const current = clientPaged ? Math.min(page, pages) : pagination.page;
  const visible = clientPaged ? sorted.slice((current - 1) * pageSize, current * pageSize) : sorted;

  const toggleSort = (key) => setSort((s) => (s?.key === key ? (s.dir === 'asc' ? { key, dir: 'desc' } : null) : { key, dir: 'asc' }));

  return (
    <Card className={cn('overflow-hidden', className)}>
      {toolbar && <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">{toolbar}</div>}
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block scrollbar-thin">
        <table className="w-full text-left text-sm">
          <thead className="bg-soft/70 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('whitespace-nowrap px-4 py-3 font-semibold', c.className)}>
                  {c.sortable ? (
                    <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-ink">
                      {c.header}
                      {sort?.key === c.key ? (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? [...Array(5)].map((_, i) => (
              <tr key={i}>{columns.map((c) => <td key={c.key} className="px-4 py-4"><Skeleton className="h-4 w-full max-w-[140px]" /></td>)}</tr>
            )) : visible.map((r) => (
              <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cn('transition', onRowClick && 'cursor-pointer hover:bg-lime/10')}>
                {columns.map((c) => <td key={c.key} className={cn('px-4 py-3.5 align-middle text-slate-700', c.className)}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Mobile cards */}
      <div className="divide-y divide-slate-100 md:hidden">
        {loading ? [...Array(3)].map((_, i) => <div key={i} className="p-4"><Skeleton className="h-16" /></div>) : visible.map((r) => (
          <div key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cn('space-y-1.5 p-4', onRowClick && 'active:bg-lime/10')}>
            {columns.filter((c) => !c.hideOnMobile).map((c, i) => (
              <div key={c.key} className={cn('flex items-center justify-between gap-3 text-sm', i === 0 && 'font-semibold')}>
                {i > 0 && <span className="text-xs uppercase tracking-wide text-slate-400">{c.header}</span>}
                <span className={cn('min-w-0 text-right', i === 0 && 'text-left')}>{c.render ? c.render(r) : r[c.key] ?? '—'}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      {!loading && rows.length === 0 && (empty || <EmptyState title="Nothing here yet" body="Records will appear here once they're created." />)}
      {!loading && rows.length > 0 && (
        <div className="border-t border-slate-100 px-4 py-3">
          <Pagination page={current} pages={pages} total={clientPaged ? rows.length : pagination.total} onPage={clientPaged ? setPage : pagination.onPage} />
        </div>
      )}
    </Card>
  );
}
