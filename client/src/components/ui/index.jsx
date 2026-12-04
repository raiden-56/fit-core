import { forwardRef, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, animate } from 'framer-motion';
import { Loader2, X, Search, Inbox, AlertTriangle, Star, ChevronLeft, ChevronRight, FlaskConical } from 'lucide-react';
import clsx from 'clsx';
import { initials, titleCase } from '../../lib/format';

export const cn = clsx;

// ───────── Buttons ─────────
const VARIANTS = {
  primary: 'bg-ink text-white hover:bg-charcoal shadow-sm',
  lime: 'bg-lime text-ink hover:bg-lime-600 shadow-glow',
  outline: 'border border-slate-200 bg-white text-ink hover:border-ink',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-ink',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  'outline-dark': 'border border-white/20 text-white hover:border-lime hover:text-lime',
};
const SIZES = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-base gap-2' };

export const Button = forwardRef(function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className, children, disabled, ...props }, ref) {
  return (
    <motion.button ref={ref} whileTap={{ scale: disabled || loading ? 1 : 0.97 }} disabled={disabled || loading}
      className={cn('inline-flex select-none items-center justify-center rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50', VARIANTS[variant], SIZES[size], className)} {...props}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </motion.button>
  );
});

export function IconButton({ icon: Icon, label, className, ...props }) {
  return (
    <button aria-label={label} title={label} className={cn('inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-ink', className)} {...props}>
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}

// ───────── Form fields ─────────
export function Field({ label, error, hint, children, className }) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {error ? <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}
export const Input = forwardRef(function Input({ className, ...p }, ref) { return <input ref={ref} className={cn('input', className)} {...p} />; });
export const Textarea = forwardRef(function Textarea({ className, rows = 3, ...p }, ref) { return <textarea ref={ref} rows={rows} className={cn('input resize-y', className)} {...p} />; });
export const Select = forwardRef(function Select({ className, options = [], placeholder, children, ...p }, ref) {
  return (
    <select ref={ref} className={cn('input appearance-none bg-[url("data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2364748b%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>")] bg-[length:14px] bg-[right_12px_center] bg-no-repeat pr-9', className)} {...p}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{titleCase(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      {children}
    </select>
  );
});

export function SearchInput({ value, onChange, placeholder = 'Search…', className }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="input pl-9" aria-label={placeholder} />
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700">
      <span className={cn('relative h-6 w-11 rounded-full transition', checked ? 'bg-ink' : 'bg-slate-300')}>
        <motion.span layout className={cn('absolute top-0.5 h-5 w-5 rounded-full shadow', checked ? 'left-[22px] bg-lime' : 'left-0.5 bg-white')} />
      </span>
      {label}
    </button>
  );
}

export function ChipSelect({ options, value = [], onChange }) {
  const toggle = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const v = o.value ?? o; const l = o.label ?? o; const on = value.includes(v);
        return <button type="button" key={v} onClick={() => toggle(v)} className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold transition', on ? 'border-ink bg-ink text-lime' : 'border-slate-200 bg-white text-slate-600 hover:border-ink')}>{l}</button>;
      })}
    </div>
  );
}

// ───────── Surfaces ─────────
export function Card({ className, children, hover, ...p }) {
  return <div className={cn('card', hover && 'transition hover:-translate-y-0.5 hover:shadow-lift', className)} {...p}>{children}</div>;
}
export function CardHeader({ title, subtitle, action, className }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="min-w-0">
        <h3 className="text-base font-bold text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold text-ink md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 md:text-base">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ───────── Status & identity ─────────
const TONES = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', amber: 'bg-amber-50 text-amber-700 ring-amber-600/20', red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20', slate: 'bg-slate-100 text-slate-600 ring-slate-500/20', lime: 'bg-lime/30 text-ink ring-lime-600/40', ink: 'bg-ink text-lime ring-ink', violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
};
const STATUS_TONE = {
  ACTIVE: 'green', APPROVED: 'green', PAID: 'green', CONFIRMED: 'green', ATTENDED: 'green', COMPLETED: 'green', ACCEPTED: 'green', CONVERTED: 'green', RESOLVED: 'green', AVAILABLE: 'green', SENT: 'green', PROCESSED: 'green', GOOD: 'green', NEW: 'blue',
  PENDING: 'amber', TRIALING: 'blue', REQUESTED: 'amber', PENDING_APPROVAL: 'amber', INVITED: 'blue', FROZEN: 'blue', IN_PROGRESS: 'blue', CONTACTED: 'blue', TRIAL: 'violet', SCHEDULED: 'blue', DRAFT: 'slate', CREATED: 'slate', OPEN: 'amber', FAIR: 'amber', MAINTENANCE: 'amber', IN_USE: 'blue', PARTIALLY_REFUNDED: 'amber', PAST_DUE: 'amber', NEEDS_REPAIR: 'red',
  EXPIRED: 'slate', CANCELLED: 'slate', CLOSED: 'slate', INACTIVE: 'slate', LOST: 'slate', NO_SHOW: 'red', REJECTED: 'red', FAILED: 'red', BLOCKED: 'red', SUSPENDED: 'red', REFUNDED: 'violet', OUT_OF_SERVICE: 'red', URGENT: 'red', HIGH: 'amber', MEDIUM: 'blue', LOW: 'slate',
};
export function Badge({ tone = 'slate', children, className }) {
  return <span className={cn('chip ring-1 ring-inset', TONES[tone], className)}>{children}</span>;
}
export function StatusBadge({ status }) {
  if (!status) return null;
  return <Badge tone={STATUS_TONE[status] || 'slate'}><span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />{titleCase(status)}</Badge>;
}
export function DemoBadge() {
  return <Badge tone="amber" className="!px-2 !py-0.5 text-[10px] uppercase tracking-wide"><FlaskConical className="h-3 w-3" />Demo</Badge>;
}

export function Avatar({ name = '', src, size = 'md', className }) {
  const [broken, setBroken] = useState(false);
  const s = { xs: 'h-6 w-6 text-[10px]', sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg', xl: 'h-24 w-24 text-2xl' }[size];
  if (src && !broken) return <img src={src} alt={name} onError={() => setBroken(true)} loading="lazy" className={cn('shrink-0 rounded-full object-cover ring-2 ring-white', s, className)} />;
  return <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-ink font-bold text-lime ring-2 ring-white', s, className)} aria-label={name}>{initials(name)}</span>;
}

export function SmartImage({ src, alt, className }) {
  const [broken, setBroken] = useState(!src);
  if (broken) return <div className={cn('bg-gradient-to-br from-ink via-charcoal to-slate-700', className)} role="img" aria-label={alt}><div className="h-full w-full grid-bg opacity-60" /></div>;
  return <img src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} className={cn('object-cover', className)} />;
}

export function Stars({ value = 0, size = 'sm', onChange }) {
  const s = size === 'lg' ? 'h-6 w-6' : 'h-3.5 w-3.5';
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button type="button" key={i} disabled={!onChange} onClick={() => onChange?.(i)} className={onChange ? 'cursor-pointer' : 'cursor-default'} aria-label={onChange ? `${i} stars` : undefined}>
          <Star className={cn(s, i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
        </button>
      ))}
    </span>
  );
}

// ───────── Feedback ─────────
export const Spinner = ({ className }) => <Loader2 className={cn('h-5 w-5 animate-spin text-slate-400', className)} />;
export const Skeleton = ({ className }) => <div className={cn('skeleton rounded-xl', className)} />;

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-72 lg:col-span-2" /><Skeleton className="h-72" /></div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, body, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="relative mb-4">
        <div className="absolute inset-0 rounded-3xl bg-lime/40 blur-xl" />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-lime"><Icon className="h-6 w-6" /></div>
      </div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-sm text-slate-500">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <Card className="p-2">
      <EmptyState icon={AlertTriangle} title={error?.status === 402 ? 'Upgrade required' : 'Could not load this page'} body={error?.message} action={onRetry && <Button variant="outline" onClick={() => onRetry()}>Try again</Button>} />
    </Card>
  );
}

/** Standard loading/error wrapper for pages. */
export function Async({ loading, error, onRetry, children, skeleton }) {
  if (loading) return skeleton || <PageSkeleton />;
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  return children;
}

// ───────── Numbers ─────────
export function AnimatedNumber({ value, format = (v) => Math.round(v).toLocaleString('en-IN') }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { ref.current.textContent = format(value); return undefined; }
    const c = animate(0, value || 0, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v); } });
    return () => c.stop();
  }, [inView, value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref}>{format(0)}</span>;
}

export function StatCard({ label, value, format, icon: Icon, hint, tone = 'default', trend }) {
  const dark = tone === 'dark';
  return (
    <motion.div variants={item} className={cn('relative overflow-hidden rounded-2xl p-5', dark ? 'bg-ink text-white' : 'card')}>
      {dark && <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-lime/20 blur-2xl" />}
      <div className="flex items-start justify-between gap-2">
        <p className={cn('text-xs font-semibold uppercase tracking-wide', dark ? 'text-white/60' : 'text-slate-500')}>{label}</p>
        {Icon && <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', dark ? 'bg-lime text-ink' : 'bg-soft text-ink')}><Icon className="h-[18px] w-[18px]" /></span>}
      </div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight md:text-[28px]"><AnimatedNumber value={Number(value) || 0} format={format} /></p>
      {(hint || trend != null) && (
        <p className={cn('mt-1 text-xs', dark ? 'text-white/60' : 'text-slate-500')}>
          {trend != null && <span className={cn('mr-1 font-semibold', trend >= 0 ? 'text-emerald-500' : 'text-rose-500')}>{trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}%</span>}
          {hint}
        </p>
      )}
    </motion.div>
  );
}

export const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
export const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } } };
export function Stagger({ className, children }) {
  return <motion.div variants={container} initial="hidden" animate="show" className={className}>{children}</motion.div>;
}

export function ProgressBar({ value = 0, max = 100, className, tone = 'ink' }) {
  const pct = Math.min(100, Math.max(0, (value / (max || 1)) * 100));
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-slate-100', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} className={cn('h-full rounded-full', tone === 'lime' ? 'bg-lime' : tone === 'green' ? 'bg-emerald-500' : 'bg-ink')} />
    </div>
  );
}

export function Ring({ value = 0, max = 100, size = 120, stroke = 10, label, sub }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const pct = Math.min(1, value / (max || 1));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e8ecf1" strokeWidth={stroke} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke="#101827" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct) }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <div className="absolute text-center"><p className="text-xl font-extrabold text-ink">{label}</p>{sub && <p className="text-[11px] text-slate-500">{sub}</p>}</div>
    </div>
  );
}

// ───────── Tabs ─────────
export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card ring-1 ring-slate-200 scrollbar-thin', className)} role="tablist">
      {tabs.map((t) => {
        const v = t.value ?? t; const on = v === value;
        return (
          <button key={v} role="tab" aria-selected={on} onClick={() => onChange(v)} className={cn('relative whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition', on ? 'text-lime' : 'text-slate-500 hover:text-ink')}>
            {on && <motion.span layoutId={`tab-${tabs.map((x) => x.value ?? x).join()}`} className="absolute inset-0 rounded-lg bg-ink" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
            <span className="relative flex items-center gap-1.5">{t.label ?? t}{t.count != null && <span className={cn('rounded-full px-1.5 text-[10px]', on ? 'bg-lime text-ink' : 'bg-slate-100')}>{t.count}</span>}</span>
          </button>
        );
      })}
    </div>
  );
}

// ───────── Overlays ─────────
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label={title} initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className={cn('relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:rounded-3xl', w)}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div><h2 className="text-lg font-bold text-ink">{title}</h2>{subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}</div>
              <IconButton icon={X} label="Close" onClick={onClose} />
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 scrollbar-thin">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-soft/60 px-6 py-4">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({ open, onClose, title, children, width = 'max-w-2xl' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={onClose} />
          <motion.aside role="dialog" aria-label={title} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 34 }} className={cn('absolute right-0 top-0 flex h-full w-full flex-col bg-soft shadow-lift', width)}>
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <h2 className="text-lg font-bold">{title}</h2>
              <IconButton icon={X} label="Close" onClick={onClose} />
            </div>
            <div className="flex-1 overflow-y-auto p-6 scrollbar-thin">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = 'Confirm', danger, busy, children }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>{confirmLabel}</Button></>}>
      {body && <p className="text-sm text-slate-600">{body}</p>}
      {children}
    </Modal>
  );
}

// ───────── Pagination ─────────
export function Pagination({ page, pages, total, onPage }) {
  if (!pages || pages <= 1) return total != null ? <p className="px-1 text-xs text-slate-500">{total} result{total === 1 ? '' : 's'}</p> : null;
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <p className="text-xs text-slate-500">Page {page} of {pages} · {total} results</p>
      <div className="flex gap-1">
        <IconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="disabled:opacity-30" />
        <IconButton icon={ChevronRight} label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className="disabled:opacity-30" />
      </div>
    </div>
  );
}
