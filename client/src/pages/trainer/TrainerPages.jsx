import { useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Users, CalendarDays, Clock, Star, IndianRupee, Bot, Plus, Pencil, Trash2, CheckCircle2, XCircle, Megaphone, CalendarX, CalendarClock, ClipboardCheck, Search, Dumbbell, Sparkles, Salad, TrendingUp, TrendingDown, Download, ScanLine, Award, CalendarPlus } from 'lucide-react';
import { api, downloadFile } from '../../lib/api';
import { useApi, useAction, useDebounce } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { inr, inrCompact, fmtDate, fmtDateTime, fmtTime, fmtDay, timeAgo, titleCase, toPaise, fromPaise, DAYS, isoDate, toLocalInput } from '../../lib/format';
import { Async, Avatar, Badge, Button, Card, CardHeader, ChipSelect, ConfirmDialog, Drawer, EmptyState, Field, Input, Modal, PageHeader, ProgressBar, SearchInput, Select, SmartImage, Stagger, StatCard, StatusBadge, Tabs, Textarea, Stars, cn } from '../../components/ui';
import DataTable from '../../components/ui/DataTable';
import { ChartCard, TrendArea, Bars, Lines } from '../../components/ui/Charts';
import { MediaInput, VideoEmbed } from '../../components/shared/Shared';
import { ClassForm, classPayload, blankClass, WeekSchedule } from '../admin/AdminOps';

// ───────── Dashboard ─────────
export function Dashboard() {
  const { data, loading, error, refetch } = useApi('/trainer/dashboard');
  const { user } = useAuth();
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-6">
          <PageHeader title={`Let's coach, ${user.name.split(' ')[0]} 💪`} subtitle="Your classes, clients and requests at a glance." actions={<><Link to="/trainer/classes"><Button variant="outline" icon={Plus}>New class</Button></Link><Link to="/trainer/workouts"><Button icon={Dumbbell}>Build workout</Button></Link></>} />
          {data.stats.aiDrafts > 0 && <Link to="/trainer/workouts?drafts=1" className="flex items-center justify-between rounded-2xl bg-ink p-4 text-sm text-white"><span className="flex items-center gap-2"><Bot className="h-5 w-5 text-lime" /><b className="text-lime">{data.stats.aiDrafts}</b> AI-generated plan{data.stats.aiDrafts > 1 ? 's' : ''} waiting for your review</span><span className="font-semibold text-lime">Review →</span></Link>}
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard tone="dark" label="Earnings this month" value={data.stats.monthEarnings} format={inrCompact} icon={IndianRupee} hint="Salary + PT commission" />
            <StatCard label="Assigned members" value={data.stats.members} icon={Users} />
            <StatCard label="Classes today" value={data.stats.todayClasses} icon={CalendarDays} />
            <StatCard label="Pending requests" value={data.stats.pendingRequests} icon={Clock} hint="Bookings & PT sessions" />
            <StatCard label="Upcoming PT sessions" value={data.stats.upcomingSessions} icon={CalendarClock} />
            <StatCard label="Sessions this month" value={data.stats.monthSessions} icon={ClipboardCheck} />
            <StatCard label="Rating" value={data.stats.rating} format={(v) => `★ ${v.toFixed(1)}`} icon={Star} hint={`${data.stats.reviewCount} reviews`} />
            <StatCard label="AI drafts" value={data.stats.aiDrafts} icon={Bot} />
          </Stagger>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2"><CardHeader title="Today's classes" action={<Link to="/trainer/schedule" className="text-xs font-semibold text-slate-500 hover:text-ink">Full schedule →</Link>} />
              <ul className="space-y-2 p-4">{data.todayClasses.length === 0 && <li className="py-8 text-center text-sm text-slate-500">No classes today – enjoy the rest day!</li>}{data.todayClasses.map((s) => <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-soft p-3"><span className="rounded-xl bg-ink px-3 py-2 text-center text-xs font-bold text-lime">{fmtTime(s.startsAt)}</span><div className="flex-1"><p className="font-semibold">{s.class.name}</p><p className="text-xs text-slate-500">{s.class.category} · {s.class.location}</p></div><div className="w-24 text-right text-xs"><p className="font-semibold">{s.bookedCount}/{s.capacity}</p><ProgressBar value={s.bookedCount} max={s.capacity} tone="lime" className="mt-1" /></div></li>)}</ul></Card>
            <Card><CardHeader title="Upcoming PT sessions" /><ul className="space-y-1 p-3">{data.upcomingPt.length === 0 && <li className="py-6 text-center text-sm text-slate-500">None scheduled</li>}{data.upcomingPt.map((s) => <li key={s.id} className="flex items-center gap-3 rounded-xl p-2 hover:bg-soft"><Avatar name={s.member.user.name} src={s.member.user.avatarUrl} size="sm" /><div className="flex-1"><p className="text-sm font-semibold">{s.member.user.name}</p><p className="text-xs text-slate-500">{fmtDateTime(s.startsAt)}</p></div></li>)}</ul></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard className="lg:col-span-2" title="Sessions taught" subtitle="Last 14 days" data={data.activitySeries} columns={[{ key: 'label', header: 'Day' }, { key: 'value', header: 'Classes' }]}><Bars data={data.activitySeries} x="label" bars={[{ key: 'value', name: 'Classes' }]} /></ChartCard>
            <Card><CardHeader title="Latest reviews" /><ul className="space-y-3 p-4">{data.reviews.map((r) => <li key={r.id} className="text-sm"><Stars value={r.rating} /><p className="mt-1">{r.comment}</p><p className="text-xs text-slate-400">{r.author.name} · {timeAgo(r.createdAt)}</p></li>)}{data.reviews.length === 0 && <li className="text-sm text-slate-500">No reviews yet</li>}</ul></Card>
          </div>
        </div>
      )}
    </Async>
  );
}

// ───────── Profile ─────────
export function Profile() {
  const { data, loading, reload } = useApi('/trainer/profile');
  const specs = useApi('/specializations');
  const branches = useApi('/trainer/branches');
  const avail = useApi('/trainer/availability');
  const { user, reloadUser } = useAuth();
  const [f, setF] = useState(null);
  const [acct, setAcct] = useState(null);
  const [slots, setSlots] = useState(null);
  const [leave, setLeave] = useState(null);
  const { run, busy } = useAction();
  if (loading || !data) return null;
  const v = f || { headline: data.headline || '', bio: data.bio || '', experienceYears: data.experienceYears, certifications: data.certifications.join(', '), languages: data.languages.join(', '), sessionFee: fromPaise(data.sessionFee), specializationIds: data.specializations.map((s) => s.id), branchId: data.branchId || '', instagram: data.socialLinks?.instagram || '', youtube: data.socialLinks?.youtube || '' };
  const a = acct || { name: user.name, phone: user.phone || '', avatarUrl: user.avatarUrl || '' };
  const s = slots || avail.data?.slots || [];
  const save = async () => {
    await run(() => api.put('/trainer/profile', { headline: v.headline, bio: v.bio, experienceYears: Number(v.experienceYears), certifications: v.certifications.split(',').map((x) => x.trim()).filter(Boolean), languages: v.languages.split(',').map((x) => x.trim()).filter(Boolean), sessionFee: toPaise(v.sessionFee), specializationIds: v.specializationIds, branchId: v.branchId || null, socialLinks: { instagram: v.instagram, youtube: v.youtube } }), { success: 'Profile saved' });
    if (acct) { await api.patch('/auth/profile', a); await reloadUser(); }
    setF(null); setAcct(null); reload();
  };
  return (
    <div className="space-y-5">
      <PageHeader title="My profile" subtitle="This is what members see when they discover you." actions={<Link to={`/trainers/${data.id}`} target="_blank"><Button variant="outline">View public profile</Button></Link>} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-4 p-6 lg:col-span-2">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Display name"><Input value={a.name} onChange={(e) => setAcct({ ...a, name: e.target.value })} /></Field>
            <Field label="Phone"><Input value={a.phone} onChange={(e) => setAcct({ ...a, phone: e.target.value })} /></Field>
            <MediaInput label="Profile picture" value={a.avatarUrl} onChange={(x) => setAcct({ ...a, avatarUrl: x })} />
            <Field label="Headline"><Input value={v.headline} onChange={(e) => setF({ ...v, headline: e.target.value })} placeholder="Strength & physique coach" /></Field>
            <Field label="Biography" className="md:col-span-2"><Textarea rows={4} value={v.bio} onChange={(e) => setF({ ...v, bio: e.target.value })} /></Field>
            <Field label="Years of experience"><Input type="number" value={v.experienceYears} onChange={(e) => setF({ ...v, experienceYears: e.target.value })} /></Field>
            <Field label="Training fee per session (₹)"><Input type="number" value={v.sessionFee} onChange={(e) => setF({ ...v, sessionFee: e.target.value })} /></Field>
            <Field label="Certifications (comma separated)"><Input value={v.certifications} onChange={(e) => setF({ ...v, certifications: e.target.value })} /></Field>
            <Field label="Languages (comma separated)"><Input value={v.languages} onChange={(e) => setF({ ...v, languages: e.target.value })} /></Field>
            <Field label="Gym branch"><Select value={v.branchId} onChange={(e) => setF({ ...v, branchId: e.target.value })} placeholder="Any" options={(branches.data || []).map((b) => ({ value: b.id, label: b.name }))} /></Field>
            <Field label="Instagram"><Input value={v.instagram} onChange={(e) => setF({ ...v, instagram: e.target.value })} /></Field>
          </div>
          <Field label="Teaching categories"><ChipSelect options={(specs.data || []).map((x) => ({ value: x.id, label: x.name }))} value={v.specializationIds} onChange={(ids) => setF({ ...v, specializationIds: ids })} /></Field>
          <Button loading={busy} onClick={save} disabled={!f && !acct}>Save profile</Button>
        </Card>
        <div className="space-y-5">
          <Card className="p-5 text-center"><Avatar name={user.name} src={user.avatarUrl} size="xl" className="mx-auto" /><p className="mt-3 text-lg font-bold">{user.name}</p><p className="text-sm text-slate-500">{data.headline}</p><div className="mt-2 flex items-center justify-center gap-2"><Stars value={data.rating} /><span className="text-sm text-slate-500">{data.rating} ({data.reviewCount})</span></div><StatusBadge status={data.status} /></Card>
          <Card className="p-5">
            <div className="flex items-center justify-between"><p className="font-bold">Availability</p><Button size="sm" variant="outline" icon={Plus} onClick={() => setSlots([...s, { dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }])}>Slot</Button></div>
            <div className="mt-3 space-y-2">{s.map((x, i) => <div key={i} className="flex items-center gap-1.5"><Select value={x.dayOfWeek} onChange={(e) => setSlots(s.map((y, j) => (j === i ? { ...y, dayOfWeek: Number(e.target.value) } : y)))} options={DAYS.map((d, k) => ({ value: k, label: d }))} className="!w-20 !px-2" /><Input type="time" value={x.startTime} onChange={(e) => setSlots(s.map((y, j) => (j === i ? { ...y, startTime: e.target.value } : y)))} className="!px-2" /><Input type="time" value={x.endTime} onChange={(e) => setSlots(s.map((y, j) => (j === i ? { ...y, endTime: e.target.value } : y)))} className="!px-2" /><button aria-label="Remove" onClick={() => setSlots(s.filter((_, j) => j !== i))} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></div>)}</div>
            {slots && <Button size="sm" className="mt-3" loading={busy} onClick={async () => { await run(() => api.put('/trainer/availability', { slots: s.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })) }), { success: 'Availability saved' }); setSlots(null); avail.reload(); }}>Save availability</Button>}
          </Card>
          <Card className="p-5">
            <div className="flex items-center justify-between"><p className="font-bold">Leave</p><Button size="sm" variant="outline" icon={CalendarX} onClick={() => setLeave({ startDate: isoDate(), endDate: isoDate(), reason: '' })}>Request</Button></div>
            <ul className="mt-3 space-y-2 text-sm">{avail.data?.leaves.map((l) => <li key={l.id} className="flex justify-between"><span>{fmtDate(l.startDate)} – {fmtDate(l.endDate)}</span><StatusBadge status={l.status} /></li>)}{avail.data?.leaves.length === 0 && <li className="text-slate-500">No leave requests.</li>}</ul>
          </Card>
        </div>
      </div>
      <Modal open={Boolean(leave)} onClose={() => setLeave(null)} title="Request leave" size="sm" footer={<Button loading={busy} onClick={async () => { await run(() => api.post('/trainer/leaves', leave), { success: 'Leave requested' }); setLeave(null); avail.reload(); }}>Submit</Button>}>
        {leave && <div className="space-y-4"><Field label="From"><Input type="date" value={leave.startDate} onChange={(e) => setLeave({ ...leave, startDate: e.target.value })} /></Field><Field label="To"><Input type="date" value={leave.endDate} onChange={(e) => setLeave({ ...leave, endDate: e.target.value })} /></Field><Field label="Reason"><Input value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></Field></div>}
      </Modal>
    </div>
  );
}

// ───────── Classes ─────────
export function Classes() {
  const { data, loading, reload } = useApi('/trainer/classes');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [roster, setRoster] = useState(null);
  const { run, busy } = useAction();
  const save = async () => {
    const body = classPayload(edit);
    const r = await run(() => (edit.id ? api.put(`/trainer/classes/${edit.id}`, body) : api.post('/trainer/classes', body)), { success: edit.id ? 'Class updated' : 'Class created & scheduled' });
    if (r.data.scheduling?.conflicts?.length) alert(`${r.data.scheduling.conflicts.length} session(s) skipped because of conflicts:\n${r.data.scheduling.conflicts.map((c) => `${fmtDateTime(c.startsAt)} – ${c.reason}`).join('\n')}`);
    setEdit(null); reload();
  };
  return (
    <div className="space-y-5">
      <PageHeader title="My classes" subtitle="Create classes, manage seats, waiting lists and attendance." actions={<Button icon={Plus} onClick={() => setEdit({ ...blankClass })}>Create class</Button>} />
      {loading ? null : data?.length === 0 ? <Card><EmptyState icon={CalendarDays} title="No classes yet" body="Create your first class – daily, weekly or monthly schedules are generated automatically." action={<Button onClick={() => setEdit({ ...blankClass })}>Create class</Button>} /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((c) => (
            <Card key={c.id} className="overflow-hidden">
              <div className="relative h-32"><SmartImage src={c.coverUrl} alt={c.name} className="h-full w-full" /><div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" /><div className="absolute bottom-3 left-4 text-white"><p className="text-lg font-bold">{c.name}</p><p className="text-xs text-white/70">{c.category} · {titleCase(c.difficulty)}</p></div>{c.fee > 0 && <Badge tone="lime" className="absolute right-3 top-3">{inr(c.fee)}</Badge>}</div>
              <div className="space-y-3 p-4">
                <p className="text-sm text-slate-600">{c.recurrence === 'WEEKLY' ? c.daysOfWeek.map((d) => DAYS[d]).join(', ') : titleCase(c.recurrence)} · {c.startTime}–{c.endTime} · {c.maxParticipants} seats{c.requiresApproval && ' · approval'}</p>
                <ul className="space-y-1.5">{c.schedules.map((s) => <li key={s.id}><button onClick={() => setRoster(s.id)} className="flex w-full items-center justify-between rounded-xl bg-soft px-3 py-2 text-left text-xs hover:ring-2 hover:ring-lime"><span className="font-semibold">{fmtDay(s.startsAt)} · {fmtTime(s.startsAt)}</span><span>{s.bookedCount}/{s.capacity}{s._count.waitlist > 0 && ` · +${s._count.waitlist} waiting`}</span></button></li>)}{c.schedules.length === 0 && <li className="text-xs text-slate-400">No upcoming sessions.</li>}</ul>
                <div className="flex gap-2"><Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit({ ...c })}>Edit</Button><Button size="sm" variant="ghost" icon={CalendarPlus} onClick={async () => { const r = await run(() => api.post(`/trainer/classes/${c.id}/schedules`, { days: 28 })); alert(`${r.data.created} new session(s) added${r.data.conflicts.length ? `, ${r.data.conflicts.length} skipped (conflicts)` : ''}.`); reload(); }}>Extend</Button><Button size="sm" variant="ghost" icon={Trash2} onClick={() => setDel(c)} aria-label="Delete" /></div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit class' : 'Create class'} size="lg" footer={<Button loading={busy} onClick={save} disabled={!edit?.name}>Save class</Button>}>{edit && <ClassForm value={edit} onChange={setEdit} />}</Modal>
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} danger title={`Delete ${del?.name}?`} body="Upcoming sessions are cancelled and booked members are notified (paid bookings are refunded)." confirmLabel="Delete" busy={busy} onConfirm={async () => { await run(() => api.delete(`/trainer/classes/${del.id}`), { success: 'Class deleted' }); setDel(null); reload(); }} />
      <SessionRoster id={roster} onClose={() => { setRoster(null); reload(); }} />
    </div>
  );
}

function SessionRoster({ id, onClose }) {
  const { data: s, loading, reload } = useApi(id ? `/trainer/schedules/${id}` : null);
  const [present, setPresent] = useState([]);
  const [announce, setAnnounce] = useState(null);
  const [resched, setResched] = useState(null);
  const [cancel, setCancel] = useState(false);
  const { run, busy } = useAction();
  return (
    <Drawer open={Boolean(id)} onClose={onClose} title={s ? `${s.class.name} · ${fmtDateTime(s.startsAt)}` : 'Session'}>
      {loading || !s ? <p className="text-sm text-slate-500">Loading…</p> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={s.status} /><Badge>{s.bookings.filter((b) => b.status !== 'PENDING').length}/{s.capacity} booked</Badge>{s.waitlist.length > 0 && <Badge tone="amber">{s.waitlist.length} waiting</Badge>}</div>
          {s.status === 'SCHEDULED' && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" icon={Megaphone} onClick={() => setAnnounce({ title: '', body: '' })}>Announce</Button><Button size="sm" variant="outline" icon={CalendarClock} onClick={() => setResched({ startsAt: toLocalInput(s.startsAt), note: '' })}>Reschedule</Button><Button size="sm" variant="outline" icon={CheckCircle2} onClick={async () => { await run(() => api.patch(`/trainer/schedules/${s.id}`, { action: 'complete' }), { success: 'Session completed' }); reload(); }}>Complete</Button><Button size="sm" variant="danger" icon={XCircle} onClick={() => setCancel(true)}>Cancel session</Button></div>}
          <Card className="flex items-center gap-4 p-4"><QRCodeSVG value={`FITCORE-CLASS:${s.id}`} size={88} /><p className="text-sm text-slate-600">Show this QR at the start of class – members scan it in the app to check in (opens 30 min before start).</p></Card>
          <Card className="p-4">
            <div className="flex items-center justify-between"><p className="font-bold">Enrolled members</p>{present.length > 0 && <Button size="sm" variant="lime" icon={ClipboardCheck} loading={busy} onClick={async () => { await run(() => api.post(`/trainer/schedules/${s.id}/attendance`, { memberIds: present }), { success: (r) => `${r.data.marked} marked present` }); setPresent([]); reload(); }}>Mark {present.length} present</Button>}</div>
            <ul className="mt-3 divide-y divide-slate-100">{s.bookings.length === 0 && <li className="py-4 text-center text-sm text-slate-500">No bookings yet.</li>}{s.bookings.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-2.5">
                {['CONFIRMED', 'NO_SHOW'].includes(b.status) && <input type="checkbox" className="h-4 w-4 accent-ink" checked={present.includes(b.memberId)} onChange={(e) => setPresent(e.target.checked ? [...present, b.memberId] : present.filter((x) => x !== b.memberId))} aria-label={`Mark ${b.member.user.name} present`} />}
                <Avatar name={b.member.user.name} src={b.member.user.avatarUrl} size="sm" /><span className="flex-1 text-sm font-semibold">{b.member.user.name}</span><StatusBadge status={b.status} />
                {b.status === 'PENDING' && <><Button size="sm" onClick={async () => { await run(() => api.patch(`/trainer/bookings/${b.id}`, { status: 'CONFIRMED' }), { success: 'Approved' }); reload(); }}>Approve</Button><Button size="sm" variant="ghost" onClick={async () => { await run(() => api.patch(`/trainer/bookings/${b.id}`, { status: 'REJECTED' }), { success: 'Rejected' }); reload(); }}>Reject</Button></>}
              </li>
            ))}</ul>
          </Card>
          {s.waitlist.length > 0 && <Card className="p-4"><p className="font-bold">Waiting list</p><ol className="mt-2 space-y-1 text-sm">{s.waitlist.map((w) => <li key={w.id}>#{w.position} {w.member.user.name}{w.notifiedAt && <span className="text-xs text-slate-400"> · notified {timeAgo(w.notifiedAt)}</span>}</li>)}</ol></Card>}
        </div>
      )}
      <Modal open={Boolean(announce)} onClose={() => setAnnounce(null)} title="Announce to class" size="sm" footer={<Button loading={busy} onClick={async () => { await run(() => api.post(`/trainer/schedules/${id}/announce`, announce), { success: (r) => `Sent to ${r.data.recipients} members` }); setAnnounce(null); }}>Send</Button>}>
        {announce && <div className="space-y-3"><Field label="Title"><Input value={announce.title} onChange={(e) => setAnnounce({ ...announce, title: e.target.value })} /></Field><Field label="Message"><Textarea value={announce.body} onChange={(e) => setAnnounce({ ...announce, body: e.target.value })} /></Field></div>}
      </Modal>
      <Modal open={Boolean(resched)} onClose={() => setResched(null)} title="Reschedule session" size="sm" footer={<Button loading={busy} onClick={async () => { await run(() => api.patch(`/trainer/schedules/${id}`, { action: 'reschedule', startsAt: new Date(resched.startsAt).toISOString(), note: resched.note }), { success: 'Rescheduled – members notified' }); setResched(null); reload(); }}>Save</Button>}>
        {resched && <div className="space-y-3"><Field label="New start time"><Input type="datetime-local" value={resched.startsAt} onChange={(e) => setResched({ ...resched, startsAt: e.target.value })} /></Field><Field label="Note to members"><Input value={resched.note} onChange={(e) => setResched({ ...resched, note: e.target.value })} /></Field></div>}
      </Modal>
      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} danger title="Cancel this session?" body="All booked members are notified and paid bookings are refunded." confirmLabel="Cancel session" busy={busy} onConfirm={async () => { await run(() => api.patch(`/trainer/schedules/${id}`, { action: 'cancel' }), { success: 'Session cancelled' }); setCancel(false); reload(); }} />
    </Drawer>
  );
}

// ───────── Schedule ─────────
export function Schedule() {
  const [offset, setOffset] = useState(0);
  const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() + offset * 7);
  const to = new Date(from); to.setDate(to.getDate() + 7);
  const { data, reload } = useApi('/trainer/schedule', { from: from.toISOString(), to: to.toISOString() });
  const sessions = useApi('/trainer/sessions', { status: 'REQUESTED' });
  const [roster, setRoster] = useState(null);
  const { run, busy } = useAction();
  const items = [...(data?.classes || []), ...(data?.sessions || []).map((s) => ({ ...s, title: `PT · ${s.member.user.name}`, pt: true }))];
  const act = async (id, action) => { await run(() => api.patch(`/trainer/sessions/${id}`, { action }), { success: `Session ${action}ed`.replace('eed', 'ed') }); sessions.reload(); reload(); };
  return (
    <div className="space-y-5">
      <PageHeader title="Schedule" subtitle="Classes and personal training in one calendar. Conflicts are blocked automatically." actions={<><Button variant="outline" icon={Download} onClick={() => downloadFile('/calendar.ics', 'fitcore-schedule.ics')}>Export to Google Calendar</Button></>} />
      {sessions.data?.length > 0 && <Card className="p-5"><p className="font-bold">Session requests</p><ul className="mt-3 space-y-2">{sessions.data.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-3 text-sm"><span className="flex items-center gap-2"><Avatar name={s.member.user.name} size="xs" /><b>{s.member.user.name}</b> · {titleCase(s.type)} · {fmtDateTime(s.startsAt)}{s.notes && <span className="text-slate-500">“{s.notes}”</span>}</span><span className="flex gap-2"><Button size="sm" loading={busy} onClick={() => act(s.id, 'accept')}>Accept</Button><Button size="sm" variant="outline" onClick={() => act(s.id, 'reject')}>Decline</Button></span></li>)}</ul></Card>}
      <div className="flex items-center gap-2"><Button size="sm" variant="outline" onClick={() => setOffset(offset - 1)}>← Prev</Button><Button size="sm" variant="ghost" onClick={() => setOffset(0)}>This week</Button><Button size="sm" variant="outline" onClick={() => setOffset(offset + 1)}>Next →</Button></div>
      <WeekScheduleFrom from={from} items={items} onSelect={(s) => (s.pt ? null : setRoster(s.id))} />
      <PtList onAct={act} busy={busy} />
      <SessionRoster id={roster} onClose={() => { setRoster(null); reload(); }} />
    </div>
  );
}

function WeekScheduleFrom({ from, items, onSelect }) {
  const days = [...Array(7)].map((_, i) => { const d = new Date(from); d.setDate(d.getDate() + i); return d; });
  return (
    <div className="grid gap-3 md:grid-cols-7">{days.map((d) => {
      const list = items.filter((s) => new Date(s.startsAt).toDateString() === d.toDateString()).sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
      return <div key={d.toISOString()} className="min-h-32 rounded-2xl bg-white p-2 ring-1 ring-slate-200"><p className={cn('mb-2 rounded-xl px-2 py-1 text-xs font-bold', d.toDateString() === new Date().toDateString() ? 'bg-ink text-lime' : 'text-slate-500')}>{fmtDay(d)}</p>
        <div className="space-y-1.5">{list.map((s) => <button key={s.id} onClick={() => onSelect(s)} className={cn('w-full rounded-xl p-2 text-left text-xs', s.pt ? 'bg-sky-50 ring-1 ring-sky-200' : s.status === 'CANCELLED' ? 'bg-slate-100 text-slate-400 line-through' : 'bg-lime/20 hover:ring-2 hover:ring-lime')}><p className="font-bold">{fmtTime(s.startsAt)}</p><p className="truncate font-semibold">{s.class?.name || s.title}</p>{!s.pt && <p className="text-[10px] text-slate-500">{s.bookedCount}/{s.capacity}</p>}{s.pt && <StatusBadge status={s.status} />}</button>)}</div></div>;
    })}</div>
  );
}

function PtList({ onAct, busy }) {
  const { data } = useApi('/trainer/sessions', { status: 'ACCEPTED' });
  if (!data?.length) return null;
  return (
    <Card className="p-5"><p className="font-bold">Accepted PT sessions</p><ul className="mt-3 divide-y divide-slate-100">{data.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"><span><b>{s.member.user.name}</b> · {fmtDateTime(s.startsAt)} · {s.fee ? `${inr(s.fee)} ${s.isPaid ? '(paid)' : '(unpaid)'}` : 'Free consultation'}</span><span className="flex gap-2">{new Date(s.startsAt) < new Date() && <Button size="sm" variant="lime" loading={busy} onClick={() => onAct(s.id, 'complete')}>Mark complete</Button>}<Button size="sm" variant="ghost" onClick={() => onAct(s.id, 'cancel')}>Cancel</Button></span></li>)}</ul></Card>
  );
}

// ───────── Members ─────────
export function Members() {
  const { data, loading } = useApi('/trainer/members');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);
  const rows = (data || []).filter((m) => m.user.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-5">
      <PageHeader title="My members" subtitle="Clients assigned to you – goals, plans and progress." />
      <DataTable loading={loading} rows={rows} onRowClick={(m) => setSelected(m.id)} toolbar={<SearchInput value={q} onChange={setQ} className="md:w-72" />} empty={<EmptyState icon={Users} title="No assigned members yet" body="Your gym admin assigns members to you." />}
        columns={[
          { key: 'name', header: 'Member', render: (m) => <div className="flex items-center gap-3"><Avatar name={m.user.name} src={m.user.avatarUrl} size="sm" /><div><p className="font-semibold text-ink">{m.user.name}</p><p className="text-xs text-slate-500">{m.goal}</p></div></div> },
          { key: 'weight', header: 'Weight', render: (m) => { const [a, b] = m.measurements; if (!a) return '—'; const d = b ? +(a.weightKg - b.weightKg).toFixed(1) : 0; return <span>{a.weightKg} kg {d !== 0 && <span className={cn('text-xs', d < 0 ? 'text-emerald-600' : 'text-amber-600')}>{d > 0 ? '+' : ''}{d}</span>}</span>; } },
          { key: 'target', header: 'Target', render: (m) => (m.measurements[0]?.targetWeightKg ? `${m.measurements[0].targetWeightKg} kg` : '—'), hideOnMobile: true },
          { key: 'plan', header: 'Workout plan', render: (m) => m.workouts[0]?.plan.title || <span className="text-slate-400">None</span> },
          { key: 'att', header: 'Check-ins (30d)', render: (m) => m._count.attendance },
          { key: 'wk', header: 'Exercises done (30d)', render: (m) => m._count.workoutLogs, hideOnMobile: true },
          { key: 'level', header: 'Level', render: (m) => <StatusBadge status={m.experienceLevel} />, hideOnMobile: true },
        ]} />
      <MemberDetail id={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function MemberDetail({ id, onClose }) {
  const { data: m, loading, reload } = useApi(id ? `/trainer/members/${id}` : null);
  const plans = useApi(id ? '/trainer/workouts' : null);
  const nplans = useApi(id ? '/trainer/nutrition' : null);
  const [meas, setMeas] = useState(null);
  const [assign, setAssign] = useState('');
  const [nAssign, setNAssign] = useState('');
  const { run, busy } = useAction();
  return (
    <Drawer open={Boolean(id)} onClose={onClose} title={m?.user.name || 'Member'} width="max-w-3xl">
      {loading || !m ? <p className="text-sm text-slate-500">Loading…</p> : (
        <div className="space-y-5">
          <Card className="flex flex-wrap items-center gap-4 p-5"><Avatar name={m.user.name} src={m.user.avatarUrl} size="lg" /><div className="flex-1"><p className="text-lg font-bold">{m.user.name}</p><p className="text-sm text-slate-500">Goal: {m.goal || '—'} · {titleCase(m.experienceLevel)} · {m.heightCm ? `${m.heightCm} cm` : ''}</p>{m.medicalNotes && <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800">⚠ {m.medicalNotes}</p>}</div><Link to={`/trainer/messages?with=${m.user.id}`}><Button size="sm" variant="outline">Message</Button></Link></Card>
          <ChartCard title="Weight progress" data={m.measurements.map((x) => ({ date: fmtDate(x.date, { day: 'numeric', month: 'short' }), weight: x.weightKg, target: x.targetWeightKg }))} columns={[{ key: 'date', header: 'Date' }, { key: 'weight', header: 'Weight (kg)' }, { key: 'target', header: 'Target' }]} height={220}
            action={<Button size="sm" icon={Plus} onClick={() => setMeas({ weightKg: m.measurements.at(-1)?.weightKg || '', bodyFatPct: '', waistCm: '', chestCm: '', armsCm: '', hipsCm: '', thighsCm: '', targetWeightKg: m.measurements.at(-1)?.targetWeightKg || '', notes: '' })}>Log</Button>}>
            <Lines data={m.measurements.map((x) => ({ date: fmtDate(x.date, { day: 'numeric', month: 'short' }), weight: x.weightKg }))} x="date" lines={[{ key: 'weight', name: 'Weight (kg)' }]} />
          </ChartCard>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5"><p className="font-bold">Workout plans</p><ul className="mt-2 space-y-1.5 text-sm">{m.workouts.map((w) => <li key={w.id} className="flex justify-between"><span>{w.plan.title}</span><StatusBadge status={w.status} /></li>)}</ul>
              <div className="mt-3 flex gap-2"><Select value={assign} onChange={(e) => setAssign(e.target.value)} placeholder="Assign a plan…" options={(plans.data || []).filter((p) => p.aiApproved).map((p) => ({ value: p.id, label: p.title }))} /><Button size="sm" disabled={!assign} loading={busy} onClick={async () => { await run(() => api.post(`/trainer/workouts/${assign}/assign`, { memberIds: [m.id] }), { success: 'Plan assigned' }); setAssign(''); reload(); }}>Assign</Button></div></Card>
            <Card className="p-5"><p className="font-bold">Nutrition</p>{m.nutritionPlans[0] ? <p className="mt-2 text-sm">{m.nutritionPlans[0].title} · {m.nutritionPlans[0].dailyCalories} kcal</p> : <p className="mt-2 text-sm text-slate-500">No meal plan.</p>}
              <p className="mt-1 text-xs text-slate-500">Logged last 7 days: {Math.round(m.foodLogs.reduce((s, l) => s + l.calories, 0) / 7)} kcal/day avg</p>
              <div className="mt-3 flex gap-2"><Select value={nAssign} onChange={(e) => setNAssign(e.target.value)} placeholder="Assign a meal plan…" options={(nplans.data || []).map((p) => ({ value: p.id, label: p.title }))} /><Button size="sm" disabled={!nAssign} loading={busy} onClick={async () => { await run(() => api.post(`/trainer/nutrition/${nAssign}/assign`, { memberId: m.id }), { success: 'Meal plan assigned' }); setNAssign(''); reload(); }}>Assign</Button></div></Card>
          </div>
          <Card className="p-5"><p className="font-bold">Attendance (30 days)</p><div className="mt-3 flex gap-1">{m.attendanceSeries.map((d) => <span key={d.key} title={`${d.label}: ${d.value}`} className={cn('h-8 flex-1 rounded-md', d.value ? 'bg-ink' : 'bg-slate-100')} />)}</div></Card>
          <Card className="p-5"><p className="font-bold">Workout history</p><ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto text-sm scrollbar-thin">{m.workoutLogs.map((l) => <li key={l.id} className="flex justify-between py-1.5"><span>{l.workoutExercise.exercise.name}</span><span className="text-slate-500">{l.setsDone}×{l.repsDone ?? '-'}{l.weightKg ? ` @ ${l.weightKg}kg` : ''} · {fmtDate(l.date)}</span></li>)}{m.workoutLogs.length === 0 && <li className="py-2 text-slate-500">No logs yet.</li>}</ul></Card>
          {m.photos.length > 0 && <Card className="p-5"><p className="font-bold">Progress photos</p><div className="mt-3 grid grid-cols-3 gap-2">{m.photos.map((p) => <SmartImage key={p.id} src={p.url} alt={p.caption || 'Progress photo'} className="aspect-square rounded-xl" />)}</div></Card>}
          <Card className="p-5"><p className="font-bold">Milestones</p><div className="mt-2 flex flex-wrap gap-2">{m.achievements.map((a) => <Badge key={a.achievementId} tone="lime"><Award className="h-3 w-3" />{a.achievement.name}</Badge>)}{m.achievements.length === 0 && <p className="text-sm text-slate-500">None yet.</p>}</div></Card>
        </div>
      )}
      <Modal open={Boolean(meas)} onClose={() => setMeas(null)} title="Log body measurements" footer={<Button loading={busy} onClick={async () => { const body = Object.fromEntries(Object.entries(meas).filter(([, v]) => v !== '').map(([k, v]) => [k, k === 'notes' ? v : Number(v)])); await run(() => api.post(`/trainer/members/${id}/measurements`, body), { success: 'Measurements saved' }); setMeas(null); reload(); }} disabled={!meas?.weightKg}>Save</Button>}>
        {meas && <div className="grid grid-cols-2 gap-3">{[['weightKg', 'Weight (kg) *'], ['targetWeightKg', 'Target (kg)'], ['bodyFatPct', 'Body fat %'], ['waistCm', 'Waist (cm)'], ['chestCm', 'Chest (cm)'], ['hipsCm', 'Hips (cm)'], ['armsCm', 'Arms (cm)'], ['thighsCm', 'Thighs (cm)']].map(([k, l]) => <Field key={k} label={l}><Input type="number" step="0.1" value={meas[k]} onChange={(e) => setMeas({ ...meas, [k]: e.target.value })} /></Field>)}<Field label="Notes" className="col-span-2"><Input value={meas.notes} onChange={(e) => setMeas({ ...meas, notes: e.target.value })} /></Field></div>}
      </Modal>
    </Drawer>
  );
}

// ───────── Exercise library ─────────
export function Exercises() {
  const [f, setF] = useState({ q: '', muscle: '', categoryId: '', difficulty: '' });
  const dq = useDebounce(f.q);
  const { data, loading, reload } = useApi('/trainer/exercises', { ...Object.fromEntries(Object.entries({ ...f, q: dq }).filter(([, v]) => v)) });
  const cats = useApi('/trainer/exercise-categories');
  const { user } = useAuth();
  const [view, setView] = useState(null);
  const [edit, setEdit] = useState(null);
  const { run, busy } = useAction();
  const save = async () => {
    const body = { ...edit, secondaryMuscles: edit.secondaryMuscles.split(',').map((x) => x.trim()).filter(Boolean), equipment: edit.equipment.split(',').map((x) => x.trim()).filter(Boolean) };
    const { id, ...rest } = body;
    await run(() => (id ? api.put(`/trainer/exercises/${id}`, rest) : api.post('/trainer/exercises', rest)), { success: 'Exercise saved' });
    setEdit(null); reload();
  };
  const MUSCLES = ['Chest', 'Back', 'Legs', 'Shoulders', 'Biceps', 'Triceps', 'Core', 'Glutes', 'Cardio', 'Full Body'];
  return (
    <div className="space-y-5">
      <PageHeader title="Exercise library" subtitle="Platform exercises plus your gym's own. Use them in workout plans." actions={<Button icon={Plus} onClick={() => setEdit({ name: '', categoryId: cats.data?.[0]?.id, targetMuscle: 'Chest', secondaryMuscles: '', equipment: '', difficulty: 'BEGINNER', instructions: '', commonMistakes: '', safetyTips: '', imageUrl: '', videoUrl: '' })}>Add exercise</Button>} />
      <Card className="grid gap-2 p-3 md:grid-cols-4">
        <SearchInput value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Search exercises" />
        <Select value={f.muscle} onChange={(e) => setF({ ...f, muscle: e.target.value })} placeholder="All muscles" options={MUSCLES.map((m) => ({ value: m, label: m }))} />
        <Select value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })} placeholder="All categories" options={(cats.data || []).map((c) => ({ value: c.id, label: c.name }))} />
        <Select value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })} placeholder="Any level" options={['BEGINNER', 'INTERMEDIATE', 'ADVANCED']} />
      </Card>
      {loading ? null : data?.length === 0 ? <Card><EmptyState icon={Search} title="No exercises match" /></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{data.map((e) => (
          <Card key={e.id} hover className="cursor-pointer overflow-hidden" onClick={() => setView(e)}>
            <SmartImage src={e.imageUrl} alt={e.name} className="h-36 w-full" />
            <div className="p-4"><div className="flex items-start justify-between gap-2"><p className="font-bold">{e.name}</p>{e.gymId && <Badge tone="lime">Gym</Badge>}</div><p className="text-xs text-slate-500">{e.targetMuscle} · {e.category.name}</p><div className="mt-2 flex flex-wrap gap-1"><StatusBadge status={e.difficulty} />{e.equipment.slice(0, 2).map((q) => <Badge key={q}>{q}</Badge>)}</div></div>
          </Card>
        ))}</div>
      )}
      <Modal open={Boolean(view)} onClose={() => setView(null)} title={view?.name} subtitle={view && `${view.targetMuscle}${view.secondaryMuscles.length ? ` · ${view.secondaryMuscles.join(', ')}` : ''}`} size="lg" footer={view?.gymId === user.gymId && <Button variant="outline" icon={Pencil} onClick={() => { setEdit({ ...view, secondaryMuscles: view.secondaryMuscles.join(', '), equipment: view.equipment.join(', '), imageUrl: view.imageUrl || '', videoUrl: view.videoUrl || '', commonMistakes: view.commonMistakes || '', safetyTips: view.safetyTips || '' }); setView(null); }}>Edit</Button>}>
        {view && <div className="space-y-4">
          {view.videoUrl ? <VideoEmbed url={view.videoUrl} title={view.name} /> : <SmartImage src={view.imageUrl} alt={view.name} className="h-60 w-full rounded-2xl" />}
          <div className="flex flex-wrap gap-2"><StatusBadge status={view.difficulty} /><Badge>{view.category.name}</Badge>{view.equipment.map((q) => <Badge key={q} tone="blue">{q}</Badge>)}</div>
          <div><p className="label">Instructions</p><p className="text-sm text-slate-700">{view.instructions}</p></div>
          {view.commonMistakes && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><b>Common mistakes:</b> {view.commonMistakes}</div>}
          {view.safetyTips && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"><b>Safety:</b> {view.safetyTips}</div>}
        </div>}
      </Modal>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit exercise' : 'New exercise'} size="lg" footer={<>{edit?.id && <Button variant="danger" icon={Trash2} onClick={async () => { await run(() => api.delete(`/trainer/exercises/${edit.id}`), { success: 'Deleted' }); setEdit(null); reload(); }}>Delete</Button>}<Button loading={busy} onClick={save} disabled={!edit?.name || (edit?.instructions || '').length < 5}>Save</Button></>}>
        {edit && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Category"><Select value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })} options={(cats.data || []).map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Target muscle"><Select value={edit.targetMuscle} onChange={(e) => setEdit({ ...edit, targetMuscle: e.target.value })} options={MUSCLES.map((m) => ({ value: m, label: m }))} /></Field>
          <Field label="Difficulty"><Select value={edit.difficulty} onChange={(e) => setEdit({ ...edit, difficulty: e.target.value })} options={['BEGINNER', 'INTERMEDIATE', 'ADVANCED']} /></Field>
          <Field label="Secondary muscles"><Input value={edit.secondaryMuscles} onChange={(e) => setEdit({ ...edit, secondaryMuscles: e.target.value })} /></Field>
          <Field label="Equipment"><Input value={edit.equipment} onChange={(e) => setEdit({ ...edit, equipment: e.target.value })} /></Field>
          <Field label="Instructions" className="md:col-span-2"><Textarea value={edit.instructions} onChange={(e) => setEdit({ ...edit, instructions: e.target.value })} /></Field>
          <Field label="Common mistakes"><Textarea rows={2} value={edit.commonMistakes} onChange={(e) => setEdit({ ...edit, commonMistakes: e.target.value })} /></Field>
          <Field label="Safety instructions"><Textarea rows={2} value={edit.safetyTips} onChange={(e) => setEdit({ ...edit, safetyTips: e.target.value })} /></Field>
          <MediaInput label="Image demonstration" value={edit.imageUrl} onChange={(v) => setEdit({ ...edit, imageUrl: v })} />
          <MediaInput label="Video demonstration" kind="video" value={edit.videoUrl} onChange={(v) => setEdit({ ...edit, videoUrl: v })} />
        </div>}
      </Modal>
    </div>
  );
}

// ───────── Nutrition ─────────
const MEALS = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];
export function Nutrition() {
  const { data, loading, reload } = useApi('/trainer/nutrition');
  const members = useApi('/trainer/members');
  const [edit, setEdit] = useState(null);
  const [ai, setAi] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSource, setAiSource] = useState(null);
  const { run, busy } = useAction();
  const totals = (meals) => meals.reduce((s, m) => ({ kcal: s.kcal + Number(m.calories || 0), p: s.p + Number(m.protein || 0), c: s.c + Number(m.carbs || 0), f: s.f + Number(m.fats || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });
  const save = async () => {
    const body = { title: edit.title, goal: edit.goal || null, dailyCalories: Number(edit.dailyCalories), proteinG: Number(edit.proteinG), carbsG: Number(edit.carbsG), fatsG: Number(edit.fatsG), waterLiters: Number(edit.waterLiters), notes: edit.notes || null, memberId: edit.memberId || null, isAiGenerated: Boolean(edit.isAiGenerated), meals: edit.meals.map((m, i) => ({ mealType: m.mealType, time: m.time || null, foodName: m.foodName, quantity: m.quantity || null, calories: Number(m.calories), protein: Number(m.protein || 0), carbs: Number(m.carbs || 0), fats: Number(m.fats || 0), order: i })) };
    await run(() => (edit.id ? api.put(`/trainer/nutrition/${edit.id}`, body) : api.post('/trainer/nutrition', body)), { success: 'Meal plan saved' });
    setEdit(null); reload();
  };
  const generate = async () => {
    setAiBusy(true);
    try {
      const r = await run(() => api.post('/trainer/ai/nutrition', { ...ai, weightKg: Number(ai.weightKg), heightCm: Number(ai.heightCm), age: Number(ai.age) }));
      setAiSource(r.data.source);
      const p = r.data.plan;
      setEdit({ title: p.title, goal: ai.goal, dailyCalories: p.dailyCalories, proteinG: p.proteinG, carbsG: p.carbsG, fatsG: p.fatsG, waterLiters: p.waterLiters, notes: p.notes, memberId: ai.memberId || '', isAiGenerated: true, meals: p.meals });
      setAi(null);
    } finally { setAiBusy(false); }
  };
  const t = edit && totals(edit.meals);
  return (
    <div className="space-y-5">
      <PageHeader title="Nutrition plans" subtitle="Personalised meal plans with calories and macros." actions={<><Button variant="outline" icon={Sparkles} onClick={() => setAi({ goal: 'Fat loss', weightKg: 70, heightCm: 170, age: 28, gender: 'female', activity: 'moderate', diet: 'Vegetarian', notes: '', memberId: '' })}>AI draft</Button><Button icon={Plus} onClick={() => setEdit({ title: '', goal: '', dailyCalories: 2000, proteinG: 120, carbsG: 220, fatsG: 60, waterLiters: 3, notes: '', memberId: '', meals: MEALS.map((mt) => ({ mealType: mt, time: '', foodName: '', quantity: '', calories: '', protein: '', carbs: '', fats: '' })) })}>New plan</Button></>} />
      {loading ? null : data?.length === 0 ? <Card><EmptyState icon={Salad} title="No meal plans yet" body="Create one from scratch or let the AI draft one for you to review." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.map((p) => (
          <Card key={p.id} hover className="cursor-pointer p-5" onClick={() => setEdit({ ...p, memberId: p.memberId || '', goal: p.goal || '', notes: p.notes || '', meals: p.meals.map((m) => ({ ...m, time: m.time || '', quantity: m.quantity || '' })) })}>
            <div className="flex items-start justify-between"><p className="font-bold">{p.title}</p>{p.isAiGenerated && <Badge tone="violet"><Bot className="h-3 w-3" />AI-assisted</Badge>}</div>
            <p className="text-sm text-slate-500">{p.member ? `For ${p.member.user.name}` : 'Template'}</p>
            <p className="mt-3 text-2xl font-extrabold">{p.dailyCalories} <span className="text-sm font-medium text-slate-400">kcal/day</span></p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">{[['Protein', p.proteinG], ['Carbs', p.carbsG], ['Fats', p.fatsG]].map(([l, v]) => <div key={l} className="rounded-xl bg-soft p-2"><p className="font-bold">{v}g</p><p className="text-slate-500">{l}</p></div>)}</div>
            <p className="mt-3 text-xs text-slate-500">{p.meals.length} meals · 💧 {p.waterLiters} L water</p>
          </Card>
        ))}</div>
      )}
      <Modal open={Boolean(ai)} onClose={() => setAi(null)} title="AI meal plan draft" subtitle="You'll review and edit everything before saving." footer={<Button icon={Sparkles} loading={aiBusy} onClick={generate}>Generate draft</Button>}>
        {ai && <div className="grid gap-4 md:grid-cols-2">
          <Field label="For member (optional)"><Select value={ai.memberId} onChange={(e) => { const m = members.data?.find((x) => x.id === e.target.value); setAi({ ...ai, memberId: e.target.value, ...(m ? { goal: m.goal || ai.goal, weightKg: m.measurements[0]?.weightKg || ai.weightKg, heightCm: m.heightCm || ai.heightCm, gender: m.gender === 'M' ? 'male' : 'female' } : {}) }); }} placeholder="Template" options={(members.data || []).map((m) => ({ value: m.id, label: m.user.name }))} /></Field>
          <Field label="Goal"><Input value={ai.goal} onChange={(e) => setAi({ ...ai, goal: e.target.value })} /></Field>
          <Field label="Weight (kg)"><Input type="number" value={ai.weightKg} onChange={(e) => setAi({ ...ai, weightKg: e.target.value })} /></Field>
          <Field label="Height (cm)"><Input type="number" value={ai.heightCm} onChange={(e) => setAi({ ...ai, heightCm: e.target.value })} /></Field>
          <Field label="Age"><Input type="number" value={ai.age} onChange={(e) => setAi({ ...ai, age: e.target.value })} /></Field>
          <Field label="Gender"><Select value={ai.gender} onChange={(e) => setAi({ ...ai, gender: e.target.value })} options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }]} /></Field>
          <Field label="Activity"><Select value={ai.activity} onChange={(e) => setAi({ ...ai, activity: e.target.value })} options={['sedentary', 'light', 'moderate', 'active'].map((x) => ({ value: x, label: titleCase(x) }))} /></Field>
          <Field label="Diet preference"><Select value={ai.diet} onChange={(e) => setAi({ ...ai, diet: e.target.value })} options={['Vegetarian', 'Non-vegetarian', 'Eggetarian', 'Vegan'].map((x) => ({ value: x, label: x }))} /></Field>
          <Field label="Notes (allergies, conditions…)" className="md:col-span-2"><Input value={ai.notes} onChange={(e) => setAi({ ...ai, notes: e.target.value })} /></Field>
        </div>}
      </Modal>
      <Modal open={Boolean(edit)} onClose={() => { setEdit(null); setAiSource(null); }} title={edit?.id ? 'Edit meal plan' : 'New meal plan'} size="xl" footer={<>{edit?.id && <Button variant="danger" icon={Trash2} onClick={async () => { await run(() => api.delete(`/trainer/nutrition/${edit.id}`), { success: 'Plan archived' }); setEdit(null); reload(); }}>Archive</Button>}<Button loading={busy} onClick={save} disabled={!edit?.title || edit?.meals.some((m) => !m.foodName)}>{edit?.isAiGenerated && !edit?.id ? 'Approve & save' : 'Save plan'}</Button></>}>
        {edit && <div className="space-y-5">
          {aiSource && <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800 ring-1 ring-violet-200"><Bot className="mr-1 inline h-4 w-4" />Draft generated by {aiSource === 'claude' ? 'Claude' : 'the built-in rules engine (no AI key configured)'}. Review every meal before approving.</p>}
          <div className="grid gap-4 md:grid-cols-4">
            <Field label="Title" className="md:col-span-2"><Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Assign to"><Select value={edit.memberId} onChange={(e) => setEdit({ ...edit, memberId: e.target.value })} placeholder="Template (no member)" options={(members.data || []).map((m) => ({ value: m.id, label: m.user.name }))} disabled={Boolean(edit.id)} /></Field>
            <Field label="Goal"><Input value={edit.goal} onChange={(e) => setEdit({ ...edit, goal: e.target.value })} /></Field>
            {[['dailyCalories', 'Calories target'], ['proteinG', 'Protein (g)'], ['carbsG', 'Carbs (g)'], ['fatsG', 'Fats (g)'], ['waterLiters', 'Water (L)']].map(([k, l]) => <Field key={k} label={l}><Input type="number" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>)}
          </div>
          <div className="space-y-2">
            {edit.meals.map((m, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-2xl bg-soft p-3 md:grid-cols-[120px_90px_1fr_110px_80px_70px_70px_70px_32px]">
                <Select value={m.mealType} onChange={(e) => setEdit({ ...edit, meals: edit.meals.map((x, j) => (j === i ? { ...x, mealType: e.target.value } : x)) })} options={MEALS} aria-label="Meal" />
                <Input type="time" value={m.time || ''} onChange={(e) => setEdit({ ...edit, meals: edit.meals.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)) })} aria-label="Time" />
                {['foodName', 'quantity', 'calories', 'protein', 'carbs', 'fats'].map((k) => <Input key={k} type={k === 'foodName' || k === 'quantity' ? 'text' : 'number'} placeholder={titleCase(k === 'foodName' ? 'Food' : k)} value={m[k]} onChange={(e) => setEdit({ ...edit, meals: edit.meals.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) })} aria-label={k} />)}
                <button aria-label="Remove meal" onClick={() => setEdit({ ...edit, meals: edit.meals.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <Button size="sm" variant="outline" icon={Plus} onClick={() => setEdit({ ...edit, meals: [...edit.meals, { mealType: 'SNACK', time: '', foodName: '', quantity: '', calories: '', protein: '', carbs: '', fats: '' }] })}>Add meal</Button>
          </div>
          <div className="flex flex-wrap gap-4 rounded-2xl bg-ink p-4 text-sm text-white"><span>Meals total: <b className="text-lime">{t.kcal} kcal</b> / {edit.dailyCalories}</span><span>P {Math.round(t.p)}g</span><span>C {Math.round(t.c)}g</span><span>F {Math.round(t.f)}g</span></div>
          <Field label="Notes for the member"><Textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  );
}

// ───────── Progress overview ─────────
export function Progress() {
  const { data, loading, error, refetch } = useApi('/trainer/progress');
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      <PageHeader title="Member progress" subtitle="Who's on track, who needs a nudge." />
      {data?.length === 0 ? <Card><EmptyState icon={TrendingUp} title="No members assigned yet" /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data?.map((m) => {
          const toGoal = m.targetWeight && m.startWeight ? Math.min(100, Math.max(0, Math.round(((m.startWeight - m.currentWeight) / (m.startWeight - m.targetWeight || 1)) * 100))) : null;
          return (
            <Card key={m.id} className="p-5">
              <div className="flex items-center gap-3"><Avatar name={m.name} src={m.avatarUrl} /><div className="flex-1"><p className="font-bold">{m.name}</p><p className="text-xs text-slate-500">{m.goal}</p></div>{m.change != null && <span className={cn('flex items-center gap-1 text-sm font-bold', m.change <= 0 ? 'text-emerald-600' : 'text-amber-600')}>{m.change <= 0 ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}{m.change} kg</span>}</div>
              <div className="mt-3 h-16">{m.series.length > 1 && <Lines data={m.series.map((s) => ({ d: fmtDate(s.date, { month: 'short' }), w: s.weight }))} x="d" lines={[{ key: 'w', name: 'kg' }]} />}</div>
              {toGoal != null && <div className="mt-3"><div className="mb-1 flex justify-between text-xs text-slate-500"><span>{m.startWeight} → {m.targetWeight} kg</span><span>{toGoal}% to goal</span></div><ProgressBar value={toGoal} tone="lime" /></div>}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs"><div className="rounded-xl bg-soft p-2"><p className="font-bold">{m.checkins30}</p><p className="text-slate-500">check-ins</p></div><div className="rounded-xl bg-soft p-2"><p className="font-bold">{m.workouts30}</p><p className="text-slate-500">exercises</p></div><div className="rounded-xl bg-soft p-2"><p className="font-bold">🔥 {m.streak}</p><p className="text-slate-500">streak</p></div></div>
            </Card>
          );
        })}</div>
      )}
    </Async>
  );
}

// ───────── Earnings ─────────
export function Earnings() {
  const { data, loading, error, refetch } = useApi('/trainer/earnings');
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-5">
          <PageHeader title="Earnings" subtitle="Salary, PT commission and payout history." />
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard tone="dark" label="This month (pending)" value={data.summary.pending} format={inr} icon={IndianRupee} hint={`${inr(data.summary.monthlySalary)} salary + ${inr(data.summary.monthCommission)} commission`} />
            <StatCard label="Total paid out" value={data.summary.totalEarnings} format={inrCompact} />
            <StatCard label="Completed sessions (12m)" value={data.summary.completedSessions} />
            <StatCard label="Upcoming sessions" value={data.summary.upcomingSessions} hint={`${data.summary.commissionPct}% commission`} />
          </Stagger>
          <ChartCard title="Monthly income" data={data.series} columns={[{ key: 'month', header: 'Month' }, { key: 'salary', header: 'Salary', format: inr }, { key: 'value', header: 'Commission', format: inr }]}><Bars data={data.series} bars={[{ key: 'salary', name: 'Salary' }, { key: 'value', name: 'Commission' }]} stacked format={inrCompact} /></ChartCard>
          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable rows={data.payouts} toolbar={<p className="font-bold">Payment history</p>} empty={<EmptyState title="No payouts yet" />} columns={[{ key: 'period', header: 'Period' }, { key: 'salary', header: 'Salary', render: (p) => inr(p.salary) }, { key: 'commission', header: 'Commission', render: (p) => inr(p.commission) }, { key: 'total', header: 'Total', render: (p) => <b>{inr(p.total)}</b> }, { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> }]} />
            <DataTable rows={data.recentSessions} rowKey={(s) => s.startsAt} toolbar={<p className="font-bold">Completed sessions</p>} empty={<EmptyState title="No sessions yet" />} columns={[{ key: 'member', header: 'Member', render: (s) => s.member.user.name }, { key: 'startsAt', header: 'Date', render: (s) => fmtDate(s.startsAt) }, { key: 'fee', header: 'Fee', render: (s) => inr(s.fee) }, { key: 'c', header: 'Your commission', render: (s) => inr(Math.round((s.fee * data.summary.commissionPct) / 100)) }]} />
          </div>
        </div>
      )}
    </Async>
  );
}
