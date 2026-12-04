import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, Users as UsersIcon, Dumbbell, UserCheck, Layers, IndianRupee, TrendingUp, CheckCircle2, XCircle, PauseCircle, PlayCircle, Download, RotateCcw, History, Plus, Pencil, Trash2, Send, Play, Activity, Clock } from 'lucide-react';
import { api, downloadFile } from '../../lib/api';
import { useApi, useAction, useDebounce } from '../../hooks/useApi';
import { inr, inrCompact, fmtDate, fmtDateTime, timeAgo, titleCase, toPaise, fromPaise, isoDate, methodLabel } from '../../lib/format';
import { Async, Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, DemoBadge, Drawer, EmptyState, Field, Input, Modal, PageHeader, SearchInput, Select, Stagger, StatCard, StatusBadge, Tabs, Textarea, Toggle, ChipSelect } from '../../components/ui';
import DataTable from '../../components/ui/DataTable';
import { ChartCard, TrendArea, Bars, Donut } from '../../components/ui/Charts';
import { TicketCard } from '../../components/shared/Shared';

const moneyCols = [{ key: 'month', header: 'Month' }, { key: 'value', header: 'Amount', format: inr }];
const countCols = [{ key: 'month', header: 'Month' }, { key: 'value', header: 'Count' }];

// ───────── Dashboard ─────────
export function Dashboard() {
  const { data, loading, error, refetch } = useApi('/super-admin/dashboard');
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-6">
          <PageHeader title="Platform overview" subtitle="Everything happening across FITCORE right now." />
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard tone="dark" label="Monthly recurring revenue" value={data.stats.mrr} format={inrCompact} icon={IndianRupee} hint="Paid SaaS subscriptions" />
            <StatCard label="Platform revenue" value={data.stats.platformRevenue} format={inrCompact} icon={TrendingUp} hint="All-time SaaS payments" />
            <StatCard label="Registered gyms" value={data.stats.gyms} icon={Building2} hint={`${data.stats.pendingGyms} awaiting approval`} />
            <StatCard label="Active subscriptions" value={data.stats.activeSubscriptions} icon={Layers} hint={`${data.stats.trialing} on free trial`} />
            <StatCard label="Gym owners" value={data.stats.owners} icon={UserCheck} />
            <StatCard label="Trainers" value={data.stats.trainers} icon={Dumbbell} />
            <StatCard label="Members" value={data.stats.members} icon={UsersIcon} />
            <StatCard label="Pending approvals" value={data.stats.pendingGyms} icon={Clock} />
          </Stagger>
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard className="lg:col-span-2" title="SaaS revenue" subtitle="Last 12 months" data={data.revenueSeries} columns={moneyCols}><TrendArea data={data.revenueSeries} name="Revenue" format={inr} axisFormat={inrCompact} /></ChartCard>
            <ChartCard title="Plan mix" subtitle="Active & trialing gyms" data={data.planMix} columns={[{ key: 'name', header: 'Plan' }, { key: 'value', header: 'Gyms' }]}><Donut data={data.planMix} /></ChartCard>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="Subscription growth" subtitle="New subscriptions per month" data={data.subscriptionSeries} columns={countCols}><Bars data={data.subscriptionSeries} bars={[{ key: 'value', name: 'Subscriptions' }]} /></ChartCard>
            <Card><CardHeader title="Recent gym registrations" /><ul className="divide-y divide-slate-100 p-2">{data.recentGyms.map((g) => <li key={g.id} className="flex items-center gap-3 px-3 py-2.5"><Avatar name={g.name} src={g.logoUrl} size="sm" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{g.name}</p><p className="text-xs text-slate-500">{g.city} · {timeAgo(g.createdAt)}</p></div><StatusBadge status={g.status} /></li>)}</ul></Card>
            <Card><CardHeader title="Platform activity" /><ul className="space-y-1 p-4">{data.activity.map((a) => <li key={a.id} className="flex gap-3 rounded-xl p-2 text-sm hover:bg-soft"><Activity className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><div className="min-w-0"><p className="truncate"><span className="font-semibold">{a.actor?.name || 'System'}</span> · {a.action}</p><p className="text-xs text-slate-400">{timeAgo(a.createdAt)}</p></div></li>)}</ul></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable rows={data.recentTransactions} toolbar={<h3 className="font-bold">Recent SaaS transactions</h3>} columns={[
              { key: 'gym', header: 'Gym', render: (p) => p.gym.name }, { key: 'amount', header: 'Amount', render: (p) => <span className="font-semibold">{inr(p.amount)}</span> },
              { key: 'status', header: 'Status', render: (p) => <span className="flex items-center gap-1.5"><StatusBadge status={p.status} />{p.isDemo && <DemoBadge />}</span> }, { key: 'date', header: 'Date', render: (p) => fmtDate(p.paidAt || p.createdAt) },
            ]} />
            <DataTable rows={data.recentUsers} toolbar={<h3 className="font-bold">Recent sign-ups</h3>} columns={[
              { key: 'name', header: 'User', render: (u) => <div><p className="font-semibold">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></div> }, { key: 'role', header: 'Role', render: (u) => <Badge>{titleCase(u.role)}</Badge> }, { key: 'createdAt', header: 'Joined', render: (u) => timeAgo(u.createdAt) },
            ]} />
          </div>
        </div>
      )}
    </Async>
  );
}

// ───────── Gyms ─────────
export function Gyms() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState(params.get('status') || '');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, loading, reload } = useApi('/super-admin/gyms', { status: status || undefined, q: dq || undefined, page });
  const [selected, setSelected] = useState(null);
  return (
    <div>
      <PageHeader title="Gyms" subtitle="Approve registrations, manage status and subscriptions." />
      <DataTable loading={loading} rows={data?.items || []} onRowClick={(g) => setSelected(g.id)}
        pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'PENDING', label: 'Pending' }, { value: 'APPROVED', label: 'Active' }, { value: 'SUSPENDED', label: 'Suspended' }, { value: 'REJECTED', label: 'Rejected' }]} /><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search gyms or cities" className="md:w-72" /></>}
        columns={[
          { key: 'name', header: 'Gym', render: (g) => <div className="flex items-center gap-3"><Avatar name={g.name} src={g.logoUrl} size="sm" /><div><p className="font-semibold text-ink">{g.name}</p><p className="text-xs text-slate-500">{g.city || '—'}</p></div></div> },
          { key: 'owner', header: 'Owner', render: (g) => <div><p>{g.owner.name}</p><p className="text-xs text-slate-500">{g.owner.email}</p></div>, hideOnMobile: true },
          { key: 'plan', header: 'Plan', render: (g) => g.subscriptions[0] ? <span>{g.subscriptions[0].plan.name} <StatusBadge status={g.subscriptions[0].status} /></span> : '—' },
          { key: 'members', header: 'Members', render: (g) => g._count.members },
          { key: 'status', header: 'Status', render: (g) => <StatusBadge status={g.status} /> },
          { key: 'createdAt', header: 'Registered', render: (g) => fmtDate(g.createdAt), hideOnMobile: true },
        ]} />
      <GymDrawer id={selected} onClose={() => setSelected(null)} onChanged={reload} />
    </div>
  );
}

function GymDrawer({ id, onClose, onChanged }) {
  const { data: g, loading, reload } = useApi(id ? `/super-admin/gyms/${id}` : null);
  const plans = useApi('/super-admin/plans');
  const { run, busy } = useAction();
  const [reject, setReject] = useState(false);
  const [reason, setReason] = useState('');
  const [edit, setEdit] = useState(null);
  const [sub, setSub] = useState(null);
  const act = async (path, body, msg) => { await run(() => api.post(`/super-admin/gyms/${id}/${path}`, body), { success: msg }); reload(); onChanged(); };
  return (
    <Drawer open={Boolean(id)} onClose={onClose} title={g?.name || 'Gym'}>
      {loading || !g ? <p className="text-sm text-slate-500">Loading…</p> : (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-lg font-bold">{g.name}</p><p className="text-sm text-slate-500">{[g.address, g.city, g.state].filter(Boolean).join(', ')}</p></div><StatusBadge status={g.status} /></div>
            {g.rejectionReason && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Rejection reason: {g.rejectionReason}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {['PENDING', 'REJECTED', 'DRAFT'].includes(g.status) && <Button icon={CheckCircle2} variant="lime" loading={busy} onClick={() => act('approve', {}, 'Gym approved – trial started')}>Approve</Button>}
              {g.status === 'PENDING' && <Button icon={XCircle} variant="outline" onClick={() => setReject(true)}>Reject</Button>}
              {g.status === 'APPROVED' && <Button icon={PauseCircle} variant="danger" loading={busy} onClick={() => act('suspend', {}, 'Gym suspended')}>Suspend</Button>}
              {g.status === 'SUSPENDED' && <Button icon={PlayCircle} loading={busy} onClick={() => act('activate', {}, 'Gym re-activated')}>Activate</Button>}
              <Button icon={Pencil} variant="outline" onClick={() => setEdit({ name: g.name, tagline: g.tagline || '', email: g.email || '', phone: g.phone || '', address: g.address || '', city: g.city || '', gstNumber: g.gstNumber || '' })}>Edit details</Button>
            </div>
          </Card>
          <div className="grid grid-cols-3 gap-3">
            {[['Members', g._count.members], ['Active plans', g.performance.activeMembers], ['Trainers', g._count.trainers], ['Classes', g._count.classes], ['Check-ins (30d)', g.performance.attendance30], ['Member revenue', inrCompact(g.performance.memberRevenue)]].map(([l, v]) => <Card key={l} className="p-4"><p className="text-xs text-slate-500">{l}</p><p className="text-xl font-extrabold">{v}</p></Card>)}
          </div>
          <Card className="p-5">
            <div className="flex items-center justify-between"><p className="font-bold">Subscription</p><Button size="sm" variant="outline" onClick={() => { const s = g.subscriptions[0]; setSub({ planId: s?.planId || plans.data?.[0]?.id, billingCycle: s?.billingCycle || 'MONTHLY', status: s?.status || 'ACTIVE', endDate: isoDate(s?.endDate || new Date(Date.now() + 30 * 864e5)) }); }}>Manage</Button></div>
            <ul className="mt-3 space-y-2 text-sm">{g.subscriptions.map((s) => <li key={s.id} className="flex items-center justify-between rounded-xl bg-soft p-3"><span><b>{s.plan.name}</b> · {titleCase(s.billingCycle)} · ends {fmtDate(s.endDate)}</span><StatusBadge status={s.status} /></li>)}{!g.subscriptions.length && <li className="text-slate-500">No subscription yet.</li>}</ul>
          </Card>
          <Card className="p-5"><p className="font-bold">Locations</p><ul className="mt-3 space-y-2 text-sm">{g.branches.map((b) => <li key={b.id} className="flex justify-between"><span>{b.name}{b.isMain && <Badge tone="lime" className="ml-2">Main</Badge>}</span><span className="text-slate-500">{b.city}</span></li>)}</ul></Card>
          <Card className="p-5"><p className="font-bold">Administrators</p><ul className="mt-3 space-y-2 text-sm">{g.users.map((u) => <li key={u.id}>{u.name} · <span className="text-slate-500">{u.email}</span></li>)}</ul></Card>
        </div>
      )}
      <ConfirmDialog open={reject} onClose={() => setReject(false)} title="Reject gym registration" confirmLabel="Reject" danger busy={busy} onConfirm={async () => { await act('reject', { reason }, 'Gym rejected'); setReject(false); }}>
        <Field label="Reason (sent to the owner)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Please upload a valid address proof" /></Field>
      </ConfirmDialog>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title="Edit gym" footer={<Button loading={busy} onClick={async () => { await run(() => api.patch(`/super-admin/gyms/${id}`, Object.fromEntries(Object.entries(edit).filter(([, v]) => v !== ''))), { success: 'Gym updated' }); setEdit(null); reload(); onChanged(); }}>Save</Button>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">{Object.keys(edit).map((k) => <Field key={k} label={titleCase(k.replace(/([A-Z])/g, ' $1'))}><Input value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>)}</div>}
      </Modal>
      <Modal open={Boolean(sub)} onClose={() => setSub(null)} title="Manage subscription" footer={<Button loading={busy} onClick={async () => { await run(() => api.put(`/super-admin/gyms/${id}/subscription`, sub), { success: 'Subscription updated' }); setSub(null); reload(); onChanged(); }}>Save</Button>}>
        {sub && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Plan"><Select value={sub.planId} onChange={(e) => setSub({ ...sub, planId: e.target.value })} options={(plans.data || []).map((p) => ({ value: p.id, label: p.name }))} /></Field>
          <Field label="Billing cycle"><Select value={sub.billingCycle} onChange={(e) => setSub({ ...sub, billingCycle: e.target.value })} options={['MONTHLY', 'YEARLY']} /></Field>
          <Field label="Status"><Select value={sub.status} onChange={(e) => setSub({ ...sub, status: e.target.value })} options={['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED']} /></Field>
          <Field label="Ends on"><Input type="date" value={sub.endDate} onChange={(e) => setSub({ ...sub, endDate: e.target.value })} /></Field>
        </div>}
      </Modal>
    </Drawer>
  );
}

// ───────── Users ─────────
export function Users() {
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, loading, reload } = useApi('/super-admin/users', { role: role || undefined, status: status || undefined, q: dq || undefined, page });
  const { run, busy } = useAction();
  const [history, setHistory] = useState(null);
  const [roleEdit, setRoleEdit] = useState(null);
  const [reset, setReset] = useState(null);
  return (
    <div>
      <PageHeader title="Users" subtitle="Manage every account on the platform." />
      <DataTable loading={loading} rows={data?.items || []} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<><div className="flex flex-wrap gap-2"><Select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} placeholder="All roles" options={['SUPER_ADMIN', 'GYM_ADMIN', 'TRAINER', 'MEMBER']} className="w-44" /><Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} placeholder="Any status" options={['ACTIVE', 'BLOCKED', 'PENDING']} className="w-40" /></div><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Name or email" className="md:w-72" /></>}
        columns={[
          { key: 'name', header: 'User', render: (u) => <div className="flex items-center gap-3"><Avatar name={u.name} src={u.avatarUrl} size="sm" /><div><p className="font-semibold text-ink">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></div></div> },
          { key: 'role', header: 'Role', render: (u) => <Badge tone={u.role === 'SUPER_ADMIN' ? 'ink' : 'slate'}>{titleCase(u.role)}</Badge> },
          { key: 'gym', header: 'Gym', render: (u) => u.gym?.name || '—', hideOnMobile: true },
          { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
          { key: 'lastLoginAt', header: 'Last login', render: (u) => (u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'), hideOnMobile: true },
          { key: 'actions', header: '', render: (u) => (
            <div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" icon={History} onClick={async () => setHistory({ user: u, logs: (await api.get(`/super-admin/users/${u.id}/history`)).data })} aria-label="History" />
              <Button size="sm" variant="ghost" onClick={() => setRoleEdit({ id: u.id, role: u.role, name: u.name })}>Role</Button>
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => setReset(u)} aria-label="Reset access" />
              <Button size="sm" variant={u.status === 'BLOCKED' ? 'outline' : 'ghost'} className={u.status !== 'BLOCKED' ? '!text-rose-600' : ''} loading={busy} onClick={async () => { await run(() => api.patch(`/super-admin/users/${u.id}/status`, { status: u.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED' }), { success: u.status === 'BLOCKED' ? 'Account activated' : 'Account blocked' }); reload(); }}>{u.status === 'BLOCKED' ? 'Activate' : 'Block'}</Button>
            </div>
          ) },
        ]} />
      <Modal open={Boolean(history)} onClose={() => setHistory(null)} title={`Account history · ${history?.user.name}`} size="lg">
        {history && (history.logs.length ? <ul className="space-y-2">{history.logs.map((l) => <li key={l.id} className="flex justify-between gap-3 rounded-xl bg-soft p-3 text-sm"><span className="font-mono text-xs">{l.action}</span><span className="text-slate-500">{fmtDateTime(l.createdAt)}</span></li>)}</ul> : <EmptyState title="No recorded activity" />)}
      </Modal>
      <Modal open={Boolean(roleEdit)} onClose={() => setRoleEdit(null)} title={`Assign role · ${roleEdit?.name}`} size="sm" footer={<Button loading={busy} onClick={async () => { await run(() => api.patch(`/super-admin/users/${roleEdit.id}/role`, { role: roleEdit.role }), { success: 'Role updated' }); setRoleEdit(null); reload(); }}>Save</Button>}>
        {roleEdit && <Field label="Role" hint="Changing a role signs the user out of all devices."><Select value={roleEdit.role} onChange={(e) => setRoleEdit({ ...roleEdit, role: e.target.value })} options={['SUPER_ADMIN', 'GYM_ADMIN', 'TRAINER', 'MEMBER']} /></Field>}
      </Modal>
      <ConfirmDialog open={Boolean(reset)} onClose={() => setReset(null)} title="Reset access" confirmLabel="Reset access" busy={busy} body={`Signs ${reset?.name} out everywhere and emails a link to set a new password.`} onConfirm={async () => { await run(() => api.post(`/super-admin/users/${reset.id}/reset-access`), { success: 'Access reset – link sent' }); setReset(null); }} />
    </div>
  );
}

// ───────── Trainers ─────────
export function Trainers() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, loading } = useApi('/super-admin/trainers', { q: dq || undefined, status: status || undefined, page });
  return (
    <div>
      <PageHeader title="Trainers" subtitle="All coaches across every gym." />
      <DataTable loading={loading} rows={data?.items || []} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'ACTIVE', label: 'Active' }, { value: 'PENDING_APPROVAL', label: 'Pending' }, { value: 'INVITED', label: 'Invited' }]} /><SearchInput value={q} onChange={setQ} className="md:w-72" /></>}
        columns={[
          { key: 'name', header: 'Trainer', render: (t) => <div className="flex items-center gap-3"><Avatar name={t.user.name} src={t.user.avatarUrl} size="sm" /><div><p className="font-semibold text-ink">{t.user.name}</p><p className="text-xs text-slate-500">{t.user.email}</p></div></div> },
          { key: 'gym', header: 'Gym', render: (t) => t.gym.name },
          { key: 'spec', header: 'Specialisations', render: (t) => <span className="text-xs">{t.specializations.map((s) => s.name).slice(0, 3).join(', ')}</span>, hideOnMobile: true },
          { key: 'rating', header: 'Rating', render: (t) => `★ ${t.rating}` },
          { key: 'members', header: 'Clients', render: (t) => t._count.members },
          { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
        ]} />
    </div>
  );
}

// ───────── Subscriptions & plans ─────────
const FEATURES = [['reports', 'Reports'], ['crm', 'CRM & leads'], ['campaigns', 'Campaigns'], ['ai', 'AI assistant'], ['equipment', 'Equipment'], ['priority-support', 'Priority support'], ['api', 'API access']];
export function Subscriptions() {
  const plans = useApi('/super-admin/plans');
  const [status, setStatus] = useState('');
  const [expiring, setExpiring] = useState(false);
  const [page, setPage] = useState(1);
  const subs = useApi('/super-admin/subscriptions', { status: status || undefined, expiring: expiring ? 1 : undefined, page });
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  const save = async () => {
    const body = { ...edit, monthlyPrice: toPaise(edit.monthlyPrice), yearlyPrice: toPaise(edit.yearlyPrice), trialDays: Number(edit.trialDays), sortOrder: Number(edit.sortOrder), maxMembers: edit.maxMembers === '' ? null : Number(edit.maxMembers), maxTrainers: edit.maxTrainers === '' ? null : Number(edit.maxTrainers), maxBranches: edit.maxBranches === '' ? null : Number(edit.maxBranches) };
    const { id, _count, createdAt, updatedAt, ...data } = body;
    await run(() => (id ? api.patch(`/super-admin/plans/${id}`, data) : api.post('/super-admin/plans', data)), { success: 'Plan saved' });
    setEdit(null); plans.reload();
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Subscriptions" subtitle="SaaS plans gyms pay FITCORE for, and every gym's subscription." actions={<Button icon={Plus} onClick={() => setEdit({ code: '', name: '', description: '', monthlyPrice: 0, yearlyPrice: 0, trialDays: 0, maxMembers: '', maxTrainers: '', maxBranches: '', features: [], isActive: true, sortOrder: 9 })}>New plan</Button>} />
      <Async loading={plans.loading} error={plans.error}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.data?.map((p) => (
            <Card key={p.id} className="p-5">
              <div className="flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{p.code}</p><p className="text-lg font-bold">{p.name}</p></div>{p.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</div>
              <p className="mt-3 text-2xl font-extrabold">{inr(p.monthlyPrice)}<span className="text-sm font-medium text-slate-400">/mo</span></p>
              <p className="text-xs text-slate-500">{inr(p.yearlyPrice)}/yr · {p.trialDays ? `${p.trialDays}-day trial · ` : ''}{p._count.subscriptions} subscriptions</p>
              <p className="mt-3 text-xs text-slate-500">{p.maxMembers ?? '∞'} members · {p.maxTrainers ?? '∞'} trainers · {p.maxBranches ?? '∞'} branches</p>
              <div className="mt-3 flex flex-wrap gap-1">{p.features.map((f) => <Badge key={f} tone="lime">{f}</Badge>)}</div>
              <Button size="sm" variant="outline" icon={Pencil} className="mt-4 w-full" onClick={() => setEdit({ ...p, monthlyPrice: fromPaise(p.monthlyPrice), yearlyPrice: fromPaise(p.yearlyPrice), maxMembers: p.maxMembers ?? '', maxTrainers: p.maxTrainers ?? '', maxBranches: p.maxBranches ?? '' })}>Edit plan</Button>
            </Card>
          ))}
        </div>
      </Async>
      <DataTable loading={subs.loading} rows={subs.data?.items || []} pagination={subs.data && { page: subs.data.page, pages: subs.data.pages, total: subs.data.total, onPage: setPage }}
        toolbar={<><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'ACTIVE', label: 'Active' }, { value: 'TRIALING', label: 'Trial' }, { value: 'EXPIRED', label: 'Expired' }, { value: 'CANCELLED', label: 'Cancelled' }]} /><Toggle checked={expiring} onChange={(v) => { setExpiring(v); setPage(1); }} label="Expiring in 14 days" /></>}
        columns={[
          { key: 'gym', header: 'Gym', render: (s) => <span className="font-semibold text-ink">{s.gym.name}</span> },
          { key: 'plan', header: 'Plan', render: (s) => `${s.plan.name} · ${titleCase(s.billingCycle)}` },
          { key: 'renew', header: 'Auto-renew', render: (s) => (s.autoRenew ? 'On' : 'Off'), hideOnMobile: true },
          { key: 'endDate', header: 'Renews / expires', render: (s) => fmtDate(s.endDate) },
          { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
        ]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit plan' : 'New plan'} size="lg" footer={<Button loading={busy} onClick={save}>Save plan</Button>}>
        {edit && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Code"><Input value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} disabled={Boolean(edit.id)} /></Field>
            <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Description" className="md:col-span-2"><Input value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <Field label="Monthly price (₹)"><Input type="number" value={edit.monthlyPrice} onChange={(e) => setEdit({ ...edit, monthlyPrice: e.target.value })} /></Field>
            <Field label="Yearly price (₹)"><Input type="number" value={edit.yearlyPrice} onChange={(e) => setEdit({ ...edit, yearlyPrice: e.target.value })} /></Field>
            <Field label="Max members (blank = unlimited)"><Input type="number" value={edit.maxMembers} onChange={(e) => setEdit({ ...edit, maxMembers: e.target.value })} /></Field>
            <Field label="Max trainers"><Input type="number" value={edit.maxTrainers} onChange={(e) => setEdit({ ...edit, maxTrainers: e.target.value })} /></Field>
            <Field label="Max branches"><Input type="number" value={edit.maxBranches} onChange={(e) => setEdit({ ...edit, maxBranches: e.target.value })} /></Field>
            <Field label="Trial days"><Input type="number" value={edit.trialDays} onChange={(e) => setEdit({ ...edit, trialDays: e.target.value })} /></Field>
            <Field label="Features" className="md:col-span-2"><ChipSelect options={FEATURES.map(([value, label]) => ({ value, label }))} value={edit.features} onChange={(features) => setEdit({ ...edit, features })} /></Field>
            <Toggle checked={edit.isActive} onChange={(v) => setEdit({ ...edit, isActive: v })} label="Visible on pricing page" />
          </div>
        )}
      </Modal>
    </div>
  );
}

// ───────── Payments (SaaS ledger) ─────────
export function Payments() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, loading, reload } = useApi('/super-admin/payments', { status: status || undefined, q: dq || undefined, page });
  const commission = useApi('/super-admin/commission');
  const [refund, setRefund] = useState(null);
  const [pct, setPct] = useState('');
  const { run, busy } = useAction();
  const paid = data?.summary.byStatus.find((s) => s.status === 'PAID');
  return (
    <div className="space-y-6">
      <PageHeader title="Payments" subtitle="FITCORE's own revenue – SaaS subscription payments from gyms. Gym membership payments are a separate ledger." actions={<Button variant="outline" icon={Download} onClick={() => downloadFile('/super-admin/reports/revenue.csv', 'fitcore-saas-revenue.csv')}>Export CSV</Button>} />
      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard tone="dark" label="Collected (all time)" value={paid?._sum.amount || 0} format={inrCompact} icon={IndianRupee} />
        <StatCard label="This month" value={data?.summary.thisMonth || 0} format={inrCompact} icon={TrendingUp} />
        <StatCard label="Refunded" value={data?.summary.refunded || 0} format={inrCompact} icon={RotateCcw} />
        <StatCard label="Transactions" value={data?.summary.byStatus.reduce((s, x) => s + x._count, 0) || 0} icon={Layers} />
      </Stagger>
      <DataTable loading={loading} rows={data?.items || []} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'PAID', label: 'Paid' }, { value: 'FAILED', label: 'Failed' }, { value: 'REFUNDED', label: 'Refunded' }]} /><SearchInput value={q} onChange={setQ} placeholder="Search gym" className="md:w-64" /></>}
        columns={[
          { key: 'gym', header: 'Gym', render: (p) => <div><p className="font-semibold text-ink">{p.gym.name}</p><p className="text-xs text-slate-500">{p.description}</p></div> },
          { key: 'amount', header: 'Amount', render: (p) => <span className="font-semibold">{inr(p.amount)}</span>, sortable: true },
          { key: 'method', header: 'Method', render: (p) => methodLabel(p), hideOnMobile: true },
          { key: 'status', header: 'Status', render: (p) => <span className="flex items-center gap-1.5"><StatusBadge status={p.status} />{p.isDemo && <DemoBadge />}</span> },
          { key: 'date', header: 'Date', render: (p) => fmtDate(p.paidAt || p.createdAt), sortable: true, sortValue: (p) => new Date(p.paidAt || p.createdAt) },
          { key: 'actions', header: '', render: (p) => <div className="flex justify-end gap-1">{p.invoice && <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadFile(`/payments/invoices/${p.invoice.id}/pdf`, `${p.invoice.number}.pdf`)}>Invoice</Button>}{['PAID', 'PARTIALLY_REFUNDED'].includes(p.status) && <Button size="sm" variant="ghost" onClick={() => setRefund({ p, amount: fromPaise(p.amount), reason: '' })}>Refund</Button>}</div> },
        ]} />
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="font-bold">Commission management</p><p className="text-sm text-slate-500">Reporting-only commission on gym membership volume this month ({commission.data?.percent ?? 0}%). Funds never mix ledgers.</p></div>
          <div className="flex gap-2"><Input type="number" placeholder="%" value={pct} onChange={(e) => setPct(e.target.value)} className="w-24" /><Button loading={busy} disabled={pct === ''} onClick={async () => { await run(() => api.put('/super-admin/settings/commission', { percent: Number(pct) }), { success: 'Commission updated' }); setPct(''); commission.reload(); }}>Update %</Button></div>
        </div>
        <ul className="mt-4 divide-y divide-slate-100 text-sm">{commission.data?.gyms.map((g) => <li key={g.gym} className="flex justify-between py-2"><span>{g.gym}</span><span>{inr(g.volume)} volume · <b>{inr(g.commission)}</b></span></li>)}{commission.data?.gyms.length === 0 && <li className="py-2 text-slate-500">No membership volume this month yet.</li>}</ul>
      </Card>
      <ConfirmDialog open={Boolean(refund)} onClose={() => setRefund(null)} title="Refund SaaS payment" confirmLabel="Issue refund" danger busy={busy}
        onConfirm={async () => { await run(() => api.post(`/super-admin/payments/${refund.p.id}/refund`, { amount: toPaise(refund.amount), reason: refund.reason }), { success: 'Refund issued' }); setRefund(null); reload(); }}>
        {refund && <div className="space-y-3"><Field label="Amount (₹)"><Input type="number" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></Field><Field label="Reason"><Input value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></Field></div>}
      </ConfirmDialog>
    </div>
  );
}

// ───────── Analytics ─────────
export function Analytics() {
  const { data, loading, error, refetch } = useApi('/super-admin/analytics');
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-6">
          <PageHeader title="Platform analytics" subtitle="Growth, revenue and engagement over the last 12 months." />
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard tone="dark" label="Active users (30d)" value={data.engagement.activeUsers30d} icon={Activity} />
            <StatCard label="Active gyms" value={data.activeVsInactive[0].value} icon={Building2} />
            <StatCard label="Cancellations (12m)" value={data.cancellations.reduce((s, x) => s + x.value, 0)} icon={XCircle} />
            <StatCard label="Check-ins (12m)" value={data.attendance.reduce((s, x) => s + x.value, 0)} icon={CheckCircle2} />
          </Stagger>
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="SaaS revenue growth" data={data.saasRevenue} columns={moneyCols}><TrendArea data={data.saasRevenue} name="SaaS revenue" format={inr} axisFormat={inrCompact} /></ChartCard>
            <ChartCard title="Gym registration trend" data={data.gymRegistrations} columns={countCols}><Bars data={data.gymRegistrations} bars={[{ key: 'value', name: 'New gyms' }]} /></ChartCard>
            <ChartCard title="User sign-ups" data={data.userSignups} columns={countCols}><TrendArea data={data.userSignups} name="Sign-ups" /></ChartCard>
            <ChartCard title="Member payment volume (GMV)" subtitle="Processed for gyms – not FITCORE revenue" data={data.membershipGmv} columns={moneyCols}><Bars data={data.membershipGmv} bars={[{ key: 'value', name: 'GMV' }]} format={inrCompact} /></ChartCard>
            <ChartCard title="Gyms by status" data={data.gymStatus} columns={[{ key: 'name', header: 'Status' }, { key: 'value', header: 'Gyms' }]}><Donut data={data.gymStatus.map((s) => ({ ...s, name: titleCase(s.name) }))} /></ChartCard>
            <ChartCard title="Most popular fitness categories" subtitle="Class bookings, last 90 days" data={data.popularCategories} columns={[{ key: 'name', header: 'Category' }, { key: 'value', header: 'Bookings' }]}><Bars data={data.popularCategories} x="name" layout="vertical" bars={[{ key: 'value', name: 'Bookings' }]} /></ChartCard>
            <ChartCard title="Subscription cancellations" data={data.cancellations} columns={countCols}><Bars data={data.cancellations} bars={[{ key: 'value', name: 'Cancellations' }]} /></ChartCard>
            <ChartCard title="Platform check-ins" data={data.attendance} columns={countCols}><TrendArea data={data.attendance} name="Check-ins" /></ChartCard>
          </div>
        </div>
      )}
    </Async>
  );
}

// ───────── Settings ─────────
export function Settings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'general';
  const tabs = [['general', 'General'], ['website', 'Website'], ['catalogue', 'Categories'], ['exercises', 'Exercise library'], ['templates', 'Templates'], ['roles', 'Roles'], ['support', 'Support'], ['inbox', 'Contact inbox'], ['announce', 'Announcements'], ['automation', 'Automation']];
  return (
    <div>
      <PageHeader title="Platform settings" subtitle="Configure FITCORE for every gym on the platform." />
      <Tabs className="mb-6" value={tab} onChange={(v) => setParams({ tab: v })} tabs={tabs.map(([value, label]) => ({ value, label }))} />
      {tab === 'general' && <JsonSetting k="general" fields={[['platformName', 'Platform name'], ['supportEmail', 'Support email'], ['currency', 'Currency'], ['gstRate', 'GST rate (%)']]} />}
      {tab === 'website' && <WebsiteSettings />}
      {tab === 'catalogue' && <Catalogue />}
      {tab === 'exercises' && <GlobalExercises />}
      {tab === 'templates' && <Templates />}
      {tab === 'roles' && <Roles />}
      {tab === 'support' && <PlatformSupport />}
      {tab === 'inbox' && <ContactInbox />}
      {tab === 'announce' && <Announce />}
      {tab === 'automation' && <Automation />}
    </div>
  );
}

function JsonSetting({ k, fields }) {
  const { data, loading } = useApi(`/super-admin/settings/${k}`);
  const [form, setForm] = useState(null);
  const { run, busy } = useAction();
  const v = form || data || {};
  if (loading) return null;
  return (
    <Card className="max-w-2xl space-y-4 p-6">
      {fields.map(([f, l]) => <Field key={f} label={l}><Input value={v[f] ?? ''} onChange={(e) => setForm({ ...v, [f]: e.target.value })} /></Field>)}
      <Button loading={busy} onClick={() => run(() => api.put(`/super-admin/settings/${k}`, v), { success: 'Settings saved' })}>Save</Button>
    </Card>
  );
}

function WebsiteSettings() {
  const { data, loading } = useApi('/super-admin/settings/website');
  const [form, setForm] = useState(null);
  const { run, busy } = useAction();
  if (loading) return null;
  const v = form || data || { faqs: [] };
  const setFaq = (i, key, val) => setForm({ ...v, faqs: v.faqs.map((f, j) => (j === i ? { ...f, [key]: val } : f)) });
  return (
    <Card className="max-w-3xl space-y-4 p-6">
      <Field label="Hero title"><Input value={v.heroTitle || ''} onChange={(e) => setForm({ ...v, heroTitle: e.target.value })} /></Field>
      <Field label="Hero subtitle"><Textarea value={v.heroSubtitle || ''} onChange={(e) => setForm({ ...v, heroSubtitle: e.target.value })} /></Field>
      <div><p className="label">FAQs</p><div className="space-y-3">{(v.faqs || []).map((f, i) => <div key={i} className="space-y-2 rounded-xl bg-soft p-3"><Input value={f.q} onChange={(e) => setFaq(i, 'q', e.target.value)} placeholder="Question" /><Textarea value={f.a} onChange={(e) => setFaq(i, 'a', e.target.value)} placeholder="Answer" rows={2} /><button className="text-xs font-semibold text-rose-600" onClick={() => setForm({ ...v, faqs: v.faqs.filter((_, j) => j !== i) })}>Remove</button></div>)}</div>
        <Button size="sm" variant="outline" icon={Plus} className="mt-3" onClick={() => setForm({ ...v, faqs: [...(v.faqs || []), { q: '', a: '' }] })}>Add FAQ</Button></div>
      <Button loading={busy} onClick={() => run(() => api.put('/super-admin/settings/website', v), { success: 'Website content saved' })}>Publish changes</Button>
    </Card>
  );
}

function Catalogue() {
  const specs = useApi('/super-admin/specializations');
  const cats = useApi('/super-admin/exercise-categories');
  const [s, setS] = useState(''); const [c, setC] = useState('');
  const { run } = useAction();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5"><p className="font-bold">Trainer specialisations</p>
        <div className="mt-3 flex gap-2"><Input value={s} onChange={(e) => setS(e.target.value)} placeholder="e.g. Kettlebell" /><Button onClick={async () => { await run(() => api.post('/super-admin/specializations', { name: s }), { success: 'Added' }); setS(''); specs.reload(); }} disabled={s.length < 2}>Add</Button></div>
        <ul className="mt-4 divide-y divide-slate-100">{specs.data?.map((x) => <li key={x.id} className="flex items-center justify-between py-2 text-sm"><span>{x.name} <span className="text-slate-400">· {x._count.trainers} trainers</span></span><button aria-label={`Delete ${x.name}`} onClick={async () => { await run(() => api.delete(`/super-admin/specializations/${x.id}`), { success: 'Removed' }); specs.reload(); }} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></li>)}</ul></Card>
      <Card className="p-5"><p className="font-bold">Exercise categories</p>
        <div className="mt-3 flex gap-2"><Input value={c} onChange={(e) => setC(e.target.value)} placeholder="e.g. Plyometrics" /><Button onClick={async () => { await run(() => api.post('/super-admin/exercise-categories', { name: c }), { success: 'Added' }); setC(''); cats.reload(); }} disabled={c.length < 2}>Add</Button></div>
        <ul className="mt-4 divide-y divide-slate-100">{cats.data?.map((x) => <li key={x.id} className="flex justify-between py-2 text-sm"><span>{x.name}</span><span className="text-slate-400">{x._count.exercises} exercises</span></li>)}</ul></Card>
    </div>
  );
}

function GlobalExercises() {
  const { data, loading, reload } = useApi('/super-admin/exercises');
  const cats = useApi('/super-admin/exercise-categories');
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  const save = async () => {
    const { id, category, createdAt, updatedAt, deletedAt, gymId, createdById, ...body } = edit;
    body.secondaryMuscles = typeof body.secondaryMuscles === 'string' ? body.secondaryMuscles.split(',').map((x) => x.trim()).filter(Boolean) : body.secondaryMuscles;
    body.equipment = typeof body.equipment === 'string' ? body.equipment.split(',').map((x) => x.trim()).filter(Boolean) : body.equipment;
    await run(() => (id ? api.put(`/super-admin/exercises/${id}`, body) : api.post('/super-admin/exercises', body)), { success: 'Exercise saved' });
    setEdit(null); reload();
  };
  return (
    <>
      <DataTable loading={loading} rows={data || []} toolbar={<><p className="font-bold">Global exercise library ({data?.length || 0})</p><Button icon={Plus} onClick={() => setEdit({ name: '', categoryId: cats.data?.[0]?.id, targetMuscle: '', secondaryMuscles: '', equipment: '', difficulty: 'BEGINNER', instructions: '', commonMistakes: '', safetyTips: '', imageUrl: '', videoUrl: '' })}>Add exercise</Button></>}
        onRowClick={(e) => setEdit({ ...e, secondaryMuscles: e.secondaryMuscles.join(', '), equipment: e.equipment.join(', '), imageUrl: e.imageUrl || '', videoUrl: e.videoUrl || '', commonMistakes: e.commonMistakes || '', safetyTips: e.safetyTips || '' })}
        columns={[{ key: 'name', header: 'Exercise', render: (e) => <span className="font-semibold text-ink">{e.name}</span>, sortable: true }, { key: 'targetMuscle', header: 'Target', sortable: true }, { key: 'category', header: 'Category', render: (e) => e.category.name }, { key: 'difficulty', header: 'Level', render: (e) => <StatusBadge status={e.difficulty} /> }]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit exercise' : 'New exercise'} size="lg" footer={<>{edit?.id && <Button variant="danger" icon={Trash2} onClick={async () => { await run(() => api.delete(`/super-admin/exercises/${edit.id}`), { success: 'Exercise removed' }); setEdit(null); reload(); }}>Delete</Button>}<Button loading={busy} onClick={save}>Save</Button></>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Category"><Select value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })} options={(cats.data || []).map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Target muscle"><Input value={edit.targetMuscle} onChange={(e) => setEdit({ ...edit, targetMuscle: e.target.value })} /></Field>
          <Field label="Difficulty"><Select value={edit.difficulty} onChange={(e) => setEdit({ ...edit, difficulty: e.target.value })} options={['BEGINNER', 'INTERMEDIATE', 'ADVANCED']} /></Field>
          <Field label="Secondary muscles (comma separated)"><Input value={edit.secondaryMuscles} onChange={(e) => setEdit({ ...edit, secondaryMuscles: e.target.value })} /></Field>
          <Field label="Equipment (comma separated)"><Input value={edit.equipment} onChange={(e) => setEdit({ ...edit, equipment: e.target.value })} /></Field>
          <Field label="Instructions" className="md:col-span-2"><Textarea value={edit.instructions} onChange={(e) => setEdit({ ...edit, instructions: e.target.value })} /></Field>
          <Field label="Common mistakes"><Textarea value={edit.commonMistakes} onChange={(e) => setEdit({ ...edit, commonMistakes: e.target.value })} rows={2} /></Field>
          <Field label="Safety tips"><Textarea value={edit.safetyTips} onChange={(e) => setEdit({ ...edit, safetyTips: e.target.value })} rows={2} /></Field>
          <Field label="Image URL"><Input value={edit.imageUrl} onChange={(e) => setEdit({ ...edit, imageUrl: e.target.value })} /></Field>
          <Field label="Video URL"><Input value={edit.videoUrl} onChange={(e) => setEdit({ ...edit, videoUrl: e.target.value })} /></Field>
        </div>}
      </Modal>
    </>
  );
}

function Templates() {
  const { data, reload } = useApi('/super-admin/templates');
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">{data?.map((t) => <Card key={t.id} hover className="cursor-pointer p-5" onClick={() => setEdit(t)}><div className="flex items-center justify-between"><p className="font-mono text-sm font-bold">{t.key}</p><Badge tone="blue">{t.channel}</Badge></div><p className="mt-2 text-sm font-semibold">{t.subject}</p><p className="mt-1 line-clamp-2 text-sm text-slate-500">{t.body}</p></Card>)}</div>
      <Button className="mt-4" variant="outline" icon={Plus} onClick={() => setEdit({ key: '', channel: 'EMAIL', subject: '', body: '', isActive: true })}>New template</Button>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title="Notification template" footer={<Button loading={busy} onClick={async () => { await run(() => api.put(`/super-admin/templates/${edit.key}`, { channel: edit.channel, subject: edit.subject, body: edit.body, isActive: edit.isActive }), { success: 'Template saved' }); setEdit(null); reload(); }}>Save</Button>}>
        {edit && <div className="space-y-4"><Field label="Key"><Input value={edit.key} disabled={Boolean(edit.id)} onChange={(e) => setEdit({ ...edit, key: e.target.value.toUpperCase().replace(/\s/g, '_') })} /></Field><Field label="Channel"><Select value={edit.channel} onChange={(e) => setEdit({ ...edit, channel: e.target.value })} options={['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP']} /></Field><Field label="Subject"><Input value={edit.subject || ''} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /></Field><Field label="Body" hint="Placeholders like {{name}}, {{gym}}, {{days}}, {{plan}} are filled in automatically."><Textarea rows={5} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></Field><Toggle checked={edit.isActive} onChange={(v) => setEdit({ ...edit, isActive: v })} label="Active" /></div>}
      </Modal>
    </>
  );
}

function Roles() {
  const { data } = useApi('/super-admin/roles');
  return (
    <div className="grid gap-4 md:grid-cols-2">{data?.map((r) => <Card key={r.id} className="p-5"><p className="font-bold">{titleCase(r.name)}</p><div className="mt-3 flex flex-wrap gap-1.5">{r.permissions.map((p) => <Badge key={p.permissionId} tone={p.permission.key === '*' ? 'ink' : 'slate'}>{p.permission.key === '*' ? 'All permissions' : p.permission.key}</Badge>)}</div></Card>)}</div>
  );
}

function PlatformSupport() {
  const { data, reload } = useApi('/tickets');
  const [reply, setReply] = useState({});
  const { run, busy } = useAction();
  if (!data) return null;
  return data.length ? <div className="space-y-3">{data.map((t) => <TicketCard key={t.id} t={t} reply={reply[t.id] || ''} onReply={(v) => setReply({ ...reply, [t.id]: v })} busy={busy}
    onSend={async () => { await run(() => api.post(`/tickets/${t.id}/reply`, { body: reply[t.id] }), { success: 'Reply sent' }); setReply({ ...reply, [t.id]: '' }); reload(); }}
    extra={<div className="flex gap-2">{['RESOLVED', 'CLOSED'].map((s) => <Button key={s} size="sm" variant="outline" onClick={async () => { await run(() => api.post(`/tickets/${t.id}/reply`, { body: `Marked as ${s.toLowerCase()}.`, status: s }), { success: `Ticket ${s.toLowerCase()}` }); reload(); }}>Mark {s.toLowerCase()}</Button>)}</div>} />)}</div> : <Card><EmptyState title="No platform tickets" body="Gym owners' support requests will appear here." /></Card>;
}

function ContactInbox() {
  const { data, reload } = useApi('/super-admin/contact-messages');
  return <DataTable rows={data || []} columns={[{ key: 'name', header: 'From', render: (m) => <div><p className="font-semibold">{m.name}</p><p className="text-xs text-slate-500">{m.email}</p></div> }, { key: 'message', header: 'Message', render: (m) => <p className="max-w-md text-sm">{m.subject && <b>{m.subject}: </b>}{m.message}</p> }, { key: 'createdAt', header: 'Received', render: (m) => timeAgo(m.createdAt) }, { key: 'h', header: '', render: (m) => (m.handled ? <Badge tone="green">Handled</Badge> : <Button size="sm" variant="outline" onClick={async () => { await api.patch(`/super-admin/contact-messages/${m.id}`); reload(); }}>Mark handled</Button>) }]} />;
}

function Announce() {
  const [f, setF] = useState({ title: '', body: '', audience: 'ALL' });
  const { run, busy } = useAction();
  return (
    <Card className="max-w-2xl space-y-4 p-6">
      <Field label="Audience"><Select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} options={[{ value: 'ALL', label: 'Everyone' }, { value: 'GYM_ADMINS', label: 'Gym owners' }, { value: 'TRAINERS', label: 'Trainers' }, { value: 'MEMBERS', label: 'Members' }]} /></Field>
      <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Message"><Textarea rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      <Button icon={Send} loading={busy} disabled={f.title.length < 3 || f.body.length < 3} onClick={async () => { await run(() => api.post('/super-admin/announcements', f), { success: (r) => `Sent to ${r.data.recipients} users` }); setF({ title: '', body: '', audience: 'ALL' }); }}>Send announcement</Button>
    </Card>
  );
}

function Automation() {
  const [result, setResult] = useState(null);
  const { run, busy } = useAction();
  const jobs = [['classReminders', 'Class & PT reminders', 'Every 10 min'], ['membershipExpiry', 'Membership & SaaS expiry reminders', 'Daily 9 AM'], ['staleCheckouts', 'Release unpaid seats & failed payments', 'Every 15 min'], ['inactiveFollowUps', 'Inactive member follow-ups', 'Daily 9 AM'], ['birthdays', 'Birthday wishes', 'Daily 9 AM'], ['leadFollowUps', 'Lead follow-up reminders', 'Hourly'], ['maintenanceReminders', 'Equipment maintenance reminders', 'Daily 9 AM'], ['scheduledCampaigns', 'Scheduled campaigns', 'Every 5 min'], ['topUpSchedules', 'Generate upcoming class sessions', 'Daily 2:30 AM']];
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">Automation jobs</p><p className="text-sm text-slate-500">These run on a schedule automatically. You can also trigger them now.</p></div><Button icon={Play} loading={busy} onClick={async () => setResult((await run(() => api.post('/super-admin/automation/run'), { success: 'Jobs completed' })).data)}>Run all now</Button></div>
      <ul className="mt-5 divide-y divide-slate-100">{jobs.map(([k, l, s]) => <li key={k} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span className="font-medium">{l}</span><span className="flex items-center gap-3 text-slate-500">{s}{result && <Badge tone="lime">{typeof result[k] === 'object' ? Object.entries(result[k]).map(([a, b]) => `${a}: ${b}`).join(', ') : `${result[k]}`}</Badge>}</span></li>)}</ul>
    </Card>
  );
}

// ───────── Audit logs ─────────
export function AuditLogs() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const da = useDebounce(action);
  const { data, loading } = useApi('/super-admin/audit-logs', { action: da || undefined, page });
  return (
    <div>
      <PageHeader title="Audit logs" subtitle="Every sensitive action, who did it and when." />
      <DataTable loading={loading} rows={data?.items || []} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<SearchInput value={action} onChange={(v) => { setAction(v); setPage(1); }} placeholder="Filter by action, e.g. gym.approve" className="md:w-80" />}
        columns={[
          { key: 'createdAt', header: 'When', render: (l) => fmtDateTime(l.createdAt) },
          { key: 'actor', header: 'Actor', render: (l) => (l.actor ? <div><p className="font-semibold text-ink">{l.actor.name}</p><p className="text-xs text-slate-500">{titleCase(l.actor.role)}</p></div> : 'System') },
          { key: 'action', header: 'Action', render: (l) => <code className="rounded-lg bg-soft px-2 py-1 text-xs">{l.action}</code> },
          { key: 'entity', header: 'Entity', render: (l) => (l.entity ? `${l.entity}${l.entityId ? ` · ${l.entityId.slice(-6)}` : ''}` : '—'), hideOnMobile: true },
          { key: 'ip', header: 'IP', render: (l) => l.ip || '—', hideOnMobile: true },
        ]} />
    </div>
  );
}
