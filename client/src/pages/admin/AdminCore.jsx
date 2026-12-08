import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Users, UserCheck, UserX, Dumbbell, ClipboardCheck, CalendarDays, IndianRupee, Hourglass, RefreshCw, UserPlus, Download, Plus, Mail, Copy, CheckCircle2, Snowflake, Play, Ban, Building2, Send, Clock, Rocket, Check, Phone, Megaphone, Trash2 } from 'lucide-react';
import { api, downloadFile, errCode } from '../../lib/api';
import { useApi, useAction, useDebounce } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { usePay } from '../../context/PaymentContext';
import { inr, inrCompact, fmtDate, fmtTime, fmtDateTime, timeAgo, titleCase, toPaise, fromPaise, DAYS, daysUntil } from '../../lib/format';
import { Async, Avatar, Badge, Button, Card, CardHeader, ChipSelect, ConfirmDialog, DemoBadge, Drawer, EmptyState, Field, Input, Modal, PageHeader, ProgressBar, SearchInput, Select, Stagger, StatCard, StatusBadge, Tabs, Textarea, Toggle, cn } from '../../components/ui';
import DataTable from '../../components/ui/DataTable';
import { ChartCard, TrendArea, Bars, Donut } from '../../components/ui/Charts';
import { MediaInput } from '../../components/shared/Shared';

// ───────── Onboarding (Workflow 1) ─────────
const STEPS = [['CREATE_GYM', 'Create gym profile'], ['SUBMIT', 'Submit for verification'], ['AWAITING_APPROVAL', 'FITCORE approval'], ['CHOOSE_PLAN', 'Choose a plan'], ['DONE', 'Dashboard activated']];

export function GymProfileForm({ initial = {}, onSaved, submitLabel = 'Save profile' }) {
  const [f, setF] = useState({ name: '', tagline: '', description: '', email: '', phone: '', address: '', city: '', state: '', pincode: '', openingTime: '06:00', closingTime: '22:00', logoUrl: '', coverUrl: '', gstNumber: '', facilities: [], categories: [], ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])) });
  const [photos, setPhotos] = useState((initial.photos || []).join('\n'));
  const [social, setSocial] = useState(initial.socialLinks || {});
  const { run, busy } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    const pick = ['name', 'tagline', 'description', 'email', 'phone', 'address', 'city', 'state', 'pincode', 'openingTime', 'closingTime', 'logoUrl', 'coverUrl', 'gstNumber', 'facilities', 'categories', 'latitude', 'longitude'];
    const body = Object.fromEntries(pick.filter((k) => f[k] !== '' && f[k] != null).map((k) => [k, ['latitude', 'longitude'].includes(k) ? Number(f[k]) : f[k]]));
    body.photos = photos.split('\n').map((x) => x.trim()).filter(Boolean);
    body.socialLinks = Object.fromEntries(Object.entries(social).filter(([, v]) => v));
    const r = await run(() => (initial.id ? api.put('/admin/gym', body) : api.post('/admin/gym', body)), { success: 'Gym profile saved' });
    onSaved?.(r.data);
  };
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Gym name *"><Input value={f.name} onChange={set('name')} /></Field>
        <Field label="Tagline"><Input value={f.tagline} onChange={set('tagline')} placeholder="Strength. Science. Community." /></Field>
        <Field label="Description" className="md:col-span-2"><Textarea rows={4} value={f.description} onChange={set('description')} /></Field>
        <Field label="Contact email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone *"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Address *" className="md:col-span-2"><Input value={f.address} onChange={set('address')} /></Field>
        <Field label="City *"><Input value={f.city} onChange={set('city')} /></Field>
        <Field label="State"><Input value={f.state} onChange={set('state')} /></Field>
        <Field label="Pincode"><Input value={f.pincode} onChange={set('pincode')} /></Field>
        <Field label="GSTIN"><Input value={f.gstNumber} onChange={set('gstNumber')} /></Field>
        <Field label="Latitude" hint="For the Google Maps pin"><Input type="number" step="any" value={f.latitude ?? ''} onChange={set('latitude')} /></Field>
        <Field label="Longitude"><Input type="number" step="any" value={f.longitude ?? ''} onChange={set('longitude')} /></Field>
        <Field label="Opens at"><Input type="time" value={f.openingTime} onChange={set('openingTime')} /></Field>
        <Field label="Closes at"><Input type="time" value={f.closingTime} onChange={set('closingTime')} /></Field>
        <MediaInput label="Logo" value={f.logoUrl} onChange={(v) => setF({ ...f, logoUrl: v })} />
        <MediaInput label="Cover image" value={f.coverUrl} onChange={(v) => setF({ ...f, coverUrl: v })} />
      </div>
      <Field label="Facilities & equipment"><ChipSelect options={['Free weights', 'Power racks', 'Cardio zone', 'Yoga studio', 'Boxing ring', 'Swimming pool', 'Steam room', 'Sauna', 'Locker rooms', 'Showers', 'Parking', 'Protein bar', 'Turf zone', 'Personal training']} value={f.facilities} onChange={(v) => setF({ ...f, facilities: v })} /></Field>
      <Field label="Fitness categories"><ChipSelect options={['Strength Training', 'HIIT', 'Yoga', 'Pilates', 'Zumba', 'CrossFit', 'Boxing', 'Weight Loss', 'Functional Training', 'Cardio']} value={f.categories} onChange={(v) => setF({ ...f, categories: v })} /></Field>
      <Field label="Gallery photo URLs (one per line)"><Textarea rows={3} value={photos} onChange={(e) => setPhotos(e.target.value)} /></Field>
      <div className="grid gap-4 md:grid-cols-3">{['instagram', 'facebook', 'website'].map((k) => <Field key={k} label={titleCase(k)}><Input value={social[k] || ''} onChange={(e) => setSocial({ ...social, [k]: e.target.value })} placeholder="https://" /></Field>)}</div>
      <Button loading={busy} onClick={save} disabled={f.name.length < 2}>{submitLabel}</Button>
    </div>
  );
}

export function Billing({ onDone }) {
  const { data, loading, reload } = useApi('/admin/billing');
  const [cycle, setCycle] = useState('MONTHLY');
  const pay = usePay();
  const { run, busy } = useAction();
  const checkout = async (plan) => {
    const r = await run(() => api.post('/admin/billing/checkout', { planId: plan.id, billingCycle: cycle }));
    const status = await pay(r.data);
    if (status === 'PAID') { reload(); onDone?.(); }
  };
  if (loading || !data) return null;
  const s = data.subscription;
  return (
    <div className="space-y-6">
      {s && (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current plan</p><p className="text-xl font-extrabold">{s.plan.name} <StatusBadge status={s.status} /></p><p className="text-sm text-slate-500">{s.status === 'TRIALING' ? 'Trial ends' : 'Renews'} {fmtDate(s.endDate)} · {daysUntil(s.endDate)} days left</p></div>
          <div className="flex flex-col gap-2 text-sm">
            <div className="flex items-center gap-3"><span className="w-20 text-slate-500">Members</span><ProgressBar value={data.usage.members} max={s.plan.maxMembers || data.usage.members || 1} className="w-32" /><span>{data.usage.members}/{s.plan.maxMembers ?? '∞'}</span></div>
            <div className="flex items-center gap-3"><span className="w-20 text-slate-500">Trainers</span><ProgressBar value={data.usage.trainers} max={s.plan.maxTrainers || data.usage.trainers || 1} className="w-32" /><span>{data.usage.trainers}/{s.plan.maxTrainers ?? '∞'}</span></div>
            <div className="flex items-center gap-3"><span className="w-20 text-slate-500">Branches</span><ProgressBar value={data.usage.branches} max={s.plan.maxBranches || data.usage.branches || 1} className="w-32" /><span>{data.usage.branches}/{s.plan.maxBranches ?? '∞'}</span></div>
          </div>
          <Toggle checked={s.autoRenew} onChange={async (v) => { await run(() => api.post('/admin/billing/auto-renew', { autoRenew: v }), { success: v ? 'Auto-renew on' : 'Auto-renew off' }); reload(); }} label="Auto-renew" />
        </Card>
      )}
      <div className="flex items-center justify-between gap-3"><h3 className="font-bold">Choose a plan</h3><Tabs value={cycle} onChange={setCycle} tabs={[{ value: 'MONTHLY', label: 'Monthly' }, { value: 'YEARLY', label: 'Yearly (2 months free)' }]} /></div>
      {data.paymentMode === 'demo' && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">Razorpay isn't configured on this server – checkout runs in clearly-labelled demo mode.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {data.plans.map((p) => {
          const current = s?.planId === p.id && s.status === 'ACTIVE';
          return (
            <Card key={p.id} className={cn('flex flex-col p-5', p.code === 'PROFESSIONAL' && 'ring-2 ring-ink')}>
              <p className="font-bold">{p.name}</p><p className="text-sm text-slate-500">{p.description}</p>
              <p className="mt-4 text-3xl font-extrabold">{inr(cycle === 'YEARLY' ? p.yearlyPrice : p.monthlyPrice)}<span className="text-sm font-medium text-slate-400">/{cycle === 'YEARLY' ? 'yr' : 'mo'}</span></p>
              <ul className="mt-4 flex-1 space-y-1.5 text-sm text-slate-600">{[`${p.maxMembers ?? 'Unlimited'} members`, `${p.maxTrainers ?? 'Unlimited'} trainers`, `${p.maxBranches ?? 'Unlimited'} branches`, ...p.features.map(titleCase)].map((x) => <li key={x} className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600" />{x}</li>)}</ul>
              <Button className="mt-5" variant={current ? 'outline' : 'primary'} loading={busy} onClick={() => checkout(p)}>{current ? 'Renew / extend' : s?.status === 'ACTIVE' ? 'Switch to this plan' : 'Subscribe'}</Button>
            </Card>
          );
        })}
      </div>
      <DataTable rows={data.payments} toolbar={<h3 className="font-bold">Billing history</h3>} empty={<EmptyState title="No invoices yet" />} columns={[
        { key: 'description', header: 'Item' }, { key: 'amount', header: 'Amount', render: (p) => inr(p.amount) },
        { key: 'status', header: 'Status', render: (p) => <span className="flex gap-1.5"><StatusBadge status={p.status} />{p.isDemo && <DemoBadge />}</span> }, { key: 'date', header: 'Date', render: (p) => fmtDate(p.paidAt || p.createdAt) },
        { key: 'inv', header: '', render: (p) => p.invoice && <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadFile(`/payments/invoices/${p.invoice.id}/pdf`, `${p.invoice.number}.pdf`)}>Invoice</Button> },
      ]} />
    </div>
  );
}

export function Onboarding() {
  const { data, loading, reload } = useApi('/admin/onboarding');
  const { reloadUser } = useAuth();
  const { run, busy } = useAction();
  const navigate = useNavigate();
  if (loading || !data) return null;
  const idx = STEPS.findIndex(([k]) => k === data.step);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Set up your gym" subtitle="A few steps and your gym will be live on FITCORE." />
      <Card className="p-5">
        <ol className="grid gap-3 md:grid-cols-5">{STEPS.map(([k, l], i) => (
          <li key={k} className="flex items-center gap-3 md:flex-col md:text-center">
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold', i < idx ? 'bg-ink text-lime' : i === idx ? 'bg-lime text-ink ring-4 ring-lime/30' : 'bg-slate-100 text-slate-400')}>{i < idx ? <Check className="h-4 w-4" /> : i + 1}</span>
            <span className={cn('text-sm font-medium', i === idx ? 'text-ink' : 'text-slate-500')}>{l}</span>
          </li>
        ))}</ol>
      </Card>
      {data.step === 'CREATE_GYM' && <Card className="p-6"><GymProfileForm submitLabel="Create gym" onSaved={async () => { await reloadUser(); reload(); }} /></Card>}
      {data.step === 'SUBMIT' && (
        <Card className="space-y-5 p-6">
          {data.gym.status === 'REJECTED' && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"><b>Changes requested:</b> {data.gym.rejectionReason}</p>}
          <GymProfileForm initial={data.gym} onSaved={reload} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5"><p className="text-sm text-slate-500">Address, city and phone are required for verification.</p><Button variant="lime" icon={Send} loading={busy} onClick={async () => { await run(() => api.post('/admin/gym/submit'), { success: 'Submitted for verification' }); reload(); }}>Submit for verification</Button></div>
        </Card>
      )}
      {data.step === 'AWAITING_APPROVAL' && <Card><EmptyState icon={Clock} title="Verification in progress" body={`The FITCORE team is reviewing ${data.gym.name}. You'll get an email and a notification as soon as it's approved – usually within one business day.`} action={<Button variant="outline" icon={RefreshCw} onClick={reload}>Check status</Button>} /></Card>}
      {data.step === 'SUSPENDED' && <Card><EmptyState icon={Ban} title="Gym suspended" body="Your gym has been suspended. Please raise a support ticket." action={<Link to="/admin/support"><Button>Contact support</Button></Link>} /></Card>}
      {data.step === 'CHOOSE_PLAN' && <Card className="p-6"><Billing onDone={() => { reload(); navigate('/admin/dashboard'); }} /></Card>}
      {data.step === 'DONE' && <Card><EmptyState icon={Rocket} title="You're all set!" body="Your gym dashboard is active." action={<Link to="/admin/dashboard"><Button variant="lime">Open dashboard</Button></Link>} /></Card>}
    </div>
  );
}

// ───────── Dashboard ─────────
export function Dashboard() {
  const { data, loading, error, refetch } = useApi('/admin/dashboard');
  const { user } = useAuth();
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-6">
          <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`} subtitle={`${user.gym?.name} · ${data.plan.name} plan`} actions={<><Link to="/admin/members?add=1"><Button icon={UserPlus}>Add member</Button></Link><Link to="/admin/attendance"><Button variant="lime" icon={ClipboardCheck}>Check-in</Button></Link></>} />
          {data.stats.pendingTrainers > 0 && <Link to="/admin/trainers" className="flex items-center justify-between rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-200"><span><b>{data.stats.pendingTrainers}</b> trainer{data.stats.pendingTrainers > 1 ? 's are' : ' is'} waiting for your approval.</span><span className="font-semibold">Review →</span></Link>}
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard tone="dark" label="Revenue this month" value={data.stats.monthRevenue} format={inrCompact} icon={IndianRupee} />
            <StatCard label="Total members" value={data.stats.members} icon={Users} hint={`${data.stats.newMembers} new this month`} />
            <StatCard label="Active memberships" value={data.stats.activeMemberships} icon={UserCheck} />
            <StatCard label="Expired memberships" value={data.stats.expiredMemberships} icon={UserX} />
            <StatCard label="Today's check-ins" value={data.stats.todayAttendance} icon={ClipboardCheck} />
            <StatCard label="Classes today" value={data.stats.todayClasses} icon={CalendarDays} />
            <StatCard label="Renewals due (7d)" value={data.stats.renewalsDue} icon={RefreshCw} />
            <StatCard label="Pending payments" value={data.stats.pendingPayments} format={inrCompact} icon={Hourglass} hint={`${data.stats.pendingCount} unpaid checkouts`} />
          </Stagger>
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard className="lg:col-span-2" title="Membership revenue" subtitle="Last 12 months" data={data.revenueSeries} columns={[{ key: 'month', header: 'Month' }, { key: 'value', header: 'Revenue', format: inr }]}><TrendArea data={data.revenueSeries} name="Revenue" format={inr} axisFormat={inrCompact} /></ChartCard>
            <ChartCard title="Active plan mix" data={data.planMix} columns={[{ key: 'name', header: 'Plan' }, { key: 'value', header: 'Members' }]}><Donut data={data.planMix} /></ChartCard>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="Daily check-ins" subtitle="Last 14 days" data={data.attendanceSeries} columns={[{ key: 'label', header: 'Day' }, { key: 'value', header: 'Check-ins' }]}><Bars data={data.attendanceSeries} x="label" bars={[{ key: 'value', name: 'Check-ins' }]} /></ChartCard>
            <Card><CardHeader title="Today's classes" action={<Link to="/admin/classes" className="text-xs font-semibold text-slate-500 hover:text-ink">All →</Link>} />
              <ul className="space-y-2 p-4">{data.todayClasses.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No classes today</li>}{data.todayClasses.map((s) => <li key={s.id} className="flex items-center gap-3 rounded-xl bg-soft p-3"><span className="rounded-lg bg-ink px-2 py-1 text-xs font-bold text-lime">{fmtTime(s.startsAt)}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{s.class.name}</p><p className="text-xs text-slate-500">{s.class.trainer.user.name}</p></div><span className="text-xs font-semibold">{s.bookedCount}/{s.capacity}</span></li>)}</ul></Card>
            <Card><CardHeader title="New members" action={<Link to="/admin/members" className="text-xs font-semibold text-slate-500 hover:text-ink">All →</Link>} />
              <ul className="space-y-1 p-3">{data.recentMembers.map((m) => <li key={m.id} className="flex items-center gap-3 rounded-xl p-2 hover:bg-soft"><Avatar name={m.user.name} src={m.user.avatarUrl} size="sm" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{m.user.name}</p><p className="truncate text-xs text-slate-500">{m.user.email}</p></div><span className="text-xs text-slate-400">{timeAgo(m.joinedAt)}</span></li>)}</ul></Card>
          </div>
          {data.upcomingSessions.length > 0 && <Card><CardHeader title="Upcoming personal training" /><ul className="grid gap-2 p-4 md:grid-cols-2">{data.upcomingSessions.map((s) => <li key={s.id} className="flex items-center justify-between rounded-xl bg-soft p-3 text-sm"><span><b>{s.member.user.name}</b> with {s.trainer.user.name}</span><span className="text-slate-500">{fmtDateTime(s.startsAt)}</span></li>)}</ul></Card>}
        </div>
      )}
    </Async>
  );
}

// ───────── Members (+ CRM) ─────────
export function Members() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'members';
  return (
    <div>
      <PageHeader title="Members & CRM" subtitle="Manage members, memberships, leads and campaigns." />
      <Tabs className="mb-5" value={tab} onChange={(v) => setParams({ tab: v })} tabs={[{ value: 'members', label: 'Members' }, { value: 'leads', label: 'Leads' }, { value: 'campaigns', label: 'Campaigns' }]} />
      {tab === 'members' && <MemberList openAdd={params.get('add') === '1'} />}
      {tab === 'leads' && <Leads />}
      {tab === 'campaigns' && <Campaigns />}
    </div>
  );
}

function MemberList({ openAdd }) {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [trainerId, setTrainerId] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, loading, reload } = useApi('/admin/members', { status: status || undefined, q: dq || undefined, trainerId: trainerId || undefined, page });
  const trainers = useApi('/admin/trainers', { status: 'ACTIVE' });
  const [selected, setSelected] = useState(null);
  const [adding, setAdding] = useState(openAdd);
  return (
    <>
      <DataTable loading={loading} rows={data?.items || []} onRowClick={(m) => setSelected(m.id)} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        empty={<EmptyState icon={Users} title="No members found" body="Add your first member or adjust the filters." action={<Button icon={UserPlus} onClick={() => setAdding(true)}>Add member</Button>} />}
        toolbar={<>
          <div className="flex flex-wrap gap-2"><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'expiring', label: 'Expiring' }, { value: 'frozen', label: 'Frozen' }, { value: 'inactive', label: 'Inactive' }]} /></div>
          <div className="flex flex-wrap gap-2"><Select value={trainerId} onChange={(e) => setTrainerId(e.target.value)} placeholder="All trainers" options={(trainers.data || []).map((t) => ({ value: t.id, label: t.user.name }))} className="w-40" /><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Name, email, phone" className="w-56" /><Button variant="outline" icon={Download} onClick={() => downloadFile('/admin/members/export.csv', 'members.csv')}>Export</Button><Button icon={UserPlus} onClick={() => setAdding(true)}>Add</Button></div>
        </>}
        columns={[
          { key: 'name', header: 'Member', render: (m) => <div className="flex items-center gap-3"><Avatar name={m.user.name} src={m.user.avatarUrl} size="sm" /><div><p className="font-semibold text-ink">{m.user.name}</p><p className="text-xs text-slate-500">{m.user.email}</p></div></div> },
          { key: 'plan', header: 'Membership', render: (m) => { const s = m.subscriptions[0]; return s ? <div><p className="text-sm">{s.plan.name}</p><p className="text-xs text-slate-500">ends {fmtDate(s.endDate)}</p></div> : <span className="text-slate-400">None</span>; } },
          { key: 'status', header: 'Status', render: (m) => { const s = m.subscriptions[0]; const st = !s ? 'INACTIVE' : s.status === 'ACTIVE' && new Date(s.endDate) < new Date() ? 'EXPIRED' : s.status; return <StatusBadge status={st} />; } },
          { key: 'trainer', header: 'Trainer', render: (m) => m.trainer?.user.name || '—', hideOnMobile: true },
          { key: 'points', header: 'Points', render: (m) => m.points, hideOnMobile: true },
          { key: 'joined', header: 'Joined', render: (m) => fmtDate(m.joinedAt), hideOnMobile: true },
        ]} />
      <AddMember open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} trainers={trainers.data || []} />
      <MemberDrawer id={selected} onClose={() => setSelected(null)} onChanged={reload} trainers={trainers.data || []} />
    </>
  );
}

function AddMember({ open, onClose, onDone, trainers }) {
  const plans = useApi(open ? '/admin/membership-plans' : null);
  const branches = useApi(open ? '/admin/branches' : null);
  const [f, setF] = useState({ name: '', email: '', phone: '', gender: '', goal: '', branchId: '', trainerId: '', planId: '', paymentMethod: 'CASH' });
  const [result, setResult] = useState(null);
  const { run, busy } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ''));
    const r = await run(() => api.post('/admin/members', body), { success: 'Member added' });
    setResult(r.data);
  };
  const close = () => { setResult(null); setF({ name: '', email: '', phone: '', gender: '', goal: '', branchId: '', trainerId: '', planId: '', paymentMethod: 'CASH' }); result ? onDone() : onClose(); };
  return (
    <Modal open={open} onClose={close} title="Add member" subtitle="They'll get a welcome message with a link to set their password." size="lg" footer={result ? <Button onClick={close}>Done</Button> : <Button loading={busy} onClick={submit} disabled={!f.name || !f.email}>Add member</Button>}>
      {result ? (
        <div className="space-y-3 text-sm"><p className="flex items-center gap-2 font-semibold text-emerald-700"><CheckCircle2 className="h-5 w-5" />Member created{result.subscription && ` with ${result.subscription.plan.name}`}.</p>{result.setupUrl && <div className="rounded-xl bg-soft p-3"><p className="text-xs text-slate-500">Account setup link (shown because email isn't configured in this environment):</p><p className="mt-1 break-all font-mono text-xs">{result.setupUrl}</p></div>}</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Full name *"><Input value={f.name} onChange={set('name')} /></Field>
          <Field label="Email *"><Input type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Gender"><Select value={f.gender} onChange={set('gender')} placeholder="Select" options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }, { value: 'O', label: 'Other' }]} /></Field>
          <Field label="Goal" className="md:col-span-2"><Input value={f.goal} onChange={set('goal')} placeholder="e.g. Lose 5 kg, build strength" /></Field>
          <Field label="Branch"><Select value={f.branchId} onChange={set('branchId')} placeholder="Main branch" options={(branches.data || []).map((b) => ({ value: b.id, label: b.name }))} /></Field>
          <Field label="Assign trainer"><Select value={f.trainerId} onChange={set('trainerId')} placeholder="No trainer" options={trainers.map((t) => ({ value: t.id, label: t.user.name }))} /></Field>
          <Field label="Membership plan"><Select value={f.planId} onChange={set('planId')} placeholder="Assign later" options={(plans.data || []).filter((p) => p.isActive).map((p) => ({ value: p.id, label: `${p.name} · ${inr(p.price)}` }))} /></Field>
          {f.planId && <Field label="Paid at front desk via"><Select value={f.paymentMethod} onChange={set('paymentMethod')} options={[{ value: 'CASH', label: 'Cash' }, { value: 'UPI_OFFLINE', label: 'UPI (offline)' }, { value: 'CARD_OFFLINE', label: 'Card (POS)' }]} /></Field>}
        </div>
      )}
    </Modal>
  );
}

function MemberDrawer({ id, onClose, onChanged, trainers }) {
  const { data: m, loading, reload } = useApi(id ? `/admin/members/${id}` : null);
  const plans = useApi(id ? '/admin/membership-plans' : null);
  const { run, busy } = useAction();
  const [assign, setAssign] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const refresh = () => { reload(); onChanged(); };
  const subAction = async (subId, action) => { await run(() => api.post(`/admin/subscriptions/${subId}/${action}`), { success: `Membership ${action === 'unfreeze' ? 'resumed' : `${action}d`.replace('ed', 'ed')}` }); setConfirm(null); refresh(); };
  return (
    <Drawer open={Boolean(id)} onClose={onClose} title="Member profile">
      {loading || !m ? <p className="text-sm text-slate-500">Loading…</p> : (
        <div className="space-y-5">
          <Card className="flex flex-wrap items-center gap-4 p-5">
            <Avatar name={m.user.name} src={m.user.avatarUrl} size="lg" />
            <div className="flex-1"><p className="text-lg font-bold">{m.user.name}</p><p className="text-sm text-slate-500">{m.user.email}{m.user.phone && ` · ${m.user.phone}`}</p><p className="text-xs text-slate-400">Member since {fmtDate(m.joinedAt)} · {m.points} pts · {m.currentStreak > 0 ? `🔥 ${m.currentStreak}-day streak` : m.longestStreak > 0 ? `best streak ${m.longestStreak} days` : 'no streak yet'}</p></div>
            <StatusBadge status={m.user.status} />
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Assigned trainer"><Select value={m.trainerId || ''} onChange={async (e) => { await run(() => api.patch(`/admin/members/${m.id}`, { trainerId: e.target.value || null }), { success: 'Trainer updated' }); refresh(); }} placeholder="No trainer" options={trainers.map((t) => ({ value: t.id, label: t.user.name }))} /></Field>
            <Field label="Goal"><Input defaultValue={m.goal || ''} onBlur={async (e) => { if (e.target.value !== (m.goal || '')) { await run(() => api.patch(`/admin/members/${m.id}`, { goal: e.target.value }), { success: 'Saved' }); } }} /></Field>
          </div>
          <Card className="p-5">
            <div className="flex items-center justify-between"><p className="font-bold">Memberships</p><Button size="sm" icon={Plus} onClick={() => setAssign({ planId: plans.data?.find((p) => p.isActive)?.id, paymentMethod: 'CASH' })}>Assign / renew</Button></div>
            <ul className="mt-3 space-y-2">{m.subscriptions.length === 0 && <li className="text-sm text-slate-500">No memberships yet.</li>}{m.subscriptions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-3 text-sm">
                <span><b>{s.plan.name}</b> · {fmtDate(s.startDate)} → {fmtDate(s.endDate)}{s.frozenDays > 0 && ` · frozen ${s.frozenDays}d`}{s.plan.sessionLimit && ` · ${s.sessionsUsed}/${s.plan.sessionLimit} sessions`}</span>
                <span className="flex items-center gap-1.5"><StatusBadge status={s.status} />
                  {s.status === 'ACTIVE' && <Button size="sm" variant="ghost" icon={Snowflake} onClick={() => subAction(s.id, 'freeze')}>Freeze</Button>}
                  {s.status === 'FROZEN' && <Button size="sm" variant="ghost" icon={Play} onClick={() => subAction(s.id, 'unfreeze')}>Unfreeze</Button>}
                  {['ACTIVE', 'FROZEN', 'PENDING'].includes(s.status) && <Button size="sm" variant="ghost" className="!text-rose-600" icon={Ban} onClick={() => setConfirm(s)}>Cancel</Button>}
                </span>
              </li>
            ))}</ul>
          </Card>
          <Card className="p-5"><p className="font-bold">Payments</p><ul className="mt-3 divide-y divide-slate-100 text-sm">{m.payments.map((p) => <li key={p.id} className="flex items-center justify-between py-2"><span>{p.description} · {fmtDate(p.paidAt || p.createdAt)}</span><span className="flex items-center gap-2"><b>{inr(p.amount)}</b><StatusBadge status={p.status} />{p.isDemo && <DemoBadge />}{p.invoice && <button aria-label="Download invoice" onClick={() => downloadFile(`/payments/invoices/${p.invoice.id}/pdf`, `${p.invoice.number}.pdf`)} className="text-slate-400 hover:text-ink"><Download className="h-4 w-4" /></button>}</span></li>)}{m.payments.length === 0 && <li className="py-2 text-slate-500">No payments.</li>}</ul></Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5"><p className="font-bold">Recent attendance</p><p className="mt-1 text-sm text-slate-500">{m.attendance.length} check-ins recorded recently</p><div className="mt-3 flex flex-wrap gap-1">{m.attendance.slice(0, 30).map((a) => <span key={a.id} title={fmtDateTime(a.checkInAt)} className="h-3 w-3 rounded-sm bg-ink" />)}</div></Card>
            <Card className="p-5"><p className="font-bold">Latest measurements</p>{m.measurements[0] ? <p className="mt-2 text-sm">{m.measurements[0].weightKg} kg · BMI {m.measurements[0].bmi ?? '—'} · {m.measurements[0].bodyFatPct ?? '—'}% fat<br /><span className="text-xs text-slate-400">{fmtDate(m.measurements[0].date)}</span></p> : <p className="mt-2 text-sm text-slate-500">None recorded</p>}<div className="mt-3 flex flex-wrap gap-1">{m.achievements.map((a) => <Badge key={a.achievementId} tone="lime">{a.achievement.name}</Badge>)}</div></Card>
          </div>
          <div className="flex justify-between">
            <Button variant="outline" onClick={async () => { await run(() => api.patch(`/admin/members/${m.id}`, { status: m.user.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED' }), { success: 'Account updated' }); refresh(); }}>{m.user.status === 'BLOCKED' ? 'Unblock account' : 'Block account'}</Button>
            <Link to={`/admin/messages?with=${m.user.id}`}><Button variant="ghost" icon={Mail}>Message</Button></Link>
          </div>
        </div>
      )}
      <Modal open={Boolean(assign)} onClose={() => setAssign(null)} title="Assign membership" size="sm" footer={<Button loading={busy} onClick={async () => { await run(() => api.post(`/admin/members/${m.id}/subscriptions`, assign), { success: 'Membership assigned & invoice generated' }); setAssign(null); refresh(); }}>Confirm payment received</Button>}>
        {assign && <div className="space-y-4"><Field label="Plan" hint="If the member has an active plan, the new one starts when it ends."><Select value={assign.planId} onChange={(e) => setAssign({ ...assign, planId: e.target.value })} options={(plans.data || []).filter((p) => p.isActive).map((p) => ({ value: p.id, label: `${p.name} · ${inr(p.price)} · ${p.durationDays}d` }))} /></Field><Field label="Payment received via"><Select value={assign.paymentMethod} onChange={(e) => setAssign({ ...assign, paymentMethod: e.target.value })} options={[{ value: 'CASH', label: 'Cash' }, { value: 'UPI_OFFLINE', label: 'UPI (offline)' }, { value: 'CARD_OFFLINE', label: 'Card (POS)' }]} /></Field></div>}
      </Modal>
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} danger title="Cancel membership?" body="The member loses access immediately. Issue any refund from Payments." confirmLabel="Cancel membership" busy={busy} onConfirm={() => subAction(confirm.id, 'cancel')} />
    </Drawer>
  );
}

function Leads() {
  const { data, loading, error, reload } = useApi('/admin/leads');
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  if (error?.code === 'FEATURE_LOCKED') return <Card><EmptyState title="CRM is a Professional feature" body={error.message} action={<Link to="/admin/settings?tab=billing"><Button>Upgrade plan</Button></Link>} /></Card>;
  const save = async () => {
    const { id, gymId, createdAt, updatedAt, convertedAt, ...body } = edit;
    const clean = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v === '' ? null : v]));
    await run(() => (id ? api.put(`/admin/leads/${id}`, clean) : api.post('/admin/leads', clean)), { success: 'Lead saved' });
    setEdit(null); reload();
  };
  const funnel = ['NEW', 'CONTACTED', 'TRIAL', 'CONVERTED', 'LOST'].map((s) => ({ s, n: data?.funnel.find((f) => f.status === s)?._count || 0 }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {funnel.map(({ s, n }) => <Card key={s} className="p-4"><p className="text-xs text-slate-500">{titleCase(s)}</p><p className="text-2xl font-extrabold">{n}</p></Card>)}
        <Card className="bg-ink p-4 text-white"><p className="text-xs text-white/60">Conversion</p><p className="text-2xl font-extrabold text-lime">{data?.conversionRate ?? 0}%</p></Card>
      </div>
      <DataTable loading={loading} rows={data?.items || []} onRowClick={(l) => setEdit({ ...l, followUpAt: l.followUpAt?.slice(0, 16) || '', trialDate: l.trialDate?.slice(0, 10) || '', email: l.email || '', phone: l.phone || '', notes: l.notes || '', interest: l.interest || '', source: l.source || '' })}
        toolbar={<><p className="font-bold">Leads & trial registrations</p><Button icon={Plus} onClick={() => setEdit({ name: '', email: '', phone: '', source: 'Walk-in', interest: '', status: 'NEW', trialDate: '', followUpAt: '', notes: '' })}>Add lead</Button></>}
        columns={[
          { key: 'name', header: 'Lead', render: (l) => <div><p className="font-semibold text-ink">{l.name}</p><p className="text-xs text-slate-500">{l.phone || l.email}</p></div> },
          { key: 'source', header: 'Source' }, { key: 'interest', header: 'Interest', hideOnMobile: true },
          { key: 'status', header: 'Status', render: (l) => <StatusBadge status={l.status} /> },
          { key: 'followUpAt', header: 'Follow-up', render: (l) => (l.followUpAt ? fmtDateTime(l.followUpAt) : '—') },
          { key: 'trial', header: 'Trial class', render: (l) => (l.trialDate ? fmtDate(l.trialDate) : '—'), hideOnMobile: true },
        ]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit lead' : 'New lead'} footer={<>{edit?.id && <Button variant="danger" icon={Trash2} onClick={async () => { await run(() => api.delete(`/admin/leads/${edit.id}`), { success: 'Lead deleted' }); setEdit(null); reload(); }}>Delete</Button>}<Button loading={busy} onClick={save}>Save</Button></>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Status"><Select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })} options={['NEW', 'CONTACTED', 'TRIAL', 'CONVERTED', 'LOST']} /></Field>
          <Field label="Phone"><Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          <Field label="Email"><Input value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
          <Field label="Source"><Select value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} options={['Walk-in', 'Website', 'Instagram', 'Google', 'Referral', 'Other']} /></Field>
          <Field label="Interested in"><Input value={edit.interest} onChange={(e) => setEdit({ ...edit, interest: e.target.value })} /></Field>
          <Field label="Trial class date"><Input type="date" value={edit.trialDate} onChange={(e) => setEdit({ ...edit, trialDate: e.target.value })} /></Field>
          <Field label="Follow-up reminder"><Input type="datetime-local" value={edit.followUpAt} onChange={(e) => setEdit({ ...edit, followUpAt: e.target.value })} /></Field>
          <Field label="Notes" className="md:col-span-2"><Textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  );
}

function Campaigns() {
  const { data, loading, error, reload } = useApi('/admin/campaigns');
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  if (error?.code === 'FEATURE_LOCKED') return <Card><EmptyState icon={Megaphone} title="Campaigns are a Professional feature" body={error.message} action={<Link to="/admin/settings?tab=billing"><Button>Upgrade plan</Button></Link>} /></Card>;
  return (
    <>
      <DataTable loading={loading} rows={data || []} toolbar={<><p className="font-bold">Promotional & renewal campaigns</p><Button icon={Plus} onClick={() => setEdit({ name: '', channel: 'WHATSAPP', audience: 'EXPIRING', subject: '', message: '', scheduledAt: '' })}>New campaign</Button></>}
        columns={[
          { key: 'name', header: 'Campaign', render: (c) => <div><p className="font-semibold text-ink">{c.name}</p><p className="line-clamp-1 max-w-xs text-xs text-slate-500">{c.message}</p></div> },
          { key: 'channel', header: 'Channel', render: (c) => <Badge tone="blue">{titleCase(c.channel)}</Badge> },
          { key: 'audience', header: 'Audience', render: (c) => titleCase(c.audience) },
          { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
          { key: 'sent', header: 'Sent', render: (c) => (c.sentAt ? `${c.sentCount} · ${timeAgo(c.sentAt)}` : c.scheduledAt ? `Scheduled ${fmtDateTime(c.scheduledAt)}` : '—') },
          { key: 'a', header: '', render: (c) => c.status !== 'SENT' && <div className="flex justify-end gap-1"><Button size="sm" icon={Send} loading={busy} onClick={async () => { await run(() => api.post(`/admin/campaigns/${c.id}/send`), { success: (r) => `Sent to ${r.data.sent} members` }); reload(); }}>Send now</Button><Button size="sm" variant="ghost" icon={Trash2} aria-label="Delete" onClick={async () => { await run(() => api.delete(`/admin/campaigns/${c.id}`)); reload(); }} /></div> },
        ]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title="New campaign" footer={<Button loading={busy} onClick={async () => { await run(() => api.post('/admin/campaigns', { ...edit, scheduledAt: edit.scheduledAt || null }), { success: 'Campaign saved' }); setEdit(null); reload(); }} disabled={!edit?.name || (edit?.message || '').length < 5}>Save campaign</Button>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" className="md:col-span-2"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Channel" hint="Email/SMS/WhatsApp send only when configured; in-app always works."><Select value={edit.channel} onChange={(e) => setEdit({ ...edit, channel: e.target.value })} options={['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP']} /></Field>
          <Field label="Audience"><Select value={edit.audience} onChange={(e) => setEdit({ ...edit, audience: e.target.value })} options={[{ value: 'ALL_MEMBERS', label: 'All members' }, { value: 'EXPIRING', label: 'Expiring in 14 days' }, { value: 'EXPIRED', label: 'Expired members' }, { value: 'INACTIVE', label: 'Inactive 14+ days' }]} /></Field>
          <Field label="Subject" className="md:col-span-2"><Input value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /></Field>
          <Field label="Message" className="md:col-span-2"><Textarea rows={4} value={edit.message} onChange={(e) => setEdit({ ...edit, message: e.target.value })} /></Field>
          <Field label="Schedule (optional)"><Input type="datetime-local" value={edit.scheduledAt} onChange={(e) => setEdit({ ...edit, scheduledAt: e.target.value })} /></Field>
        </div>}
      </Modal>
    </>
  );
}

// ───────── Trainers (Workflow 2) ─────────
export function Trainers() {
  const { data, loading, reload } = useApi('/admin/trainers');
  const leaves = useApi('/admin/leaves');
  const specs = useApi('/specializations');
  const branches = useApi('/admin/branches');
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState({ name: '', email: '', phone: '', branchId: '', specializationIds: [], monthlySalary: '', commissionPct: '', sessionFee: '' });
  const [inviteResult, setInviteResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const { run, busy } = useAction();
  const sendInvite = async () => {
    const r = await run(() => api.post('/admin/trainers/invite', { ...invite, branchId: invite.branchId || null, monthlySalary: toPaise(invite.monthlySalary), commissionPct: Number(invite.commissionPct || 0), sessionFee: toPaise(invite.sessionFee) }), { success: 'Invitation sent' });
    setInviteResult(r.data); reload();
  };
  const pendingLeaves = (leaves.data || []).filter((l) => l.status === 'PENDING');
  return (
    <div className="space-y-5">
      <PageHeader title="Trainers" subtitle="Invite, approve and manage your coaching team." actions={<Button icon={UserPlus} onClick={() => setInviting(true)}>Invite trainer</Button>} />
      {pendingLeaves.length > 0 && <Card className="p-5"><p className="font-bold">Leave requests</p><ul className="mt-3 space-y-2">{pendingLeaves.map((l) => <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-3 text-sm"><span><b>{l.trainer.user.name}</b> · {fmtDate(l.startDate)} – {fmtDate(l.endDate)}{l.reason && ` · ${l.reason}`}</span><span className="flex gap-2"><Button size="sm" onClick={async () => { await run(() => api.patch(`/admin/leaves/${l.id}`, { status: 'APPROVED' }), { success: 'Leave approved' }); leaves.reload(); }}>Approve</Button><Button size="sm" variant="outline" onClick={async () => { await run(() => api.patch(`/admin/leaves/${l.id}`, { status: 'REJECTED' }), { success: 'Leave rejected' }); leaves.reload(); }}>Reject</Button></span></li>)}</ul></Card>}
      {loading ? null : data?.length === 0 ? <Card><EmptyState icon={Dumbbell} title="No trainers yet" body="Invite your first coach – they'll set up their own profile." action={<Button onClick={() => setInviting(true)}>Invite trainer</Button>} /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.map((t) => (
            <Card key={t.id} hover className="cursor-pointer p-5" onClick={() => setSelected(t.id)}>
              <div className="flex items-start gap-3"><Avatar name={t.user.name} src={t.user.avatarUrl} size="lg" /><div className="min-w-0 flex-1"><p className="truncate font-bold">{t.user.name}</p><p className="truncate text-sm text-slate-500">{t.headline || t.user.email}</p><p className="text-xs text-slate-400">{t.branch?.name || 'No branch'}</p></div><StatusBadge status={t.status} /></div>
              <div className="mt-3 flex flex-wrap gap-1">{t.specializations.slice(0, 4).map((s) => <Badge key={s.id}>{s.name}</Badge>)}</div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-sm"><div><p className="font-bold">{t._count.members}</p><p className="text-xs text-slate-500">Clients</p></div><div><p className="font-bold">{t._count.classes}</p><p className="text-xs text-slate-500">Classes</p></div><div><p className="font-bold">★ {t.rating}</p><p className="text-xs text-slate-500">{t.reviewCount} reviews</p></div></div>
              {t.status === 'PENDING_APPROVAL' && <Button className="mt-4 w-full" variant="lime" icon={CheckCircle2} loading={busy} onClick={async (e) => { e.stopPropagation(); await run(() => api.post(`/admin/trainers/${t.id}/approve`), { success: `${t.user.name} approved` }); reload(); }}>Approve trainer</Button>}
            </Card>
          ))}
        </div>
      )}
      <Modal open={inviting} onClose={() => { setInviting(false); setInviteResult(null); }} title="Invite a trainer" size="lg" footer={inviteResult ? <Button onClick={() => { setInviting(false); setInviteResult(null); setInvite({ name: '', email: '', phone: '', branchId: '', specializationIds: [], monthlySalary: '', commissionPct: '', sessionFee: '' }); }}>Done</Button> : <Button icon={Mail} loading={busy} onClick={sendInvite} disabled={!invite.name || !invite.email}>Send invitation</Button>}>
        {inviteResult ? (
          <div className="space-y-3 text-sm"><p className="flex items-center gap-2 font-semibold text-emerald-700"><CheckCircle2 className="h-5 w-5" />Invitation created.</p>{!inviteResult.emailSent && inviteResult.inviteUrl && <div className="rounded-xl bg-soft p-3"><p className="text-xs text-slate-500">Email isn't configured here – share this invite link directly:</p><div className="mt-1 flex gap-2"><p className="flex-1 break-all font-mono text-xs">{inviteResult.inviteUrl}</p><Button size="sm" variant="outline" icon={Copy} onClick={() => navigator.clipboard.writeText(inviteResult.inviteUrl)}>Copy</Button></div></div>}</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Full name *"><Input value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} /></Field>
            <Field label="Email *"><Input type="email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} /></Field>
            <Field label="Phone"><Input value={invite.phone} onChange={(e) => setInvite({ ...invite, phone: e.target.value })} /></Field>
            <Field label="Branch"><Select value={invite.branchId} onChange={(e) => setInvite({ ...invite, branchId: e.target.value })} placeholder="Main branch" options={(branches.data || []).map((b) => ({ value: b.id, label: b.name }))} /></Field>
            <Field label="Monthly salary (₹)"><Input type="number" value={invite.monthlySalary} onChange={(e) => setInvite({ ...invite, monthlySalary: e.target.value })} /></Field>
            <Field label="PT commission (%)"><Input type="number" value={invite.commissionPct} onChange={(e) => setInvite({ ...invite, commissionPct: e.target.value })} /></Field>
            <Field label="PT session fee (₹)"><Input type="number" value={invite.sessionFee} onChange={(e) => setInvite({ ...invite, sessionFee: e.target.value })} /></Field>
            <Field label="Specialisations" className="md:col-span-2"><ChipSelect options={(specs.data || []).map((s) => ({ value: s.id, label: s.name }))} value={invite.specializationIds} onChange={(v) => setInvite({ ...invite, specializationIds: v })} /></Field>
          </div>
        )}
      </Modal>
      <TrainerDrawer id={selected} onClose={() => setSelected(null)} onChanged={reload} specs={specs.data || []} branches={branches.data || []} />
    </div>
  );
}

function TrainerDrawer({ id, onClose, onChanged, specs, branches }) {
  const { data: t, loading, reload } = useApi(id ? `/admin/trainers/${id}` : null);
  const [edit, setEdit] = useState(null);
  const [slots, setSlots] = useState(null);
  const { run, busy } = useAction();
  if (!id) return null;
  const e = edit || (t && { branchId: t.branchId || '', specializationIds: t.specializations.map((s) => s.id), monthlySalary: fromPaise(t.monthlySalary), commissionPct: t.commissionPct, sessionFee: fromPaise(t.sessionFee), status: t.status });
  const av = slots || t?.availability || [];
  return (
    <Drawer open={Boolean(id)} onClose={() => { setEdit(null); setSlots(null); onClose(); }} title={t?.user.name || 'Trainer'}>
      {loading || !t ? <p className="text-sm text-slate-500">Loading…</p> : (
        <div className="space-y-5">
          <Card className="flex items-center gap-4 p-5"><Avatar name={t.user.name} src={t.user.avatarUrl} size="lg" /><div className="flex-1"><p className="text-lg font-bold">{t.user.name}</p><p className="text-sm text-slate-500">{t.user.email}</p><p className="text-xs text-slate-400">{t.experienceYears} yrs experience · {t.certifications.join(', ')}</p></div><StatusBadge status={t.status} /></Card>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Clients', t.performance.members], ['PT sessions done', t.performance.completedSessions], ['Classes held', t.performance.classesHeld], ['Rating', `★ ${t.rating}`]].map(([l, v]) => <Card key={l} className="p-4"><p className="text-xs text-slate-500">{l}</p><p className="text-xl font-extrabold">{v}</p></Card>)}</div>
          <Card className="space-y-4 p-5">
            <p className="font-bold">Assignment & compensation</p>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Branch"><Select value={e.branchId} onChange={(x) => setEdit({ ...e, branchId: x.target.value })} placeholder="None" options={branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
              <Field label="Status"><Select value={e.status} onChange={(x) => setEdit({ ...e, status: x.target.value })} options={['ACTIVE', 'INACTIVE', ...(['ACTIVE', 'INACTIVE'].includes(t.status) ? [] : [t.status])]} disabled={!['ACTIVE', 'INACTIVE'].includes(t.status)} /></Field>
              <Field label="Monthly salary (₹)"><Input type="number" value={e.monthlySalary} onChange={(x) => setEdit({ ...e, monthlySalary: x.target.value })} /></Field>
              <Field label="Commission on PT (%)"><Input type="number" value={e.commissionPct} onChange={(x) => setEdit({ ...e, commissionPct: x.target.value })} /></Field>
              <Field label="PT session fee (₹)"><Input type="number" value={e.sessionFee} onChange={(x) => setEdit({ ...e, sessionFee: x.target.value })} /></Field>
            </div>
            <Field label="Specialisations"><ChipSelect options={specs.map((s) => ({ value: s.id, label: s.name }))} value={e.specializationIds} onChange={(v) => setEdit({ ...e, specializationIds: v })} /></Field>
            <Button loading={busy} disabled={!edit} onClick={async () => { await run(() => api.patch(`/admin/trainers/${t.id}`, { branchId: e.branchId || null, specializationIds: e.specializationIds, monthlySalary: toPaise(e.monthlySalary), commissionPct: Number(e.commissionPct), sessionFee: toPaise(e.sessionFee), ...(['ACTIVE', 'INACTIVE'].includes(t.status) ? { status: e.status } : {}) }), { success: 'Trainer updated' }); setEdit(null); reload(); onChanged(); }}>Save changes</Button>
          </Card>
          <Card className="p-5">
            <div className="flex items-center justify-between"><p className="font-bold">Weekly availability</p><Button size="sm" variant="outline" icon={Plus} onClick={() => setSlots([...av, { dayOfWeek: 1, startTime: '09:00', endTime: '13:00' }])}>Add slot</Button></div>
            <div className="mt-3 space-y-2">{av.map((s, i) => <div key={i} className="flex flex-wrap items-center gap-2"><Select value={s.dayOfWeek} onChange={(x) => setSlots(av.map((y, j) => (j === i ? { ...y, dayOfWeek: Number(x.target.value) } : y)))} options={DAYS.map((d, k) => ({ value: k, label: d }))} className="w-24" /><Input type="time" value={s.startTime} onChange={(x) => setSlots(av.map((y, j) => (j === i ? { ...y, startTime: x.target.value } : y)))} className="w-32" /><span>–</span><Input type="time" value={s.endTime} onChange={(x) => setSlots(av.map((y, j) => (j === i ? { ...y, endTime: x.target.value } : y)))} className="w-32" /><button onClick={() => setSlots(av.filter((_, j) => j !== i))} className="text-slate-400 hover:text-rose-600" aria-label="Remove slot"><Trash2 className="h-4 w-4" /></button></div>)}{av.length === 0 && <p className="text-sm text-slate-500">No availability set.</p>}</div>
            {slots && <Button className="mt-3" loading={busy} onClick={async () => { await run(() => api.put(`/admin/trainers/${t.id}/availability`, { slots: av.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })) }), { success: 'Availability saved' }); setSlots(null); reload(); }}>Save availability</Button>}
          </Card>
          <Card className="p-5"><p className="font-bold">Upcoming schedule</p><ul className="mt-3 space-y-1.5 text-sm">{t.upcoming.map((s) => <li key={s.id} className="flex justify-between"><span>{s.class.name}</span><span className="text-slate-500">{fmtDateTime(s.startsAt)} · {s.bookedCount}/{s.capacity}</span></li>)}{t.upcoming.length === 0 && <li className="text-slate-500">Nothing scheduled.</li>}</ul></Card>
          <Card className="p-5"><p className="font-bold">Assigned members ({t.members.length})</p><div className="mt-3 flex flex-wrap gap-2">{t.members.map((m) => <Badge key={m.id}>{m.user.name}</Badge>)}</div></Card>
          <Card className="p-5"><p className="font-bold">Ratings & feedback</p><ul className="mt-3 space-y-2">{t.reviews.map((r) => <li key={r.id} className="rounded-xl bg-soft p-3 text-sm"><p className="font-semibold">{'★'.repeat(r.rating)} <span className="font-normal text-slate-500">· {r.author.name}</span></p><p>{r.comment}</p></li>)}{t.reviews.length === 0 && <li className="text-sm text-slate-500">No reviews yet.</li>}</ul></Card>
          <Card className="p-5"><p className="font-bold">Salary history</p><ul className="mt-3 divide-y divide-slate-100 text-sm">{t.payouts.map((p) => <li key={p.id} className="flex justify-between py-2"><span>{p.period}</span><span>{inr(p.total)} <StatusBadge status={p.status} /></span></li>)}{t.payouts.length === 0 && <li className="py-2 text-slate-500">No payouts yet.</li>}</ul></Card>
        </div>
      )}
    </Drawer>
  );
}
