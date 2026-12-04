import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { CalendarDays, Plus, Pencil, Trash2, Download, IndianRupee, RotateCcw, Hourglass, TrendingUp, ScanLine, CheckCircle2, MapPin, Star, Wrench, Trophy, Megaphone, LifeBuoy, FileSpreadsheet, Wallet, Ticket, Send, Users, Percent } from 'lucide-react';
import { api, downloadFile } from '../../lib/api';
import { useApi, useAction, useDebounce } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { inr, inrCompact, fmtDate, fmtDateTime, fmtTime, fmtDay, timeAgo, titleCase, toPaise, fromPaise, DAYS, isoDate, toLocalInput, methodLabel } from '../../lib/format';
import { Async, Avatar, Badge, Button, Card, CardHeader, ChipSelect, ConfirmDialog, DemoBadge, EmptyState, Field, Input, Modal, PageHeader, SearchInput, Select, Stagger, StatCard, StatusBadge, Tabs, Textarea, Toggle, Stars, cn } from '../../components/ui';
import DataTable from '../../components/ui/DataTable';
import { ChartCard, TrendArea, Bars, Donut } from '../../components/ui/Charts';
import { MediaInput, SupportPage, TicketCard } from '../../components/shared/Shared';
import { GymProfileForm, Billing } from './AdminCore';

// ───────── Shared class form (admin + trainer) ─────────
export const CATEGORIES = ['HIIT', 'Strength Training', 'Weight Training', 'Yoga', 'Pilates', 'Zumba', 'Cardio', 'CrossFit', 'Boxing', 'Functional Training', 'Weight Loss', 'Martial Arts', 'Bodybuilding'];
export const blankClass = { name: '', category: 'HIIT', description: '', coverUrl: '', videoUrl: '', durationMin: 60, difficulty: 'BEGINNER', maxParticipants: 20, fee: 0, equipment: [], instructions: '', cancellationPolicy: 'Free cancellation up to 2 hours before class.', cancelCutoffHours: 2, location: '', branchId: '', requiresApproval: false, recurrence: 'WEEKLY', startTime: '06:00', endTime: '07:00', daysOfWeek: [1, 3, 5], date: isoDate(), isActive: true };

export function ClassForm({ value, onChange, trainers, branches }) {
  const v = value; const set = (k) => (e) => onChange({ ...v, [k]: e?.target ? (e.target.type === 'number' ? e.target.value : e.target.value) : e });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field label="Class name *"><Input value={v.name} onChange={set('name')} placeholder="Morning HIIT" /></Field>
      <Field label="Category"><Select value={v.category} onChange={set('category')} options={CATEGORIES.map((c) => ({ value: c, label: c }))} /></Field>
      {trainers && <Field label="Trainer *"><Select value={v.trainerId || ''} onChange={set('trainerId')} placeholder="Select trainer" options={trainers.map((t) => ({ value: t.id, label: t.user.name }))} /></Field>}
      <Field label="Branch"><Select value={v.branchId || ''} onChange={set('branchId')} placeholder="Main branch" options={(branches || []).map((b) => ({ value: b.id, label: b.name }))} /></Field>
      <Field label="Description" className="md:col-span-2"><Textarea value={v.description || ''} onChange={set('description')} /></Field>
      <Field label="Schedule"><Select value={v.recurrence} onChange={set('recurrence')} options={[{ value: 'NONE', label: 'One-off' }, { value: 'DAILY', label: 'Daily' }, { value: 'WEEKLY', label: 'Weekly' }, { value: 'MONTHLY', label: 'Monthly' }]} /></Field>
      {v.recurrence !== 'WEEKLY' && v.recurrence !== 'DAILY' ? <Field label={v.recurrence === 'MONTHLY' ? 'First date (repeats monthly)' : 'Date'}><Input type="date" value={v.date || ''} onChange={set('date')} /></Field> : <Field label="Days"><ChipSelect options={DAYS.map((d, i) => ({ value: i, label: d }))} value={v.daysOfWeek} onChange={set('daysOfWeek')} /></Field>}
      <Field label="Start time"><Input type="time" value={v.startTime} onChange={set('startTime')} /></Field>
      <Field label="End time"><Input type="time" value={v.endTime} onChange={set('endTime')} /></Field>
      <Field label="Difficulty"><Select value={v.difficulty} onChange={set('difficulty')} options={['BEGINNER', 'INTERMEDIATE', 'ADVANCED']} /></Field>
      <Field label="Max participants"><Input type="number" value={v.maxParticipants} onChange={set('maxParticipants')} /></Field>
      <Field label="Fee (₹, 0 = included in membership)"><Input type="number" value={v.feeRupees ?? fromPaise(v.fee)} onChange={(e) => onChange({ ...v, feeRupees: e.target.value })} /></Field>
      <Field label="Location"><Input value={v.location || ''} onChange={set('location')} placeholder="Studio A" /></Field>
      <Field label="Equipment (comma separated)" className="md:col-span-2"><Input value={Array.isArray(v.equipment) ? v.equipment.join(', ') : v.equipment} onChange={set('equipment')} /></Field>
      <MediaInput label="Cover image" value={v.coverUrl} onChange={set('coverUrl')} />
      <MediaInput label="Training video" kind="video" value={v.videoUrl} onChange={set('videoUrl')} />
      <Field label="Instructions"><Textarea value={v.instructions || ''} onChange={set('instructions')} rows={2} /></Field>
      <Field label="Cancellation policy"><Textarea value={v.cancellationPolicy || ''} onChange={set('cancellationPolicy')} rows={2} /></Field>
      <Field label="Cancellation cut-off (hours)"><Input type="number" value={v.cancelCutoffHours} onChange={set('cancelCutoffHours')} /></Field>
      <div className="flex items-end"><Toggle checked={v.requiresApproval} onChange={set('requiresApproval')} label="Trainer approves each booking" /></div>
    </div>
  );
}

export function classPayload(v) {
  const { id, gymId, trainer, branch, _count, schedules, createdAt, updatedAt, deletedAt, rating, reviewCount, feeRupees, scheduling, ...rest } = v;
  return {
    ...rest,
    branchId: rest.branchId || null,
    durationMin: Math.max(10, (Number(rest.endTime.slice(0, 2)) * 60 + Number(rest.endTime.slice(3))) - (Number(rest.startTime.slice(0, 2)) * 60 + Number(rest.startTime.slice(3)))),
    maxParticipants: Number(rest.maxParticipants), cancelCutoffHours: Number(rest.cancelCutoffHours),
    fee: feeRupees != null ? toPaise(feeRupees) : rest.fee,
    equipment: Array.isArray(rest.equipment) ? rest.equipment : String(rest.equipment).split(',').map((x) => x.trim()).filter(Boolean),
    coverUrl: rest.coverUrl || null, videoUrl: rest.videoUrl || null,
    date: rest.recurrence === 'NONE' || rest.recurrence === 'MONTHLY' ? rest.date : undefined,
  };
}

export function WeekSchedule({ items, onSelect, renderMeta }) {
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {days.map((d) => {
        const list = items.filter((s) => new Date(s.startsAt).toDateString() === d.toDateString());
        return (
          <div key={d.toISOString()} className="min-h-32 rounded-2xl bg-white p-2 ring-1 ring-slate-200">
            <p className={cn('mb-2 rounded-xl px-2 py-1 text-xs font-bold', d.toDateString() === new Date().toDateString() ? 'bg-ink text-lime' : 'text-slate-500')}>{fmtDay(d)}</p>
            <div className="space-y-1.5">{list.map((s) => (
              <button key={s.id} onClick={() => onSelect?.(s)} className={cn('w-full rounded-xl p-2 text-left text-xs transition hover:ring-2 hover:ring-lime', s.status === 'CANCELLED' ? 'bg-slate-100 text-slate-400 line-through' : 'bg-lime/20')}>
                <p className="font-bold">{fmtTime(s.startsAt)}</p><p className="truncate font-semibold">{s.class?.name || s.title}</p>{renderMeta?.(s)}
              </button>
            ))}{list.length === 0 && <p className="px-2 text-[11px] text-slate-300">—</p>}</div>
          </div>
        );
      })}
    </div>
  );
}

// ───────── Classes ─────────
export function Classes() {
  const [tab, setTab] = useState('week');
  const classes = useApi('/admin/classes');
  const schedules = useApi('/admin/schedules');
  const trainers = useApi('/admin/trainers', { status: 'ACTIVE' });
  const branches = useApi('/admin/branches');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const { run, busy } = useAction();
  const save = async () => {
    const body = classPayload(edit);
    const r = await run(() => (edit.id ? api.put(`/admin/classes/${edit.id}`, body) : api.post('/admin/classes', body)), { success: edit.id ? 'Class updated' : 'Class created & scheduled' });
    if (r.data.scheduling?.conflicts?.length) alert(`${r.data.scheduling.conflicts.length} session(s) skipped due to trainer conflicts:\n${r.data.scheduling.conflicts.map((c) => `${fmtDateTime(c.startsAt)} – ${c.reason}`).join('\n')}`);
    setEdit(null); classes.reload(); schedules.reload();
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Classes" subtitle="Every class in your gym and this week's timetable." actions={<Button icon={Plus} onClick={() => setEdit({ ...blankClass })}>New class</Button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'week', label: 'This week' }, { value: 'all', label: 'All classes' }]} />
      {tab === 'week' ? (schedules.loading ? null : <WeekSchedule items={schedules.data || []} renderMeta={(s) => <p className="text-[10px] text-slate-500">{s.class.trainer.user.name} · {s.bookedCount}/{s.capacity}{s._count.waitlist ? ` · +${s._count.waitlist} waiting` : ''}</p>} />) : (
        <DataTable loading={classes.loading} rows={classes.data || []} empty={<EmptyState icon={CalendarDays} title="No classes yet" action={<Button onClick={() => setEdit({ ...blankClass })}>Create class</Button>} />}
          columns={[
            { key: 'name', header: 'Class', render: (c) => <div><p className="font-semibold text-ink">{c.name}</p><p className="text-xs text-slate-500">{c.category} · {titleCase(c.difficulty)}</p></div>, sortable: true },
            { key: 'trainer', header: 'Trainer', render: (c) => c.trainer.user.name },
            { key: 'when', header: 'When', render: (c) => `${c.recurrence === 'WEEKLY' ? c.daysOfWeek.map((d) => DAYS[d]).join(', ') : titleCase(c.recurrence)} · ${c.startTime}–${c.endTime}` },
            { key: 'cap', header: 'Capacity', render: (c) => c.maxParticipants, hideOnMobile: true },
            { key: 'fee', header: 'Fee', render: (c) => (c.fee ? inr(c.fee) : 'Included'), hideOnMobile: true },
            { key: 'up', header: 'Upcoming', render: (c) => c._count.schedules, hideOnMobile: true },
            { key: 'a', header: '', render: (c) => <div className="flex justify-end gap-1"><Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEdit({ ...c, trainerId: c.trainerId })} aria-label="Edit" /><Button size="sm" variant="ghost" icon={Trash2} onClick={() => setDel(c)} aria-label="Delete" /></div> },
          ]} />
      )}
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit class' : 'New class'} size="lg" footer={<Button loading={busy} onClick={save} disabled={!edit?.name || !edit?.trainerId}>Save class</Button>}>
        {edit && <ClassForm value={edit} onChange={setEdit} trainers={trainers.data || []} branches={branches.data || []} />}
      </Modal>
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} danger title={`Delete ${del?.name}?`} body="Upcoming sessions will be cancelled." confirmLabel="Delete class" busy={busy} onConfirm={async () => { await run(() => api.delete(`/admin/classes/${del.id}`), { success: 'Class deleted' }); setDel(null); classes.reload(); schedules.reload(); }} />
    </div>
  );
}

// ───────── Memberships & coupons ─────────
export function Memberships() {
  const plans = useApi('/admin/membership-plans');
  const coupons = useApi('/admin/coupons');
  const [edit, setEdit] = useState(null);
  const [coupon, setCoupon] = useState(null);
  const { run, busy } = useAction();
  const TYPES = { MONTHLY: 30, QUARTERLY: 90, HALF_YEARLY: 180, ANNUAL: 365, PT_PACKAGE: 60, GROUP_CLASS: 60, TRIAL: 7, CUSTOM: 30 };
  const savePlan = async () => {
    const { id, gymId, _count, createdAt, updatedAt, deletedAt, ...b } = edit;
    const body = { ...b, price: toPaise(b.price), durationDays: Number(b.durationDays), sessionLimit: b.sessionLimit === '' || b.sessionLimit == null ? null : Number(b.sessionLimit), features: typeof b.features === 'string' ? b.features.split(',').map((x) => x.trim()).filter(Boolean) : b.features };
    await run(() => (id ? api.put(`/admin/membership-plans/${id}`, body) : api.post('/admin/membership-plans', body)), { success: 'Plan saved' });
    setEdit(null); plans.reload();
  };
  const saveCoupon = async () => {
    const { id, gymId, usedCount, createdAt, updatedAt, ...b } = coupon;
    const body = { ...b, value: b.discountType === 'FLAT' ? toPaise(b.valueRupees ?? fromPaise(b.value)) : Number(b.value), maxUses: b.maxUses === '' || b.maxUses == null ? null : Number(b.maxUses), validTo: b.validTo || null };
    delete body.valueRupees;
    await run(() => (id ? api.put(`/admin/coupons/${id}`, body) : api.post('/admin/coupons', body)), { success: 'Coupon saved' });
    setCoupon(null); coupons.reload();
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Memberships" subtitle="Plans members can buy and the discount codes they can apply." actions={<><Button variant="outline" icon={Ticket} onClick={() => setCoupon({ code: '', description: '', discountType: 'PERCENT', value: 10, maxUses: '', validTo: '', isActive: true })}>New coupon</Button><Button icon={Plus} onClick={() => setEdit({ name: '', type: 'MONTHLY', description: '', durationDays: 30, price: '', sessionLimit: '', features: 'Gym floor access, Locker', isPopular: false, isActive: true })}>New plan</Button></>} />
      <Async loading={plans.loading} error={plans.error}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.data?.map((p) => (
            <Card key={p.id} className={cn('p-5', !p.isActive && 'opacity-60')}>
              <div className="flex items-start justify-between"><div><Badge tone="slate">{titleCase(p.type)}</Badge><p className="mt-2 text-lg font-bold">{p.name}</p></div>{p.isPopular && <Badge tone="ink">Popular</Badge>}</div>
              <p className="mt-2 text-3xl font-extrabold">{p.price ? inr(p.price) : 'Free'}</p>
              <p className="text-sm text-slate-500">{p.durationDays} days · {p.sessionLimit ? `${p.sessionLimit} sessions` : 'Unlimited sessions'}</p>
              <div className="mt-3 flex flex-wrap gap-1">{p.features.map((f) => <Badge key={f}>{f}</Badge>)}</div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3"><span className="flex items-center gap-1 text-sm text-slate-500"><Users className="h-4 w-4" />{p._count.subscriptions} active</span><div className="flex gap-1"><Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEdit({ ...p, price: fromPaise(p.price), sessionLimit: p.sessionLimit ?? '', features: p.features.join(', ') })}>Edit</Button><Button size="sm" variant="ghost" icon={Trash2} aria-label="Archive" onClick={async () => { await run(() => api.delete(`/admin/membership-plans/${p.id}`), { success: 'Plan archived' }); plans.reload(); }} /></div></div>
            </Card>
          ))}
        </div>
      </Async>
      <DataTable rows={coupons.data || []} loading={coupons.loading} toolbar={<p className="font-bold">Coupon codes</p>} empty={<EmptyState icon={Percent} title="No coupons" />} onRowClick={(c) => setCoupon({ ...c, valueRupees: c.discountType === 'FLAT' ? fromPaise(c.value) : undefined, maxUses: c.maxUses ?? '', validTo: c.validTo ? c.validTo.slice(0, 10) : '' })}
        columns={[
          { key: 'code', header: 'Code', render: (c) => <code className="rounded-lg bg-ink px-2 py-1 text-xs font-bold text-lime">{c.code}</code> },
          { key: 'discount', header: 'Discount', render: (c) => (c.discountType === 'PERCENT' ? `${c.value}% off` : `${inr(c.value)} off`) },
          { key: 'usage', header: 'Used', render: (c) => `${c.usedCount}${c.maxUses ? ` / ${c.maxUses}` : ''}` },
          { key: 'validTo', header: 'Valid until', render: (c) => (c.validTo ? fmtDate(c.validTo) : 'No expiry') },
          { key: 'active', header: 'Status', render: (c) => (c.isActive ? <Badge tone="green">Active</Badge> : <Badge>Disabled</Badge>) },
        ]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit plan' : 'New membership plan'} size="lg" footer={<Button loading={busy} onClick={savePlan} disabled={!edit?.name || edit?.price === ''}>Save plan</Button>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Plan name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Type"><Select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value, durationDays: edit.id ? edit.durationDays : TYPES[e.target.value] })} options={Object.keys(TYPES)} /></Field>
          <Field label="Price (₹)"><Input type="number" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></Field>
          <Field label="Duration (days)"><Input type="number" value={edit.durationDays} onChange={(e) => setEdit({ ...edit, durationDays: e.target.value })} /></Field>
          <Field label="Session limit (blank = unlimited)"><Input type="number" value={edit.sessionLimit} onChange={(e) => setEdit({ ...edit, sessionLimit: e.target.value })} /></Field>
          <Field label="Description"><Input value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <Field label="Features (comma separated)" className="md:col-span-2"><Input value={edit.features} onChange={(e) => setEdit({ ...edit, features: e.target.value })} /></Field>
          <Toggle checked={edit.isPopular} onChange={(v) => setEdit({ ...edit, isPopular: v })} label="Highlight as popular" />
          <Toggle checked={edit.isActive} onChange={(v) => setEdit({ ...edit, isActive: v })} label="Available for purchase" />
        </div>}
      </Modal>
      <Modal open={Boolean(coupon)} onClose={() => setCoupon(null)} title={coupon?.id ? 'Edit coupon' : 'New coupon'} footer={<Button loading={busy} onClick={saveCoupon} disabled={!coupon?.code}>Save coupon</Button>}>
        {coupon && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Code"><Input value={coupon.code} onChange={(e) => setCoupon({ ...coupon, code: e.target.value.toUpperCase() })} /></Field>
          <Field label="Type"><Select value={coupon.discountType} onChange={(e) => setCoupon({ ...coupon, discountType: e.target.value })} options={[{ value: 'PERCENT', label: 'Percent off' }, { value: 'FLAT', label: 'Flat ₹ off' }]} /></Field>
          {coupon.discountType === 'PERCENT' ? <Field label="Percent"><Input type="number" value={coupon.value} onChange={(e) => setCoupon({ ...coupon, value: e.target.value })} /></Field> : <Field label="Amount (₹)"><Input type="number" value={coupon.valueRupees ?? ''} onChange={(e) => setCoupon({ ...coupon, valueRupees: e.target.value })} /></Field>}
          <Field label="Max uses"><Input type="number" value={coupon.maxUses} onChange={(e) => setCoupon({ ...coupon, maxUses: e.target.value })} /></Field>
          <Field label="Valid until"><Input type="date" value={coupon.validTo} onChange={(e) => setCoupon({ ...coupon, validTo: e.target.value })} /></Field>
          <Field label="Description"><Input value={coupon.description || ''} onChange={(e) => setCoupon({ ...coupon, description: e.target.value })} /></Field>
          <Toggle checked={coupon.isActive} onChange={(v) => setCoupon({ ...coupon, isActive: v })} label="Active" />
        </div>}
      </Modal>
    </div>
  );
}

// ───────── Bookings ─────────
export function Bookings() {
  const [status, setStatus] = useState('');
  const [upcoming, setUpcoming] = useState(true);
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useApi('/admin/bookings', { status: status || undefined, upcoming: upcoming ? 1 : undefined, page });
  const { run } = useAction();
  const set = async (b, s) => { await run(() => api.patch(`/admin/bookings/${b.id}`, { status: s }), { success: `Booking ${titleCase(s).toLowerCase()}` }); reload(); };
  return (
    <div>
      <PageHeader title="Bookings" subtitle="Class bookings across your gym." />
      <DataTable loading={loading} rows={data?.items || []} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'CONFIRMED', label: 'Confirmed' }, { value: 'PENDING', label: 'Pending' }, { value: 'ATTENDED', label: 'Attended' }, { value: 'CANCELLED', label: 'Cancelled' }, { value: 'NO_SHOW', label: 'No-show' }]} /><Toggle checked={upcoming} onChange={(v) => { setUpcoming(v); setPage(1); }} label="Upcoming only" /></>}
        columns={[
          { key: 'member', header: 'Member', render: (b) => <div><p className="font-semibold text-ink">{b.member.user.name}</p><p className="text-xs text-slate-500">{b.member.user.email}</p></div> },
          { key: 'class', header: 'Class', render: (b) => b.schedule.class.name },
          { key: 'when', header: 'When', render: (b) => fmtDateTime(b.schedule.startsAt) },
          { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
          { key: 'a', header: '', render: (b) => <div className="flex justify-end gap-1">
            {b.status === 'PENDING' && <><Button size="sm" onClick={() => set(b, 'CONFIRMED')}>Approve</Button><Button size="sm" variant="outline" onClick={() => set(b, 'REJECTED')}>Reject</Button></>}
            {b.status === 'CONFIRMED' && new Date(b.schedule.startsAt) < new Date(Date.now() + 3600e3) && <Button size="sm" variant="lime" onClick={() => set(b, 'ATTENDED')}>Mark attended</Button>}
            {b.status === 'CONFIRMED' && <Button size="sm" variant="ghost" onClick={() => set(b, 'CANCELLED')}>Cancel</Button>}
          </div> },
        ]} />
    </div>
  );
}

// ───────── Attendance ─────────
export function Attendance() {
  const { user } = useAuth();
  const [from, setFrom] = useState(isoDate(new Date(Date.now() - 6 * 864e5)));
  const [to, setTo] = useState(isoDate());
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useApi('/admin/attendance', { from, to, page });
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const search = useApi(dq.length > 1 ? '/admin/members' : null, { q: dq, status: 'active', pageSize: 6 });
  const [code, setCode] = useState('');
  const { run, busy } = useAction();
  const checkIn = async (body) => { await run(() => api.post('/admin/attendance/check-in', body), { success: (r) => `${r.data.memberName} checked in ✅` }); setQ(''); setCode(''); reload(); };
  return (
    <div className="space-y-5">
      <PageHeader title="Attendance" subtitle="Check members in and track daily footfall." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <p className="font-bold">Quick check-in</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="relative">
              <SearchInput value={q} onChange={setQ} placeholder="Search active member…" />
              {dq.length > 1 && <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lift">{search.data?.items.map((m) => <li key={m.id}><button onClick={() => checkIn({ memberId: m.id })} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-soft"><Avatar name={m.user.name} size="xs" />{m.user.name}<span className="ml-auto text-xs text-slate-400">{m.subscriptions[0]?.plan.name}</span></button></li>)}{search.data?.items.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No active members found</li>}</ul>}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (code) checkIn({ qrCode: code.trim() }); }} className="flex gap-2"><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Scan / paste member QR code" aria-label="Member QR code" /><Button icon={ScanLine} loading={busy}>Check in</Button></form>
          </div>
          <p className="mt-3 text-xs text-slate-500">Members show the QR from their app at the desk (scanners type the code into the field), or scan the gym QR on the right to check themselves in.</p>
        </Card>
        <Card className="flex flex-col items-center p-5 text-center"><p className="font-bold">Front-desk QR</p><p className="mb-3 text-xs text-slate-500">Print and display at reception for self check-in</p><div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200"><QRCodeSVG value={`FITCORE-GYM:${user.gymId}`} size={140} fgColor="#101827" /></div></Card>
      </div>
      <ChartCard title="Busiest hours" subtitle={`${fmtDate(from)} – ${fmtDate(to)}`} data={data?.byHour || []} columns={[{ key: 'hour', header: 'Hour' }, { key: 'value', header: 'Check-ins' }]} height={220}><Bars data={data?.byHour || []} x="hour" bars={[{ key: 'value', name: 'Check-ins' }]} /></ChartCard>
      <DataTable loading={loading} rows={data?.items || []} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<><p className="font-bold">Check-in log</p><div className="flex gap-2"><Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-40" aria-label="From" /><Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-40" aria-label="To" /></div></>}
        columns={[
          { key: 'member', header: 'Member', render: (a) => <div className="flex items-center gap-2"><Avatar name={a.member.user.name} src={a.member.user.avatarUrl} size="xs" />{a.member.user.name}</div> },
          { key: 'checkInAt', header: 'Checked in', render: (a) => fmtDateTime(a.checkInAt) },
          { key: 'type', header: 'For', render: (a) => a.schedule?.class.name || 'Gym floor' },
          { key: 'method', header: 'Method', render: (a) => <Badge>{a.method}</Badge> },
        ]} />
    </div>
  );
}

// ───────── Payments (membership ledger) ─────────
export function Payments() {
  const [status, setStatus] = useState('');
  const [purpose, setPurpose] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, loading, reload } = useApi('/admin/payments', { status: status || undefined, purpose: purpose || undefined, q: dq || undefined, page });
  const [refund, setRefund] = useState(null);
  const { run, busy } = useAction();
  return (
    <div className="space-y-5">
      <PageHeader title="Payments" subtitle="Member payments to your gym – memberships, class fees and personal training." />
      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard tone="dark" label="Today" value={data?.summary.today || 0} format={inr} icon={IndianRupee} />
        <StatCard label="This month" value={data?.summary.month || 0} format={inrCompact} icon={TrendingUp} />
        <StatCard label="Pending balances" value={data?.summary.pending || 0} format={inrCompact} icon={Hourglass} />
        <StatCard label="Refunded" value={data?.summary.refunded || 0} format={inrCompact} icon={RotateCcw} />
      </Stagger>
      <DataTable loading={loading} rows={data?.items || []} pagination={data && { page: data.page, pages: data.pages, total: data.total, onPage: setPage }}
        toolbar={<><div className="flex flex-wrap gap-2"><Tabs value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'PAID', label: 'Paid' }, { value: 'CREATED', label: 'Pending' }, { value: 'FAILED', label: 'Failed' }, { value: 'REFUNDED', label: 'Refunded' }]} /><Select value={purpose} onChange={(e) => { setPurpose(e.target.value); setPage(1); }} placeholder="All types" options={['MEMBERSHIP', 'CLASS_BOOKING', 'PERSONAL_TRAINING']} className="w-44" /></div><SearchInput value={q} onChange={setQ} placeholder="Member name" className="md:w-56" /></>}
        columns={[
          { key: 'member', header: 'Member', render: (p) => <div><p className="font-semibold text-ink">{p.user.name}</p><p className="text-xs text-slate-500">{p.description}</p></div> },
          { key: 'amount', header: 'Amount', render: (p) => <span className="font-semibold">{inr(p.amount)}</span> },
          { key: 'method', header: 'Method', render: (p) => methodLabel(p), hideOnMobile: true },
          { key: 'status', header: 'Status', render: (p) => <span className="flex items-center gap-1.5"><StatusBadge status={p.status} />{p.isDemo && <DemoBadge />}</span> },
          { key: 'date', header: 'Date', render: (p) => fmtDate(p.paidAt || p.createdAt) },
          { key: 'a', header: '', render: (p) => <div className="flex justify-end gap-1">{p.invoice && <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadFile(`/payments/invoices/${p.invoice.id}/pdf`, `${p.invoice.number}.pdf`)}>Receipt</Button>}{['PAID', 'PARTIALLY_REFUNDED'].includes(p.status) && <Button size="sm" variant="ghost" onClick={() => setRefund({ p, amount: fromPaise(p.amount - p.refunds.reduce((s, r) => s + r.amount, 0)), reason: '' })}>Refund</Button>}</div> },
        ]} />
      <ConfirmDialog open={Boolean(refund)} onClose={() => setRefund(null)} danger title="Issue refund" confirmLabel="Refund" busy={busy} onConfirm={async () => { await run(() => api.post(`/admin/payments/${refund.p.id}/refund`, { amount: toPaise(refund.amount), reason: refund.reason }), { success: 'Refund issued' }); setRefund(null); reload(); }}>
        {refund && <div className="space-y-3"><p className="text-sm text-slate-600">{refund.p.user.name} · {refund.p.description}</p><Field label="Amount (₹)"><Input type="number" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></Field><Field label="Reason (shared with member)"><Input value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></Field></div>}
      </ConfirmDialog>
    </div>
  );
}

// ───────── Expenses & payroll ─────────
export function Expenses() {
  const [tab, setTab] = useState('expenses');
  return (
    <div className="space-y-5">
      <PageHeader title="Expenses & payroll" subtitle="Track running costs and pay your trainers." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'expenses', label: 'Expenses' }, { value: 'payroll', label: 'Trainer payroll' }]} />
      {tab === 'expenses' ? <ExpenseList /> : <Payroll />}
    </div>
  );
}

function ExpenseList() {
  const { data, loading, reload } = useApi('/admin/expenses');
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  const save = async () => {
    const body = { category: edit.category, amount: toPaise(edit.amount), date: edit.date, description: edit.description || null };
    await run(() => (edit.id ? api.put(`/admin/expenses/${edit.id}`, body) : api.post('/admin/expenses', body)), { success: 'Expense saved' });
    setEdit(null); reload();
  };
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Monthly expenses" data={data?.monthly || []} columns={[{ key: 'month', header: 'Month' }, { key: 'value', header: 'Spent', format: inr }]}><Bars data={data?.monthly || []} bars={[{ key: 'value', name: 'Expenses' }]} format={inrCompact} /></ChartCard>
        <ChartCard title="By category" data={data?.byCategory || []} columns={[{ key: 'name', header: 'Category' }, { key: 'value', header: 'Spent', format: inr }]}><Donut data={data?.byCategory || []} format={inrCompact} /></ChartCard>
      </div>
      <DataTable loading={loading} rows={data?.items || []} onRowClick={(e) => setEdit({ ...e, amount: fromPaise(e.amount), date: e.date.slice(0, 10) })} toolbar={<><p className="font-bold">Expense log</p><Button icon={Plus} onClick={() => setEdit({ category: 'Utilities', amount: '', date: isoDate(), description: '' })}>Add expense</Button></>}
        columns={[{ key: 'date', header: 'Date', render: (e) => fmtDate(e.date), sortable: true }, { key: 'category', header: 'Category', render: (e) => <Badge>{e.category}</Badge> }, { key: 'description', header: 'Description' }, { key: 'amount', header: 'Amount', render: (e) => <b>{inr(e.amount)}</b>, sortable: true }]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit expense' : 'New expense'} footer={<>{edit?.id && <Button variant="danger" icon={Trash2} onClick={async () => { await run(() => api.delete(`/admin/expenses/${edit.id}`), { success: 'Deleted' }); setEdit(null); reload(); }}>Delete</Button>}<Button loading={busy} onClick={save} disabled={!edit?.amount}>Save</Button></>}>
        {edit && <div className="grid gap-4 md:grid-cols-2"><Field label="Category"><Select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} options={['Rent', 'Utilities', 'Salaries', 'Equipment', 'Marketing', 'Housekeeping', 'Maintenance', 'Other'].map((c) => ({ value: c, label: c }))} /></Field><Field label="Amount (₹)"><Input type="number" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></Field><Field label="Date"><Input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></Field><Field label="Description"><Input value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field></div>}
      </Modal>
    </>
  );
}

function Payroll() {
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const { data, loading, reload } = useApi('/admin/payroll', { period });
  const { run, busy } = useAction();
  return (
    <DataTable loading={loading} rows={data || []} rowKey={(r) => r.trainerId} toolbar={<><p className="font-bold">Payroll for {period}</p><Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="w-44" aria-label="Period" /></>}
      columns={[
        { key: 'name', header: 'Trainer', render: (r) => <b>{r.name}</b> }, { key: 'salary', header: 'Salary', render: (r) => inr(r.salary) },
        { key: 'sessions', header: 'PT sessions', render: (r) => `${r.sessions} · ${inr(r.ptRevenue)}` }, { key: 'commission', header: 'Commission', render: (r) => `${inr(r.commission)} (${r.commissionPct}%)` },
        { key: 'total', header: 'Total', render: (r) => <b>{inr(r.total)}</b> },
        { key: 'a', header: '', render: (r) => (r.payout?.status === 'PAID' ? <Badge tone="green">Paid {fmtDate(r.payout.paidAt)}</Badge> : <Button size="sm" loading={busy} icon={Wallet} onClick={async () => { await run(() => api.post(`/admin/payroll/${r.trainerId}/pay`, { period }), { success: `Payout recorded for ${r.name}` }); reload(); }}>Mark paid</Button>) },
      ]} />
  );
}

// ───────── Reports ─────────
export function Reports() {
  const { data, loading, error, refetch } = useApi('/admin/reports');
  const exp = (type) => downloadFile(`/admin/reports/${type}.csv`, `${type}.csv`);
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-5">
          <PageHeader title="Reports" subtitle="Growth, attendance, revenue and retention for the last 12 months." actions={<><Button variant="outline" icon={FileSpreadsheet} onClick={() => downloadFile('/admin/reports/export.xlsx', 'fitcore-reports.xlsx')}>Export Excel</Button><Button variant="outline" icon={Download} onClick={() => window.print()}>Save as PDF</Button></>} />
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard tone="dark" label="Member retention" value={data.retention.rate} format={(v) => `${Math.round(v)}%`} hint={`${data.retention.active}/${data.retention.cohort} members (3m+) active in last 30d`} />
            <StatCard label="Revenue (12m)" value={data.revenue.reduce((s, r) => s + r.value, 0)} format={inrCompact} />
            <StatCard label="Profit (12m)" value={data.revenue.reduce((s, r) => s + r.profit, 0)} format={inrCompact} />
            <StatCard label="GST collected (12m)" value={data.taxSummary.gst} format={inrCompact} hint={`on ${inrCompact(data.taxSummary.gross)} gross`} />
          </Stagger>
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Revenue vs expenses" data={data.revenue} columns={[{ key: 'month', header: 'Month' }, { key: 'value', header: 'Revenue', format: inr }, { key: 'expenses', header: 'Expenses', format: inr }, { key: 'profit', header: 'Profit', format: inr }]} action={<Button size="sm" variant="ghost" icon={Download} onClick={() => exp('revenue')} aria-label="CSV" />}><Bars data={data.revenue} bars={[{ key: 'value', name: 'Revenue' }, { key: 'expenses', name: 'Expenses' }]} format={inrCompact} /></ChartCard>
            <ChartCard title="Member growth" subtitle="New members per month" data={data.memberGrowth} columns={[{ key: 'month', header: 'Month' }, { key: 'value', header: 'New members' }]} action={<Button size="sm" variant="ghost" icon={Download} onClick={() => exp('members')} aria-label="CSV" />}><TrendArea data={data.memberGrowth} name="New members" /></ChartCard>
            <ChartCard title="Attendance" data={data.attendance} columns={[{ key: 'month', header: 'Month' }, { key: 'value', header: 'Check-ins' }]} action={<Button size="sm" variant="ghost" icon={Download} onClick={() => exp('attendance')} aria-label="CSV" />}><Bars data={data.attendance} bars={[{ key: 'value', name: 'Check-ins' }]} /></ChartCard>
            <ChartCard title="Membership renewals" data={data.renewals} columns={[{ key: 'month', header: 'Month' }, { key: 'value', header: 'Renewals' }]} action={<Button size="sm" variant="ghost" icon={Download} onClick={() => exp('renewals')} aria-label="CSV" />}><TrendArea data={data.renewals} name="Renewals" /></ChartCard>
            <ChartCard title="Revenue by type" data={data.revenueByPurpose} columns={[{ key: 'name', header: 'Type' }, { key: 'value', header: 'Revenue', format: inr }]}><Donut data={data.revenueByPurpose.map((x) => ({ ...x, name: titleCase(x.name) }))} format={inrCompact} /></ChartCard>
            <ChartCard title="Class occupancy" subtitle="Last 60 days" data={data.classOccupancy} columns={[{ key: 'name', header: 'Class' }, { key: 'sessions', header: 'Sessions' }, { key: 'occupancy', header: 'Occupancy %' }]} action={<Button size="sm" variant="ghost" icon={Download} onClick={() => exp('classes')} aria-label="CSV" />}><Bars data={data.classOccupancy} x="name" layout="vertical" bars={[{ key: 'occupancy', name: 'Occupancy %' }]} format={(v) => `${v}%`} /></ChartCard>
          </div>
          <DataTable rows={data.trainerPerformance} rowKey={(t) => t.name} toolbar={<><p className="font-bold">Trainer performance</p><Button size="sm" variant="ghost" icon={Download} onClick={() => exp('trainers')}>CSV</Button></>} columns={[{ key: 'name', header: 'Trainer', render: (t) => <b>{t.name}</b>, sortable: true }, { key: 'members', header: 'Clients', sortable: true }, { key: 'classes', header: 'Classes', sortable: true }, { key: 'sessions', header: 'PT sessions', sortable: true }, { key: 'revenue', header: 'PT revenue', render: (t) => inr(t.revenue), sortable: true }, { key: 'rating', header: 'Rating', render: (t) => `★ ${t.rating}`, sortable: true }]} />
        </div>
      )}
    </Async>
  );
}

// ───────── Branches ─────────
export function Branches() {
  const { data, loading, reload } = useApi('/admin/branches');
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  const save = async () => {
    const { id, gymId, _count, createdAt, updatedAt, deletedAt, ...b } = edit;
    const body = { ...b, latitude: b.latitude === '' || b.latitude == null ? null : Number(b.latitude), longitude: b.longitude === '' || b.longitude == null ? null : Number(b.longitude) };
    await run(() => (id ? api.put(`/admin/branches/${id}`, body) : api.post('/admin/branches', body)), { success: 'Branch saved' });
    setEdit(null); reload();
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Branches" subtitle="Manage every location of your gym." actions={<Button icon={Plus} onClick={() => setEdit({ name: '', address: '', city: '', phone: '', latitude: '', longitude: '' })}>Add branch</Button>} />
      {loading ? null : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data?.map((b) => (
        <Card key={b.id} className="p-5">
          <div className="flex items-start justify-between"><div><p className="flex items-center gap-2 text-lg font-bold">{b.name}{b.isMain && <Badge tone="ink">Main</Badge>}</p><p className="flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-3.5 w-3.5" />{[b.address, b.city].filter(Boolean).join(', ') || 'No address'}</p></div></div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm"><div className="rounded-xl bg-soft p-2"><p className="font-bold">{b._count.members}</p><p className="text-xs text-slate-500">Members</p></div><div className="rounded-xl bg-soft p-2"><p className="font-bold">{b._count.trainers}</p><p className="text-xs text-slate-500">Trainers</p></div><div className="rounded-xl bg-soft p-2"><p className="font-bold">{b._count.classes}</p><p className="text-xs text-slate-500">Classes</p></div></div>
          <div className="mt-4 flex gap-2"><Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit({ ...b, latitude: b.latitude ?? '', longitude: b.longitude ?? '', address: b.address || '', city: b.city || '', phone: b.phone || '' })}>Edit</Button>{!b.isMain && <Button size="sm" variant="ghost" icon={Trash2} onClick={async () => { await run(() => api.delete(`/admin/branches/${b.id}`), { success: 'Branch removed' }); reload(); }}>Remove</Button>}</div>
        </Card>
      ))}</div>}
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit branch' : 'New branch'} footer={<Button loading={busy} onClick={save} disabled={!edit?.name}>Save</Button>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">{[['name', 'Name'], ['phone', 'Phone'], ['address', 'Address'], ['city', 'City'], ['latitude', 'Latitude'], ['longitude', 'Longitude']].map(([k, l]) => <Field key={k} label={l}><Input value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>)}</div>}
      </Modal>
    </div>
  );
}

// ───────── Settings ─────────
export function Settings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'profile';
  const gym = useApi(tab === 'profile' ? '/admin/gym' : null);
  return (
    <div>
      <PageHeader title="Settings" subtitle="Gym profile, billing, equipment, engagement and support." />
      <Tabs className="mb-6" value={tab} onChange={(v) => setParams({ tab: v })} tabs={[{ value: 'profile', label: 'Gym profile' }, { value: 'billing', label: 'FITCORE billing' }, { value: 'equipment', label: 'Equipment' }, { value: 'challenges', label: 'Challenges' }, { value: 'announcements', label: 'Announcements' }, { value: 'reviews', label: 'Reviews' }, { value: 'support', label: 'Support desk' }]} />
      {tab === 'profile' && (gym.data ? <Card className="p-6"><GymProfileForm initial={gym.data} onSaved={gym.reload} /></Card> : null)}
      {tab === 'billing' && <Billing />}
      {tab === 'equipment' && <Equipment />}
      {tab === 'challenges' && <Challenges />}
      {tab === 'announcements' && <Announcements />}
      {tab === 'reviews' && <Reviews />}
      {tab === 'support' && <SupportDesk />}
    </div>
  );
}

function Equipment() {
  const { data, loading, error, reload } = useApi('/admin/equipment');
  const [edit, setEdit] = useState(null);
  const [maint, setMaint] = useState(null);
  const { run, busy } = useAction();
  if (error?.code === 'FEATURE_LOCKED') return <Card><EmptyState icon={Wrench} title="Equipment management is a Professional feature" body={error.message} /></Card>;
  const save = async () => {
    const { id, gymId, branch, maintenance, createdAt, updatedAt, deletedAt, ...b } = edit;
    const body = { ...b, quantity: Number(b.quantity), purchasePrice: b.purchasePrice ? toPaise(b.purchasePrice) : null, purchaseDate: b.purchaseDate || null, nextMaintenanceAt: b.nextMaintenanceAt || null, branchId: b.branchId || null, brand: b.brand || null };
    await run(() => (id ? api.put(`/admin/equipment/${id}`, body) : api.post('/admin/equipment', body)), { success: 'Equipment saved' });
    setEdit(null); reload();
  };
  return (
    <>
      <DataTable loading={loading} rows={data || []} toolbar={<><p className="font-bold">Equipment inventory</p><Button icon={Plus} onClick={() => setEdit({ name: '', category: 'Strength', brand: '', quantity: 1, condition: 'GOOD', status: 'AVAILABLE', purchaseDate: '', purchasePrice: '', nextMaintenanceAt: '' })}>Add equipment</Button></>}
        columns={[
          { key: 'name', header: 'Equipment', render: (e) => <div><p className="font-semibold text-ink">{e.name}</p><p className="text-xs text-slate-500">{e.brand} · {e.category}</p></div>, sortable: true },
          { key: 'quantity', header: 'Qty' },
          { key: 'condition', header: 'Condition', render: (e) => <StatusBadge status={e.condition} /> },
          { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
          { key: 'next', header: 'Next service', render: (e) => (e.nextMaintenanceAt ? <span className={cn(new Date(e.nextMaintenanceAt) < new Date(Date.now() + 3 * 864e5) && 'font-semibold text-rose-600')}>{fmtDate(e.nextMaintenanceAt)}</span> : '—') },
          { key: 'a', header: '', render: (e) => <div className="flex justify-end gap-1"><Button size="sm" variant="ghost" icon={Wrench} onClick={() => setMaint({ id: e.id, name: e.name, description: '', cost: '', performedBy: '', nextDueAt: '' })}>Log service</Button><Button size="sm" variant="ghost" icon={Pencil} aria-label="Edit" onClick={() => setEdit({ ...e, brand: e.brand || '', purchaseDate: e.purchaseDate?.slice(0, 10) || '', purchasePrice: e.purchasePrice ? fromPaise(e.purchasePrice) : '', nextMaintenanceAt: e.nextMaintenanceAt?.slice(0, 10) || '' })} /></div> },
        ]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit equipment' : 'New equipment'} size="lg" footer={<>{edit?.id && <Button variant="danger" icon={Trash2} onClick={async () => { await run(() => api.delete(`/admin/equipment/${edit.id}`), { success: 'Removed' }); setEdit(null); reload(); }}>Remove</Button>}<Button loading={busy} onClick={save} disabled={!edit?.name}>Save</Button></>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Category"><Select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} options={['Strength', 'Cardio', 'Functional', 'Accessories', 'Recovery'].map((c) => ({ value: c, label: c }))} /></Field>
          <Field label="Brand"><Input value={edit.brand} onChange={(e) => setEdit({ ...edit, brand: e.target.value })} /></Field>
          <Field label="Quantity"><Input type="number" value={edit.quantity} onChange={(e) => setEdit({ ...edit, quantity: e.target.value })} /></Field>
          <Field label="Condition"><Select value={edit.condition} onChange={(e) => setEdit({ ...edit, condition: e.target.value })} options={['NEW', 'GOOD', 'FAIR', 'NEEDS_REPAIR', 'OUT_OF_SERVICE']} /></Field>
          <Field label="Usage status"><Select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })} options={['AVAILABLE', 'IN_USE', 'MAINTENANCE']} /></Field>
          <Field label="Purchase date"><Input type="date" value={edit.purchaseDate} onChange={(e) => setEdit({ ...edit, purchaseDate: e.target.value })} /></Field>
          <Field label="Purchase price (₹)"><Input type="number" value={edit.purchasePrice} onChange={(e) => setEdit({ ...edit, purchasePrice: e.target.value })} /></Field>
          <Field label="Next maintenance"><Input type="date" value={edit.nextMaintenanceAt} onChange={(e) => setEdit({ ...edit, nextMaintenanceAt: e.target.value })} /></Field>
        </div>}
      </Modal>
      <Modal open={Boolean(maint)} onClose={() => setMaint(null)} title={`Log service · ${maint?.name}`} footer={<Button loading={busy} onClick={async () => { await run(() => api.post(`/admin/equipment/${maint.id}/maintenance`, { description: maint.description, cost: toPaise(maint.cost), performedBy: maint.performedBy || null, nextDueAt: maint.nextDueAt || null }), { success: 'Maintenance logged' }); setMaint(null); reload(); }} disabled={(maint?.description || '').length < 3}>Save</Button>}>
        {maint && <div className="grid gap-4 md:grid-cols-2"><Field label="Work done" className="md:col-span-2"><Input value={maint.description} onChange={(e) => setMaint({ ...maint, description: e.target.value })} /></Field><Field label="Cost (₹)"><Input type="number" value={maint.cost} onChange={(e) => setMaint({ ...maint, cost: e.target.value })} /></Field><Field label="Performed by"><Input value={maint.performedBy} onChange={(e) => setMaint({ ...maint, performedBy: e.target.value })} /></Field><Field label="Next service due"><Input type="date" value={maint.nextDueAt} onChange={(e) => setMaint({ ...maint, nextDueAt: e.target.value })} /></Field></div>}
      </Modal>
    </>
  );
}

function Challenges() {
  const { data, reload } = useApi('/admin/challenges');
  const board = useApi('/admin/leaderboard');
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <div className="flex justify-between"><p className="font-bold">Challenges</p><Button icon={Plus} size="sm" onClick={() => setEdit({ title: '', description: '', period: 'WEEKLY', metric: 'ATTENDANCE', target: 4, points: 100, startDate: isoDate(), endDate: isoDate(new Date(Date.now() + 6 * 864e5)) })}>New challenge</Button></div>
        {data?.length === 0 && <Card><EmptyState icon={Trophy} title="No challenges yet" body="Weekly and monthly challenges keep members coming back." /></Card>}
        {data?.map((c) => <Card key={c.id} className="flex items-center gap-4 p-4"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lime text-ink"><Trophy className="h-5 w-5" /></span><div className="flex-1"><p className="font-bold">{c.title}</p><p className="text-xs text-slate-500">{titleCase(c.period)} · {c.target} {c.metric.toLowerCase()} · {c.points} pts · {fmtDate(c.startDate)} – {fmtDate(c.endDate)}</p></div><div className="text-right text-sm"><p><b>{c._count.participants}</b> joined</p><p className="text-xs text-slate-500">{c.participants.length} completed</p></div><Button size="sm" variant="ghost" icon={Trash2} aria-label="Delete" onClick={async () => { await run(() => api.delete(`/admin/challenges/${c.id}`)); reload(); }} /></Card>)}
      </div>
      <Card><CardHeader title="Member leaderboard" /><ol className="space-y-1 p-3">{board.data?.map((m, i) => <li key={m.id} className="flex items-center gap-3 rounded-xl p-2 hover:bg-soft"><span className={cn('w-6 text-center text-sm font-bold', i < 3 && 'text-lime-600')}>{i + 1}</span><Avatar name={m.user.name} src={m.user.avatarUrl} size="xs" /><span className="flex-1 truncate text-sm">{m.user.name}</span><span className="text-sm font-bold">{m.points}</span></li>)}</ol></Card>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title="New challenge" footer={<Button loading={busy} onClick={async () => { await run(() => api.post('/admin/challenges', { ...edit, target: Number(edit.target), points: Number(edit.points) }), { success: 'Challenge launched – members notified' }); setEdit(null); reload(); }} disabled={(edit?.title || '').length < 3}>Launch</Button>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Title" className="md:col-span-2"><Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
          <Field label="Description" className="md:col-span-2"><Input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <Field label="Period"><Select value={edit.period} onChange={(e) => setEdit({ ...edit, period: e.target.value })} options={['WEEKLY', 'MONTHLY']} /></Field>
          <Field label="Metric"><Select value={edit.metric} onChange={(e) => setEdit({ ...edit, metric: e.target.value })} options={['ATTENDANCE', 'WORKOUTS', 'CLASSES']} /></Field>
          <Field label="Target"><Input type="number" value={edit.target} onChange={(e) => setEdit({ ...edit, target: e.target.value })} /></Field>
          <Field label="Reward points"><Input type="number" value={edit.points} onChange={(e) => setEdit({ ...edit, points: e.target.value })} /></Field>
          <Field label="Starts"><Input type="date" value={edit.startDate} onChange={(e) => setEdit({ ...edit, startDate: e.target.value })} /></Field>
          <Field label="Ends"><Input type="date" value={edit.endDate} onChange={(e) => setEdit({ ...edit, endDate: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  );
}

function Announcements() {
  const { data, reload } = useApi('/admin/announcements');
  const [f, setF] = useState({ title: '', body: '', audience: 'ALL', channels: [] });
  const { run, busy } = useAction();
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="space-y-4 p-6">
        <p className="font-bold">New announcement</p>
        <Field label="Audience"><Select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} options={[{ value: 'ALL', label: 'Members & trainers' }, { value: 'MEMBERS', label: 'Members only' }, { value: 'TRAINERS', label: 'Trainers only' }]} /></Field>
        <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Message"><Textarea rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
        <Field label="Also send via" hint="In-app is always included. External channels send only when configured."><ChipSelect options={['EMAIL', 'SMS', 'WHATSAPP'].map((c) => ({ value: c, label: titleCase(c) }))} value={f.channels} onChange={(v) => setF({ ...f, channels: v })} /></Field>
        <Button icon={Megaphone} loading={busy} disabled={f.title.length < 3 || f.body.length < 3} onClick={async () => { await run(() => api.post('/admin/announcements', f), { success: (r) => `Sent to ${r.data.recipients} people` }); setF({ title: '', body: '', audience: 'ALL', channels: [] }); reload(); }}>Publish</Button>
      </Card>
      <div className="space-y-3">{data?.map((a) => <Card key={a.id} className="p-4"><div className="flex justify-between"><p className="font-bold">{a.title}</p><Badge>{titleCase(a.audience)}</Badge></div><p className="mt-1 text-sm text-slate-600">{a.body}</p><p className="mt-2 text-xs text-slate-400">{a.author.name} · {timeAgo(a.createdAt)}</p></Card>)}</div>
    </div>
  );
}

function Reviews() {
  const { data } = useApi('/admin/reviews');
  return <DataTable rows={data || []} empty={<EmptyState icon={Star} title="No reviews yet" />} columns={[{ key: 'rating', header: 'Rating', render: (r) => <Stars value={r.rating} />, sortable: true }, { key: 'comment', header: 'Feedback', render: (r) => <p className="max-w-md">{r.comment}</p> }, { key: 'about', header: 'About', render: (r) => (r.trainer ? `Trainer · ${r.trainer.user.name}` : r.class ? `Class · ${r.class.name}` : 'Gym') }, { key: 'author', header: 'By', render: (r) => r.author.name }, { key: 'createdAt', header: 'When', render: (r) => timeAgo(r.createdAt) }]} />;
}

function SupportDesk() {
  const { data, reload } = useApi('/admin/tickets');
  const [reply, setReply] = useState({});
  const { run, busy } = useAction();
  return (
    <div className="space-y-8">
      <div><p className="mb-3 font-bold">Tickets from members & trainers</p>
        {data?.length === 0 && <Card><EmptyState icon={LifeBuoy} title="No tickets" /></Card>}
        <div className="space-y-3">{data?.map((t) => <TicketCard key={t.id} t={t} reply={reply[t.id] || ''} onReply={(v) => setReply({ ...reply, [t.id]: v })} busy={busy}
          onSend={async () => { await run(() => fetchReply(t.id, reply[t.id])); setReply({ ...reply, [t.id]: '' }); reload(); }}
          extra={<div className="flex gap-2">{['RESOLVED', 'CLOSED'].map((s) => <Button key={s} size="sm" variant="outline" onClick={async () => { await run(() => api.patch(`/admin/tickets/${t.id}`, { status: s }), { success: `Marked ${s.toLowerCase()}` }); reload(); }}>Mark {s.toLowerCase()}</Button>)}</div>} />)}</div>
      </div>
      <SupportPage title="Your tickets with FITCORE" subtitle="Need help from the FITCORE team? Raise a ticket here." />
    </div>
  );
}
const fetchReply = (id, body) => api.post(`/admin/tickets/${id}/reply`, { body });
