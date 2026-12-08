import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, ChevronRight, ChevronsLeft, ChevronsRight, LifeBuoy, LogOut, Menu, Search, UserCircle, X, CheckCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { timeAgo, titleCase, ROLE_BASE } from '../../lib/format';
import { Avatar, cn } from '../ui';
import { NAV, MOBILE_TABS } from './nav';
import Logo from './Logo';
import AiAssistant from '../shared/AiAssistant';
import ErrorBoundary from './ErrorBoundary';

function useClickOutside(ref, fn) {
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) fn(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, fn]);
}

function Sidebar({ items, collapsed, onToggle, onNavigate, user }) {
  return (
    <div className="flex h-full flex-col bg-ink text-white">
      <div className={cn('flex h-16 items-center border-b border-white/5 px-4', collapsed ? 'justify-center' : 'justify-between')}>
        <Link to="/" onClick={onNavigate}><Logo compact={collapsed} /></Link>
        {onToggle && !collapsed && <button onClick={onToggle} className="hidden rounded-lg p-1.5 text-white/40 hover:bg-white/5 hover:text-white lg:block" aria-label="Collapse sidebar"><ChevronsLeft className="h-4 w-4" /></button>}
      </div>
      {!collapsed && user?.gym && (
        <div className="mx-3 mt-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-white/40">{user.role === 'MEMBER' ? 'Your gym' : 'Workspace'}</p>
          <p className="truncate text-sm font-semibold">{user.gym.name}</p>
        </div>
      )}
      <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 scrollbar-thin" aria-label="Main">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={onNavigate} title={collapsed ? label : undefined}
            className={({ isActive }) => cn('group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition', collapsed && 'justify-center px-0', isActive ? 'text-ink' : 'text-white/60 hover:bg-white/5 hover:text-white')}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-lime" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                <Icon className="relative h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="relative truncate">{label}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {collapsed && onToggle && <button onClick={onToggle} className="mx-auto mb-4 hidden rounded-lg p-2 text-white/40 hover:bg-white/5 hover:text-white lg:block" aria-label="Expand sidebar"><ChevronsRight className="h-4 w-4" /></button>}
    </div>
  );
}

function Notifications() {
  const { unread, setUnread, user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false));
  useEffect(() => { if (open) api.get('/notifications', { params: { limit: 8 } }).then((r) => { setItems(r.data.items); setUnread(r.data.unread); }); }, [open, setUnread]);
  const markAll = async () => { await api.post('/notifications/read-all'); setUnread(0); setItems((i) => i.map((n) => ({ ...n, readAt: new Date() }))); };
  const openOne = async (n) => {
    if (!n.readAt) { api.post(`/notifications/${n.id}/read`); setUnread((u) => Math.max(0, u - 1)); }
    setOpen(false);
    if (n.link) navigate(n.link);
  };
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-ink" aria-label={`Notifications (${unread} unread)`}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-50 mt-2 w-[min(380px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <p className="font-bold">Notifications</p>
              <button onClick={markAll} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-ink"><CheckCheck className="h-3.5 w-3.5" />Mark all read</button>
            </div>
            <ul className="max-h-[420px] overflow-y-auto scrollbar-thin">
              {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-slate-500">You're all caught up ✨</li>}
              {items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openOne(n)} className={cn('flex w-full gap-3 px-4 py-3 text-left transition hover:bg-soft', !n.readAt && 'bg-lime/10')}>
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-slate-200' : 'bg-lime-600')} />
                    <span className="min-w-0"><span className="block text-sm font-semibold text-ink">{n.title}</span><span className="line-clamp-2 block text-xs text-slate-500">{n.body}</span><span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span></span>
                  </button>
                </li>
              ))}
            </ul>
            {user?.role === 'MEMBER' && <Link to="/member/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 py-2.5 text-center text-sm font-semibold hover:bg-soft">View all</Link>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false));
  const base = ROLE_BASE[user.role];
  const profileLink = user.role === 'MEMBER' ? '/member/profile' : user.role === 'TRAINER' ? '/trainer/profile' : `/${base}/settings`;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-slate-100" aria-label="Account menu">
        <Avatar name={user.name} src={user.avatarUrl} size="sm" />
        <span className="hidden text-left md:block"><span className="block text-sm font-semibold leading-tight">{user.name}</span><span className="block text-[11px] text-slate-500">{titleCase(user.role)}</span></span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lift">
            <div className="px-3 py-2"><p className="truncate text-sm font-semibold">{user.name}</p><p className="truncate text-xs text-slate-500">{user.email}</p></div>
            <Link to={profileLink} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-soft"><UserCircle className="h-4 w-4" />Profile & account</Link>
            <Link to={`/${base}/support`} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-soft"><LifeBuoy className="h-4 w-4" />Help & support</Link>
            <button onClick={async () => { await logout(); navigate('/login'); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"><LogOut className="h-4 w-4" />Sign out</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function QuickSearch({ items }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false));
  const results = useMemo(() => (q ? items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase())) : items).slice(0, 7), [q, items]);
  useEffect(() => {
    const h = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); ref.current?.querySelector('input')?.focus(); setOpen(true); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  return (
    <div className="relative hidden w-full max-w-sm md:block" ref={ref}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) { navigate(results[0].to); setOpen(false); setQ(''); } }}
        placeholder="Jump to…" className="h-10 w-full rounded-xl border border-slate-200 bg-soft pl-9 pr-14 text-sm outline-none transition focus:border-ink focus:bg-white" aria-label="Search pages" />
      <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 text-[10px] font-semibold text-slate-400">Ctrl K</kbd>
      <AnimatePresence>
        {open && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute z-50 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lift">
            {results.map(({ to, label, icon: Icon }) => (
              <li key={to}><button onClick={() => { navigate(to); setOpen(false); setQ(''); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-soft"><Icon className="h-4 w-4 text-slate-400" />{label}</button></li>
            ))}
            {!results.length && <li className="px-3 py-2 text-sm text-slate-500">No matches</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function Breadcrumbs({ items }) {
  const { pathname } = useLocation();
  const parts = pathname.split('/').filter(Boolean);
  const current = items.find((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-xs text-slate-500">
      <Link to={items[0].to} className="hover:text-ink">{titleCase(parts[0]?.replace('-', ' ') || '')}</Link>
      {current && current.to !== items[0].to && <><ChevronRight className="h-3 w-3" /><span className="font-semibold text-ink">{current.label}</span></>}
      {!current && parts[1] && <><ChevronRight className="h-3 w-3" /><span className="font-semibold text-ink">{titleCase(parts[1].replace('-', ' '))}</span></>}
    </nav>
  );
}

function GuestBanner() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-lime px-4 py-2 text-center text-sm font-medium text-ink">
      <span>👀 <b>Guest mode</b> – you're exploring demo data. Changes aren't saved.</span>
      <button onClick={async () => { await logout(); navigate('/guest'); }} className="font-bold underline underline-offset-2">Switch role</button>
    </div>
  );
}

export default function DashboardLayout({ banner }) {
  const { user, isGuest } = useAuth();
  const items = NAV[user.role];
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('fc_sidebar') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { localStorage.setItem('fc_sidebar', collapsed ? '1' : '0'); }, [collapsed]);
  useEffect(() => { setMobileOpen(false); window.scrollTo({ top: 0 }); }, [location.pathname]);
  const tabs = MOBILE_TABS[user.role].map((to) => items.find((i) => i.to === to)).filter(Boolean);

  return (
    <div className="min-h-screen bg-soft">
      <aside className={cn('fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-300 lg:block', collapsed ? 'w-[76px]' : 'w-64')}>
        <Sidebar items={items} collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} user={user} />
      </aside>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
            <motion.div initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', stiffness: 360, damping: 36 }} className="absolute inset-y-0 left-0 w-72">
              <Sidebar items={items} user={user} onNavigate={() => setMobileOpen(false)} />
              <button onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 rounded-lg p-1.5 text-white/60" aria-label="Close menu"><X className="h-5 w-5" /></button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={cn('transition-[padding] duration-300', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur-xl md:px-6">
          <button onClick={() => setMobileOpen(true)} className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <QuickSearch items={items} />
          <div className="ml-auto flex items-center gap-1">
            {['MEMBER', 'TRAINER'].includes(user.role) && <span className="mr-1 hidden items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-lime sm:inline-flex"><Sparkles className="h-3.5 w-3.5" />{user.memberProfile ? `${user.memberProfile.points} pts` : 'Coach'}</span>}
            <Notifications />
            <ProfileMenu />
          </div>
        </header>
        {isGuest && <GuestBanner />}
        {banner}
        <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 md:px-6 lg:pb-10">
          <Breadcrumbs items={items} />
          <ErrorBoundary key={location.pathname}>
            <AnimatePresence mode="wait">
              <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </ErrorBoundary>
        </main>
      </div>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Quick navigation">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cn('flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold', isActive ? 'text-ink' : 'text-slate-400')}>
            {({ isActive }) => (<><span className={cn('rounded-full px-3 py-1', isActive && 'bg-lime')}><Icon className="h-5 w-5" /></span>{label.split(' ')[0]}</>)}
          </NavLink>
        ))}
      </nav>
      {['MEMBER', 'TRAINER'].includes(user.role) && <AiAssistant />}
    </div>
  );
}
