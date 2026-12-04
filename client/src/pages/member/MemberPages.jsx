import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Flame, CalendarDays, Dumbbell, TrendingDown, TrendingUp, Ticket, Trophy, Heart, MessageSquare, Scale, CheckCircle2, Clock, Users, Star, Sparkles, PlayCircle, Bot, ChevronDown, Award, CalendarCheck, Download, X, Timer, Zap } from 'lucide-react';
import { api, errCode, downloadFile } from '../../lib/api';
import { useApi, useAction, useDebounce } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { usePay } from '../../context/PaymentContext';
import { useToast } from '../../context/ToastContext';
import { inr, fmtDate, fmtDateTime, fmtTime, fmtDay, timeAgo, titleCase, DAYS, isoDate, daysUntil } from '../../lib/format';
import { Async, Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, ProgressBar, Ring, SearchInput, Select, SmartImage, Stagger, StatCard, StatusBadge, Stars, Tabs, Textarea, cn } from '../../components/ui';
import { ChartCard, Bars, Lines } from '../../components/ui/Charts';
import { VideoEmbed } from '../../components/shared/Shared';

const BADGE_ICONS = { footprints: '👣', dumbbell: '🏋️', flame: '🔥', zap: '⚡', 'calendar-check': '📅', users: '👥', crown: '👑' };

// ───────── Home dashboard ─────────
export function Dashboard() {
  const { data, loading, error, refetch, reload } = useApi('/member/dashboard');
  const { user } = useAuth();
  const { run } = useAction();
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-6">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl bg-ink p-6 text-white md:p-8">
            <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-lime/20 blur-3xl" />
            <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm text-white/60">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                <h1 className="mt-1 text-3xl font-extrabold md:text-4xl">Hey {user.name.split(' ')[0]}, ready to move? 👋</h1>
                <p className="mt-2 text-white/60">{data.membership ? `${data.membership.plan.name} at ${data.profile.gym.name} · ${daysUntil(data.membership.endDate)} days left` : 'No active membership – pick a plan to start booking.'}</p>
                <div className="mt-4 flex flex-wrap gap-2">{data.membership ? <><Link to="/member/workouts"><Button variant="lime" icon={Dumbbell}>Start today's workout</Button></Link><Link to="/member/attendance"><Button variant="outline-dark">Check in</Button></Link></> : <Link to="/member/membership"><Button variant="lime" icon={Ticket}>Choose a membership</Button></Link>}</div>
              </div>
              <div className="flex gap-4">
                <div className="rounded-2xl bg-white/5 p-4 text-center"><Flame className="mx-auto h-7 w-7 text-orange-400" /><p className="mt-1 text-3xl font-extrabold">{data.streak.current}</p><p className="text-xs text-white/50">day streak</p></div>
                <div className="rounded-2xl bg-lime p-4 text-center text-ink"><Zap className="mx-auto h-7 w-7" /><p className="mt-1 text-3xl font-extrabold">{data.streak.points}</p><p className="text-xs text-ink/60">points</p></div>
              </div>
            </div>
          </motion.div>

          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Check-ins this week" value={data.attendance.thisWeek} icon={CalendarCheck} hint={`${data.attendance.last30} in the last 30 days`} />
            <StatCard label="Current weight" value={data.progress?.currentWeight || 0} format={(v) => (data.progress ? `${v.toFixed(1)} kg` : '—')} icon={Scale} hint={data.progress?.targetWeight ? `Target ${data.progress.targetWeight} kg` : 'Log your weight in Progress'} />
            <StatCard label="Longest streak" value={data.streak.longest} format={(v) => `${Math.round(v)} days`} icon={Flame} />
            <StatCard label="Badges earned" value={data.badges.length} icon={Award} />
          </Stagger>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Today's workout" subtitle={data.workout ? `${data.workout.plan.title} · Day ${data.workout.today.day}` : undefined} action={data.workout && <Link to="/member/workouts" className="text-xs font-semibold text-slate-500 hover:text-ink">Open →</Link>} />
              {!data.workout ? <EmptyState icon={Dumbbell} title="No workout plan yet" body={data.profile.trainer ? 'Your trainer will assign one soon – or ask the AI coach for a draft.' : 'Ask the front desk to assign a trainer.'} /> : data.workout.today.exercises.length === 0 ? <EmptyState icon={Heart} title="Rest day 🧘" body="Recovery is part of the plan. Light walk or mobility work is great." /> : (
                <div className="p-4">
                  <ProgressBar value={data.workout.today.exercises.filter((e) => e.log?.completed).length} max={data.workout.today.exercises.length} tone="lime" />
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">{data.workout.today.exercises.map((e) => <li key={e.id} className={cn('flex items-center gap-3 rounded-2xl p-3', e.log?.completed ? 'bg-lime/20' : 'bg-soft')}><SmartImage src={e.exercise.imageUrl} alt={e.exercise.name} className="h-11 w-11 rounded-xl" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{e.exercise.name}</p><p className="text-xs text-slate-500">{e.sets} × {e.reps}{e.weightKg ? ` @ ${e.weightKg}kg` : ''}</p></div>{e.log?.completed && <CheckCircle2 className="h-5 w-5 text-emerald-600" />}</li>)}</ul>
                </div>
              )}
            </Card>
            <Card>
              <CardHeader title="Your trainer" />
              {data.profile.trainer ? (
                <div className="p-5 pt-3 text-center"><Avatar name={data.profile.trainer.user.name} src={data.profile.trainer.user.avatarUrl} size="xl" className="mx-auto" /><p className="mt-3 font-bold">{data.profile.trainer.user.name}</p><p className="text-sm text-slate-500">{data.profile.trainer.specializations.map((s) => s.name).slice(0, 3).join(' · ')}</p>
                  {data.nextPt && <p className="mt-3 rounded-xl bg-soft p-2 text-xs">Next session: <b>{fmtDateTime(data.nextPt.startsAt)}</b></p>}
                  <div className="mt-4 flex justify-center gap-2"><Link to={`/member/messages?with=${data.profile.trainer.user.id}`}><Button size="sm" icon={MessageSquare}>Message</Button></Link><Link to="/member/find-trainers"><Button size="sm" variant="outline">Book session</Button></Link></div></div>
              ) : <EmptyState icon={Users} title="No trainer yet" body="Browse trainers and request a consultation." action={<Link to="/member/find-trainers"><Button size="sm">Find a trainer</Button></Link>} />}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard className="lg:col-span-2" title="Weekly activity" subtitle="Check-ins and exercises completed, last 14 days" data={data.weeklyActivity} columns={[{ key: 'label', header: 'Day' }, { key: 'checkins', header: 'Check-ins' }, { key: 'exercises', header: 'Exercises' }]}><Bars data={data.weeklyActivity} x="label" bars={[{ key: 'checkins', name: 'Check-ins' }, { key: 'exercises', name: 'Exercises done' }]} /></ChartCard>
            <Card><CardHeader title="Upcoming classes" action={<Link to="/member/classes" className="text-xs font-semibold text-slate-500 hover:text-ink">Book →</Link>} />
              <ul className="space-y-2 p-4">{data.upcomingBookings.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No classes booked</li>}{data.upcomingBookings.map((b) => <li key={b.id} className="flex items-center gap-3 rounded-xl bg-soft p-3"><span className="rounded-lg bg-ink px-2 py-1 text-center text-[11px] font-bold leading-tight text-lime">{fmtDay(b.schedule.startsAt).split(',')[0]}<br />{fmtTime(b.schedule.startsAt)}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{b.schedule.class.name}</p><p className="text-xs text-slate-500">{b.schedule.class.trainer.user.name}</p></div><StatusBadge status={b.status} /></li>)}</ul></Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card><CardHeader title="Fitness progress" action={<Link to="/member/progress" className="text-xs font-semibold text-slate-500 hover:text-ink">Details →</Link>} />
              {data.progress ? <div className="p-4"><div className="flex items-end justify-between"><div><p className="text-3xl font-extrabold">{data.progress.currentWeight} kg</p><p className={cn('flex items-center gap-1 text-sm font-semibold', data.progress.currentWeight <= data.progress.startWeight ? 'text-emerald-600' : 'text-amber-600')}>{data.progress.currentWeight <= data.progress.startWeight ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}{(data.progress.currentWeight - data.progress.startWeight).toFixed(1)} kg since start</p></div><p className="text-right text-xs text-slate-500">BMI {data.progress.bmi ?? '—'}<br />Body fat {data.progress.bodyFat ?? '—'}%</p></div><div className="mt-3 h-28"><Lines data={data.progress.series.map((s) => ({ d: fmtDate(s.date, { month: 'short' }), w: s.weight }))} x="d" lines={[{ key: 'w', name: 'Weight (kg)' }]} /></div></div> : <EmptyState icon={Scale} title="No measurements yet" action={<Link to="/member/progress"><Button size="sm">Log weight</Button></Link>} />}
            </Card>
            <Card><CardHeader title="Challenges" />
              <ul className="space-y-3 p-4">{data.challenges.length === 0 && <li className="text-sm text-slate-500">No active challenges.</li>}{data.challenges.map((c) => <li key={c.id} className="rounded-2xl bg-soft p-3"><div className="flex items-start justify-between gap-2"><div><p className="text-sm font-bold">{c.title}</p><p className="text-xs text-slate-500">{c.points} pts · ends {fmtDate(c.endDate)} · {c._count.participants} joined</p></div>{c.completed ? <Badge tone="green">Done 🏆</Badge> : !c.joined && <Button size="sm" variant="lime" onClick={async () => { await run(() => api.post(`/member/challenges/${c.id}/join`), { success: 'Challenge joined!' }); reload(); }}>Join</Button>}</div>{c.joined && <div className="mt-2"><ProgressBar value={c.progress} max={c.target} tone="lime" /><p className="mt-1 text-[11px] text-slate-500">{c.progress}/{c.target} {c.metric.toLowerCase()}</p></div>}</li>)}</ul></Card>
            <Card><CardHeader title="Leaderboard" />
              <ol className="space-y-1 p-3">{data.leaderboard.map((m, i) => <li key={m.id} className={cn('flex items-center gap-3 rounded-xl p-2', m.id === data.profile.id && 'bg-lime/20')}><span className="w-5 text-center text-sm font-bold">{['🥇', '🥈', '🥉'][i] || i + 1}</span><Avatar name={m.user.name} src={m.user.avatarUrl} size="xs" /><span className="flex-1 truncate text-sm">{m.user.name}</span><span className="text-sm font-bold">{m.points}</span></li>)}</ol>
              <div className="flex flex-wrap gap-1.5 border-t border-slate-100 p-4">{data.badges.map((b) => <span key={b.achievementId} title={b.achievement.description} className="rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-lime">{BADGE_ICONS[b.achievement.icon] || '🏅'} {b.achievement.name}</span>)}</div>
            </Card>
          </div>
          {data.upcomingPayment && data.upcomingPayment.daysLeft <= 10 && <Link to="/member/membership" className="flex items-center justify-between rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-200"><span>Your <b>{data.upcomingPayment.planName}</b> ends in <b>{data.upcomingPayment.daysLeft} days</b> ({fmtDate(data.upcomingPayment.dueDate)}). Renew for {inr(data.upcomingPayment.amount)}.</span><span className="font-semibold">Renew →</span></Link>}
        </div>
      )}
    </Async>
  );
}

// ───────── Find trainers ─────────
export function FindTrainers() {
  const [f, setF] = useState({ q: '', category: '', minExp: '', maxPrice: '', minRating: '', day: '', favorites: '' });
  const dq = useDebounce(f.q);
  const specs = useApi('/specializations');
  const { data, loading, reload } = useApi('/member/trainers', Object.fromEntries(Object.entries({ ...f, q: dq }).filter(([, v]) => v !== '')));
  const [compare, setCompare] = useState([]);
  const [showCompare, setShowCompare] = useState(false);
  const [profile, setProfile] = useState(null);
  const [book, setBook] = useState(null);
  const { run } = useAction();
  const toggleFav = async (t) => { await run(() => api.post(`/member/favorites/${t.id}`), { success: t.isFavorite ? 'Removed from favourites' : 'Added to favourites' }); reload(); };
  const cmp = (data || []).filter((t) => compare.includes(t.id));
  return (
    <div className="space-y-5">
      <PageHeader title="Find a trainer" subtitle="Compare coaches at your gym and book a consultation or session." actions={compare.length >= 2 && <Button onClick={() => setShowCompare(true)}>Compare ({compare.length})</Button>} />
      <Card className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-7">
        <SearchInput value={f.q} onChange={(v) => setF({ ...f, q: v })} className="lg:col-span-2" />
        <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="All categories" options={(specs.data || []).map((s) => ({ value: s.slug, label: s.name }))} />
        <Select value={f.minExp} onChange={(e) => setF({ ...f, minExp: e.target.value })} placeholder="Any experience" options={[3, 5, 8].map((n) => ({ value: n, label: `${n}+ years` }))} />
        <Select value={f.maxPrice} onChange={(e) => setF({ ...f, maxPrice: e.target.value })} placeholder="Any price" options={[1000, 1500, 2000].map((n) => ({ value: n, label: `Up to ₹${n}` }))} />
        <Select value={f.minRating} onChange={(e) => setF({ ...f, minRating: e.target.value })} placeholder="Any rating" options={[4, 4.5].map((n) => ({ value: n, label: `${n}+ ★` }))} />
        <Select value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} placeholder="Any day" options={DAYS.map((d, i) => ({ value: i, label: `Free on ${d}` }))} />
      </Card>
      <Tabs value={f.favorites ? 'fav' : 'all'} onChange={(v) => setF({ ...f, favorites: v === 'fav' ? '1' : '' })} tabs={[{ value: 'all', label: 'All trainers' }, { value: 'fav', label: 'Favourites' }]} />
      {loading ? null : data?.length === 0 ? <Card><EmptyState icon={Users} title="No trainers match" /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.map((t) => (
          <Card key={t.id} className="flex flex-col p-5">
            <div className="flex items-start gap-3"><Avatar name={t.user.name} src={t.user.avatarUrl} size="lg" /><div className="min-w-0 flex-1"><p className="font-bold">{t.user.name} {t.isMyTrainer && <Badge tone="ink">Your trainer</Badge>}</p><p className="truncate text-sm text-slate-500">{t.headline}</p><div className="flex items-center gap-1 text-xs"><Stars value={t.rating} /><span className="text-slate-500">({t._count.reviews})</span></div></div>
              <button onClick={() => toggleFav(t)} aria-label="Favourite" className={cn('rounded-xl p-2', t.isFavorite ? 'text-rose-500' : 'text-slate-300 hover:text-rose-400')}><Heart className={cn('h-5 w-5', t.isFavorite && 'fill-current')} /></button></div>
            <div className="mt-3 flex flex-wrap gap-1">{t.specializations.slice(0, 4).map((s) => <Badge key={s.slug}>{s.name}</Badge>)}</div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs"><div className="rounded-xl bg-soft p-2"><p className="font-bold">{t.experienceYears} yrs</p><p className="text-slate-500">experience</p></div><div className="rounded-xl bg-soft p-2"><p className="font-bold">{inr(t.sessionFee)}</p><p className="text-slate-500">/ session</p></div><div className="rounded-xl bg-soft p-2"><p className="font-bold">{t._count.members}</p><p className="text-slate-500">clients</p></div></div>
            <p className="mt-3 text-xs text-slate-500">Available {[...new Set(t.availability.map((a) => DAYS[a.dayOfWeek]))].join(', ') || '—'} · {t.branch?.name}</p>
            <div className="mt-auto flex flex-wrap gap-2 pt-4"><Button size="sm" onClick={() => setBook({ trainer: t, type: 'CONSULTATION' })}>Book consultation</Button><Button size="sm" variant="outline" onClick={() => setBook({ trainer: t, type: 'TRAINING' })}>Request PT</Button><Button size="sm" variant="ghost" onClick={() => setProfile(t)}>Profile</Button>
              <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-500"><input type="checkbox" className="accent-ink" checked={compare.includes(t.id)} onChange={(e) => setCompare(e.target.checked ? [...compare, t.id].slice(-3) : compare.filter((x) => x !== t.id))} />Compare</label></div>
          </Card>
        ))}</div>
      )}
      <Modal open={showCompare} onClose={() => setShowCompare(false)} title="Compare trainers" size="xl">
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><tbody>
          {[['', (t) => <div className="text-center"><Avatar name={t.user.name} src={t.user.avatarUrl} size="lg" className="mx-auto" /><p className="mt-2 font-bold">{t.user.name}</p></div>], ['Rating', (t) => `★ ${t.rating} (${t._count.reviews})`], ['Experience', (t) => `${t.experienceYears} years`], ['Fee', (t) => inr(t.sessionFee)], ['Specialisations', (t) => t.specializations.map((s) => s.name).join(', ')], ['Certifications', (t) => t.certifications.join(', ')], ['Languages', (t) => t.languages.join(', ')], ['Available', (t) => [...new Set(t.availability.map((a) => DAYS[a.dayOfWeek]))].join(', ')], ['Clients', (t) => t._count.members]].map(([l, fn]) => (
            <tr key={l} className="border-b border-slate-100"><td className="w-32 py-3 font-semibold text-slate-500">{l}</td>{cmp.map((t) => <td key={t.id} className="px-3 py-3 text-center">{fn(t)}</td>)}</tr>
          ))}
        </tbody></table></div>
      </Modal>
      <Modal open={Boolean(profile)} onClose={() => setProfile(null)} title={profile?.user.name} subtitle={profile?.headline} size="lg" footer={profile && <><Link to={`/member/messages?with=${profile.user.id}`}><Button variant="outline" icon={MessageSquare}>Contact</Button></Link><Button onClick={() => { setBook({ trainer: profile, type: 'CONSULTATION' }); setProfile(null); }}>Book consultation</Button></>}>
        {profile && <div className="space-y-4 text-sm"><p className="text-slate-700">{profile.bio}</p><div className="flex flex-wrap gap-1">{profile.specializations.map((s) => <Badge key={s.slug} tone="lime">{s.name}</Badge>)}</div><p><b>Certifications:</b> {profile.certifications.join(', ')}</p><p><b>Languages:</b> {profile.languages.join(', ')}</p><div className="grid grid-cols-7 gap-1 text-center text-[11px]">{DAYS.map((d, i) => { const s = profile.availability.filter((a) => a.dayOfWeek === i); return <div key={d} className={cn('rounded-lg p-1.5', s.length ? 'bg-lime/30' : 'bg-soft text-slate-400')}><b>{d}</b>{s.map((x) => <p key={x.startTime}>{x.startTime}</p>)}</div>; })}</div><Link to={`/trainers/${profile.id}`} target="_blank" className="link text-sm">Full public profile & reviews</Link></div>}
      </Modal>
      <BookSession data={book} onClose={() => setBook(null)} />
    </div>
  );
}

function BookSession({ data, onClose }) {
  const [date, setDate] = useState(isoDate(new Date(Date.now() + 864e5)));
  const [slot, setSlot] = useState(null);
  const [notes, setNotes] = useState('');
  const slots = useApi(data ? `/member/trainers/${data.trainer.id}/slots` : null, { date, duration: 60 });
  const { run, busy } = useAction();
  useEffect(() => setSlot(null), [date, data]);
  const submit = async () => { await run(() => api.post('/member/sessions', { trainerId: data.trainer.id, startsAt: slot, durationMin: 60, type: data.type, notes }), { success: 'Request sent – your trainer will confirm shortly' }); onClose(); };
  return (
    <Modal open={Boolean(data)} onClose={onClose} title={data?.type === 'CONSULTATION' ? 'Book a free consultation' : 'Request a training session'} subtitle={data && `with ${data.trainer.user.name}${data.type === 'TRAINING' ? ` · ${inr(data.trainer.sessionFee)} (pay after acceptance)` : ''}`} footer={<Button loading={busy} disabled={!slot} onClick={submit}>Send request</Button>}>
      {data && <div className="space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">{[...Array(10)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i + 1); const v = isoDate(d); return <button key={v} onClick={() => setDate(v)} className={cn('shrink-0 rounded-xl px-3 py-2 text-center text-xs font-semibold', date === v ? 'bg-ink text-lime' : 'bg-soft')}>{d.toLocaleDateString('en-IN', { weekday: 'short' })}<br />{d.getDate()}</button>; })}</div>
        <div><p className="label">Available slots</p>{slots.loading ? <p className="text-sm text-slate-500">Loading…</p> : slots.data?.length ? <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{slots.data.map((s) => <button key={s.startsAt} onClick={() => setSlot(s.startsAt)} className={cn('rounded-xl border px-2 py-2 text-sm font-semibold', slot === s.startsAt ? 'border-ink bg-lime' : 'border-slate-200 hover:border-ink')}>{fmtTime(s.startsAt)}</button>)}</div> : <p className="rounded-xl bg-soft p-3 text-sm text-slate-500">No free slots this day – try another date.</p>}</div>
        <Field label="Anything your trainer should know?"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Goals, injuries, preferences" /></Field>
      </div>}
    </Modal>
  );
}

// ───────── Classes ─────────
export function Classes() {
  const [date, setDate] = useState(isoDate());
  const [category, setCategory] = useState('');
  const { data, loading, reload } = useApi('/member/classes', { date, category: category || undefined });
  const { lastEvent } = useAuth();
  useEffect(() => { if (lastEvent?.type === 'schedule') reload(); }, [lastEvent]); // eslint-disable-line
  const [detail, setDetail] = useState(null);
  const pay = usePay();
  const toast = useToast();
  const { run, busy } = useAction();
  const book = async (s) => {
    try {
      const r = await api.post(`/member/classes/${s.id}/book`);
      if (r.data.checkout) { const st = await pay(r.data.checkout); if (st !== 'PAID') toast.info('Seat held for 30 minutes', 'Complete payment from My bookings.'); }
      else toast.success(r.data.booking.status === 'CONFIRMED' ? 'Booked! See you there 💪' : 'Requested – waiting for trainer approval');
      setDetail(null); reload();
    } catch (e) {
      if (errCode(e) === 'CLASS_FULL') toast.info('Class is full', 'Join the waiting list to be notified when a seat opens.');
      else toast.error('Could not book', e.response?.data?.error?.message);
      reload();
    }
  };
  const waitlist = async (s) => { await run(() => api.post(`/member/classes/${s.id}/waitlist`), { success: "You're on the waiting list" }); reload(); };
  const days = [...Array(10)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  return (
    <div className="space-y-5">
      <PageHeader title="Classes" subtitle="Browse the timetable and book your spot." />
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">{days.map((d) => { const v = isoDate(d); return <button key={v} onClick={() => setDate(v)} className={cn('shrink-0 rounded-2xl px-4 py-2.5 text-center text-sm font-semibold transition', date === v ? 'bg-ink text-lime shadow-lift' : 'bg-white ring-1 ring-slate-200 hover:ring-ink')}>{i18nDay(d)}<span className="block text-lg font-extrabold">{d.getDate()}</span></button>; })}</div>
      <div className="flex flex-wrap gap-2">{['', ...(data?.categories || [])].map((c) => <button key={c || 'all'} onClick={() => setCategory(c)} className={cn('rounded-full px-3 py-1.5 text-xs font-semibold', category === c ? 'bg-ink text-lime' : 'bg-white ring-1 ring-slate-200')}>{c || 'All'}</button>)}</div>
      {loading ? null : data?.items.length === 0 ? <Card><EmptyState icon={CalendarDays} title="No classes on this day" body="Pick another day or category." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.items.map((s) => {
          const full = s.seatsLeft === 0;
          return (
            <Card key={s.id} hover className="overflow-hidden">
              <button className="block w-full text-left" onClick={() => setDetail(s)}>
                <div className="relative h-32"><SmartImage src={s.class.coverUrl} alt={s.class.name} className="h-full w-full" /><div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" /><div className="absolute bottom-3 left-4 text-white"><p className="text-lg font-bold">{s.class.name}</p><p className="text-xs text-white/70">{s.class.category} · {titleCase(s.class.difficulty)}</p></div><span className="absolute right-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-ink">{fmtTime(s.startsAt)}</span></div>
              </button>
              <div className="space-y-3 p-4">
                <div className="flex items-center gap-2 text-sm"><Avatar name={s.class.trainer.user.name} src={s.class.trainer.user.avatarUrl} size="xs" />{s.class.trainer.user.name}<span className="ml-auto flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3.5 w-3.5" />{s.class.durationMin} min</span></div>
                <div><div className="mb-1 flex justify-between text-xs"><span className={cn('font-semibold', full ? 'text-rose-600' : s.seatsLeft <= 3 ? 'text-amber-600' : 'text-slate-500')}>{full ? 'Full' : `${s.seatsLeft} of ${s.capacity} seats left`}</span><span className="font-semibold">{s.class.fee ? inr(s.class.fee) : 'Included'}</span></div><ProgressBar value={s.bookedCount} max={s.capacity} tone={full ? 'ink' : 'lime'} /></div>
                {s.myBooking ? <div className="flex items-center justify-between rounded-xl bg-lime/20 p-2 text-sm"><span className="font-semibold">You're booked</span><StatusBadge status={s.myBooking.status} /></div>
                  : s.myWaitlist ? <div className="rounded-xl bg-amber-50 p-2 text-center text-sm text-amber-800">On waiting list · #{s.myWaitlist.position}</div>
                    : full ? <Button variant="outline" className="w-full" loading={busy} onClick={() => waitlist(s)}>Join waiting list</Button>
                      : <Button variant="lime" className="w-full" onClick={() => book(s)}>{s.class.fee ? `Book · ${inr(s.class.fee)}` : 'Book class'}</Button>}
              </div>
            </Card>
          );
        })}</div>
      )}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.class.name} subtitle={detail && `${fmtDateTime(detail.startsAt)} · ${detail.class.location || ''}`} size="lg" footer={detail && !detail.myBooking && detail.seatsLeft > 0 && <Button variant="lime" onClick={() => book(detail)}>{detail.class.fee ? `Book · ${inr(detail.class.fee)}` : 'Book class'}</Button>}>
        {detail && <div className="space-y-4 text-sm">
          {detail.class.videoUrl ? <VideoEmbed url={detail.class.videoUrl} title={detail.class.name} /> : <SmartImage src={detail.class.coverUrl} alt="" className="h-48 w-full rounded-2xl" />}
          <p className="text-slate-700">{detail.class.description}</p>
          <div className="flex flex-wrap gap-2"><Badge>{detail.class.category}</Badge><StatusBadge status={detail.class.difficulty} /><Badge>{detail.class.durationMin} min</Badge>{detail.class.equipment.map((e) => <Badge key={e} tone="blue">{e}</Badge>)}</div>
          {detail.class.instructions && <p><b>Instructions:</b> {detail.class.instructions}</p>}
          <p className="rounded-xl bg-soft p-3"><b>Cancellation:</b> {detail.class.cancellationPolicy || `Cancel up to ${detail.class.cancelCutoffHours}h before.`}</p>
          {detail.class.requiresApproval && <p className="text-amber-700">This class needs trainer approval after booking.</p>}
        </div>}
      </Modal>
    </div>
  );
}
const i18nDay = (d) => (d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }));

// ───────── Bookings & sessions ─────────
export function Bookings() {
  const { data, loading, reload } = useApi('/member/bookings');
  const sessions = useApi('/member/sessions');
  const [tab, setTab] = useState('upcoming');
  const [cancel, setCancel] = useState(null);
  const [review, setReview] = useState(null);
  const pay = usePay();
  const { run, busy } = useAction();
  const payBooking = async (b) => { const r = await run(() => api.post(`/member/bookings/${b.id}/pay`)); if ((await pay(r.data)) === 'PAID') reload(); };
  const paySession = async (s) => { const r = await run(() => api.post(`/member/sessions/${s.id}/pay`)); if ((await pay(r.data)) === 'PAID') sessions.reload(); };
  return (
    <div className="space-y-5">
      <PageHeader title="My bookings" subtitle="Classes, waiting lists and personal training." actions={<Button variant="outline" icon={Download} onClick={() => downloadFile('/calendar.ics', 'fitcore.ics')}>Add to calendar</Button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'upcoming', label: 'Upcoming', count: data?.upcoming.length }, { value: 'pt', label: 'Personal training', count: sessions.data?.filter((s) => ['REQUESTED', 'ACCEPTED'].includes(s.status)).length }, { value: 'waitlist', label: 'Waiting list', count: data?.waitlist.length }, { value: 'history', label: 'History' }]} />
      {loading ? null : tab === 'upcoming' ? (
        data.upcoming.length === 0 ? <Card><EmptyState icon={CalendarDays} title="No upcoming classes" action={<Link to="/member/classes"><Button>Browse classes</Button></Link>} /></Card> : (
          <div className="space-y-3">{data.upcoming.map((b) => {
            const unpaid = b.status === 'PENDING' && b.schedule.class.fee > 0 && !b.payments.some((p) => p.status === 'PAID');
            return (
              <Card key={b.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="rounded-2xl bg-ink px-4 py-3 text-center text-lime"><p className="text-xs font-semibold">{new Date(b.schedule.startsAt).toLocaleDateString('en-IN', { weekday: 'short' })}</p><p className="text-2xl font-extrabold">{new Date(b.schedule.startsAt).getDate()}</p></div>
                <div className="min-w-0 flex-1"><p className="font-bold">{b.schedule.class.name}</p><p className="text-sm text-slate-500">{fmtTime(b.schedule.startsAt)} · {b.schedule.class.trainer.user.name} · {b.schedule.class.location}</p><p className="text-xs text-slate-400">Free cancellation until {b.schedule.class.cancelCutoffHours}h before</p></div>
                <StatusBadge status={unpaid ? 'CREATED' : b.status} />
                <div className="flex gap-2">{unpaid && <Button size="sm" variant="lime" onClick={() => payBooking(b)}>Pay {inr(b.schedule.class.fee)}</Button>}<Button size="sm" variant="outline" onClick={() => setCancel(b)}>Cancel</Button></div>
              </Card>
            );
          })}</div>
        )
      ) : tab === 'pt' ? (
        sessions.data?.length === 0 ? <Card><EmptyState icon={Users} title="No PT sessions yet" action={<Link to="/member/find-trainers"><Button>Find a trainer</Button></Link>} /></Card> : (
          <div className="space-y-3">{sessions.data?.map((s) => (
            <Card key={s.id} className="flex flex-wrap items-center gap-4 p-4">
              <Avatar name={s.trainer.user.name} src={s.trainer.user.avatarUrl} />
              <div className="min-w-0 flex-1"><p className="font-bold">{titleCase(s.type)} with {s.trainer.user.name}</p><p className="text-sm text-slate-500">{fmtDateTime(s.startsAt)} · {s.fee ? inr(s.fee) : 'Free'}{s.fee > 0 && (s.isPaid ? ' · paid' : ' · unpaid')}</p>{s.trainerNotes && <p className="text-xs text-slate-500">Coach notes: {s.trainerNotes}</p>}</div>
              <StatusBadge status={s.status} />
              <div className="flex gap-2">
                {['ACCEPTED', 'COMPLETED'].includes(s.status) && s.fee > 0 && !s.isPaid && <Button size="sm" variant="lime" onClick={() => paySession(s)}>Pay {inr(s.fee)}</Button>}
                {['REQUESTED', 'ACCEPTED'].includes(s.status) && <Button size="sm" variant="outline" onClick={async () => { await run(() => api.post(`/member/sessions/${s.id}/cancel`), { success: 'Session cancelled' }); sessions.reload(); }}>Cancel</Button>}
                {s.status === 'COMPLETED' && <Button size="sm" variant="ghost" icon={Star} onClick={() => setReview({ trainerId: s.trainerId, name: s.trainer.user.name, rating: 5, comment: '' })}>Review</Button>}
              </div>
            </Card>
          ))}</div>
        )
      ) : tab === 'waitlist' ? (
        data.waitlist.length === 0 ? <Card><EmptyState title="Not on any waiting lists" /></Card> : <div className="space-y-2">{data.waitlist.map((w) => <Card key={w.id} className="flex items-center justify-between p-4"><span><b>{w.schedule.class.name}</b> · {fmtDateTime(w.schedule.startsAt)} · position #{w.position}</span><Button size="sm" variant="ghost" icon={X} onClick={async () => { await run(() => api.delete(`/member/classes/${w.scheduleId}/waitlist`), { success: 'Left waiting list' }); reload(); }}>Leave</Button></Card>)}</div>
      ) : (
        <Card className="divide-y divide-slate-100">{data.history.length === 0 && <EmptyState title="No booking history" />}{data.history.map((b) => <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm"><span><b>{b.schedule.class.name}</b> · {fmtDateTime(b.schedule.startsAt)} · {b.schedule.class.trainer.user.name}</span><span className="flex items-center gap-2"><StatusBadge status={b.status} />{b.status === 'ATTENDED' && <Button size="sm" variant="ghost" icon={Star} onClick={() => setReview({ classId: b.schedule.class.id, name: b.schedule.class.name, rating: 5, comment: '' })}>Rate</Button>}</span></div>)}</Card>
      )}
      <ConfirmDialog open={Boolean(cancel)} onClose={() => setCancel(null)} title="Cancel booking?" body={cancel && `${cancel.schedule.class.name} on ${fmtDateTime(cancel.schedule.startsAt)}. ${cancel.schedule.class.cancellationPolicy || ''} Paid bookings are refunded automatically.`} confirmLabel="Cancel booking" danger busy={busy} onConfirm={async () => { await run(() => api.post(`/member/bookings/${cancel.id}/cancel`), { success: 'Booking cancelled' }); setCancel(null); reload(); }} />
      <Modal open={Boolean(review)} onClose={() => setReview(null)} title={`Review ${review?.name}`} size="sm" footer={<Button loading={busy} onClick={async () => { const { name, ...body } = review; await run(() => api.post('/member/reviews', body), { success: 'Thanks for your review!' }); setReview(null); }}>Submit review</Button>}>
        {review && <div className="space-y-4"><Stars value={review.rating} size="lg" onChange={(r) => setReview({ ...review, rating: r })} /><Textarea value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })} placeholder="What did you like?" /></div>}
      </Modal>
    </div>
  );
}

// ───────── Workouts ─────────
export function Workouts() {
  const { data, loading, error, refetch, reload } = useApi('/member/workouts');
  const history = useApi('/member/workouts/history');
  const [tab, setTab] = useState('today');
  const [video, setVideo] = useState(null);
  const [ai, setAi] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const { run, busy } = useAction();
  const cur = data?.current;
  const [logs, setLogs] = useState({});
  useEffect(() => { if (cur) setLogs(Object.fromEntries(cur.today.exercises.map((e) => [e.id, { setsDone: e.log?.setsDone ?? e.sets, repsDone: e.log?.repsDone ?? (parseInt(e.reps, 10) || ''), weightKg: e.log?.weightKg ?? e.weightKg ?? '', durationMin: e.log?.durationMin ?? '', completed: e.log?.completed || false }]))); }, [cur]);
  const log = async (e, completed) => {
    const l = logs[e.id];
    await run(() => api.post('/member/workouts/log', { workoutExerciseId: e.id, setsDone: Number(l.setsDone) || 0, repsDone: l.repsDone === '' ? null : Number(l.repsDone), weightKg: l.weightKg === '' ? null : Number(l.weightKg), durationMin: l.durationMin === '' ? null : Number(l.durationMin), completed }), { success: completed ? `${e.exercise.name} done ✅` : 'Saved' });
    setLogs({ ...logs, [e.id]: { ...l, completed } }); history.reload();
  };
  const done = cur ? cur.today.exercises.filter((e) => logs[e.id]?.completed).length : 0;
  const days = cur ? [...new Set(cur.plan.exercises.map((e) => e.day))].sort((a, b) => a - b) : [];
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      <PageHeader title="My workouts" subtitle={cur ? `${cur.plan.title} · by ${cur.plan.trainer.user.name}` : 'Your training plan, exercise by exercise.'} actions={<Button variant="outline" icon={Sparkles} onClick={() => setAi({ goal: '', daysPerWeek: 3, sessionMinutes: 60, equipment: 'full gym', notes: '' })}>Ask AI for a plan</Button>} />
      {data?.pendingAiReview > 0 && <p className="mb-4 flex items-center gap-2 rounded-2xl bg-violet-50 p-3 text-sm text-violet-800 ring-1 ring-violet-200"><Bot className="h-4 w-4" />Your AI-generated plan is waiting for your trainer's review.</p>}
      {!cur ? <Card><EmptyState icon={Dumbbell} title="No active workout plan" body="Your trainer will assign a plan, or you can request an AI draft for them to review." /></Card> : (
        <>
          <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ value: 'today', label: `Today · Day ${cur.today.day}` }, { value: 'plan', label: 'Full plan' }, { value: 'history', label: 'History' }]} />
          {tab === 'today' && (cur.today.exercises.length === 0 ? <Card><EmptyState icon={Heart} title="Rest day" body="No exercises scheduled today. Stretch, walk, hydrate." /></Card> : (
            <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
              <div className="space-y-3">{cur.today.exercises.map((e, i) => {
                const l = logs[e.id] || {};
                return (
                  <Card key={e.id} className={cn('p-4 transition', l.completed && 'ring-2 ring-lime')}>
                    <div className="flex items-start gap-4">
                      <button onClick={() => setVideo(e.exercise)} className="relative shrink-0" aria-label={`Watch ${e.exercise.name}`}><SmartImage src={e.exercise.imageUrl} alt={e.exercise.name} className="h-20 w-20 rounded-2xl" /><PlayCircle className="absolute inset-0 m-auto h-8 w-8 text-white drop-shadow" /></button>
                      <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-slate-400">Exercise {i + 1}</p><p className="text-lg font-bold">{e.exercise.name}</p><p className="text-sm text-slate-500">{e.sets} sets × {e.reps}{e.weightKg ? ` @ ${e.weightKg} kg` : ''} · rest {e.restSec}s</p>{e.notes && <p className="mt-1 text-xs text-slate-500">💬 {e.notes}</p>}</div>
                      {l.completed && <CheckCircle2 className="h-7 w-7 text-emerald-600" />}
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {[['setsDone', 'Sets done'], ['repsDone', 'Reps'], ['weightKg', 'Weight (kg)'], ['durationMin', 'Minutes']].map(([k, lbl]) => <Field key={k} label={lbl}><Input type="number" value={l[k] ?? ''} onChange={(ev) => setLogs({ ...logs, [e.id]: { ...l, [k]: ev.target.value } })} /></Field>)}
                      <div className="col-span-2 flex items-end gap-2 sm:col-span-1">{l.completed ? <Button variant="outline" className="w-full" size="md" onClick={() => log(e, false)}>Undo</Button> : <Button variant="lime" className="w-full" onClick={() => log(e, true)}>Done</Button>}</div>
                    </div>
                  </Card>
                );
              })}</div>
              <Card className="h-fit p-5 text-center lg:sticky lg:top-24"><Ring value={done} max={cur.today.exercises.length} label={`${done}/${cur.today.exercises.length}`} sub="completed" size={140} /><p className="mt-4 text-sm text-slate-500">{done === cur.today.exercises.length ? 'Workout complete! 🎉 Streak extended.' : 'Log each exercise as you go – finishing one keeps your streak alive.'}</p><WorkoutTimer /></Card>
            </div>
          ))}
          {tab === 'plan' && <div className="space-y-4"><Card className="p-5 text-sm text-slate-600 whitespace-pre-line">{cur.plan.description || 'No description.'}</Card>{days.map((d) => <Card key={d} className="p-5"><p className="font-bold">Day {d}{d === cur.today.day && <Badge tone="lime" className="ml-2">Today</Badge>}</p><ul className="mt-3 divide-y divide-slate-100">{cur.plan.exercises.filter((e) => e.day === d).map((e) => <li key={e.id} className="flex items-center justify-between py-2 text-sm"><button className="flex items-center gap-2 font-semibold hover:underline" onClick={() => setVideo(e.exercise)}><PlayCircle className="h-4 w-4 text-slate-400" />{e.exercise.name}</button><span className="text-slate-500">{e.sets}×{e.reps}{e.weightKg ? ` @ ${e.weightKg}kg` : ''}</span></li>)}</ul></Card>)}</div>}
          {tab === 'history' && (history.data?.length ? <div className="space-y-3">{history.data.map((h) => <HistoryDay key={h.date} h={h} />)}</div> : <Card><EmptyState title="No workouts logged yet" /></Card>)}
        </>
      )}
      <Modal open={Boolean(video)} onClose={() => setVideo(null)} title={video?.name} subtitle={video && `${video.targetMuscle} · ${titleCase(video.difficulty)}`} size="lg">
        {video && <div className="space-y-4 text-sm">{video.videoUrl ? <VideoEmbed url={video.videoUrl} title={video.name} /> : <SmartImage src={video.imageUrl} alt={video.name} className="h-64 w-full rounded-2xl" />}<p>{video.instructions}</p>{video.commonMistakes && <p className="rounded-xl bg-amber-50 p-3 text-amber-800"><b>Avoid:</b> {video.commonMistakes}</p>}{video.safetyTips && <p className="rounded-xl bg-emerald-50 p-3 text-emerald-800"><b>Safety:</b> {video.safetyTips}</p>}</div>}
      </Modal>
      <Modal open={Boolean(ai)} onClose={() => { setAi(null); setAiResult(null); }} title="AI workout suggestion" subtitle="Your trainer reviews the plan before it appears in your workouts." footer={!aiResult && <Button icon={Sparkles} loading={busy} disabled={!ai?.goal} onClick={async () => { const r = await run(() => api.post('/member/ai/workout-request', { ...ai, daysPerWeek: Number(ai.daysPerWeek), sessionMinutes: Number(ai.sessionMinutes) })); setAiResult(r.data); reload(); }}>Generate & send to trainer</Button>}>
        {ai && !aiResult && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Your goal" className="md:col-span-2"><Input value={ai.goal} onChange={(e) => setAi({ ...ai, goal: e.target.value })} placeholder="e.g. Lose fat and get stronger" /></Field>
          <Field label="Days per week"><Input type="number" min={1} max={6} value={ai.daysPerWeek} onChange={(e) => setAi({ ...ai, daysPerWeek: e.target.value })} /></Field>
          <Field label="Minutes per session"><Input type="number" value={ai.sessionMinutes} onChange={(e) => setAi({ ...ai, sessionMinutes: e.target.value })} /></Field>
          <Field label="Equipment"><Select value={ai.equipment} onChange={(e) => setAi({ ...ai, equipment: e.target.value })} options={[{ value: 'full gym', label: 'Full gym' }, { value: 'dumbbells only', label: 'Dumbbells only' }, { value: 'bodyweight', label: 'Bodyweight' }]} /></Field>
          <Field label="Injuries or notes"><Input value={ai.notes} onChange={(e) => setAi({ ...ai, notes: e.target.value })} /></Field>
        </div>}
        {aiResult && <div className="space-y-3 text-sm">{aiResult.medicalNotice && <p className="rounded-xl bg-amber-50 p-3 text-amber-800">⚠ You mentioned a health condition – please get clearance from a doctor before starting.</p>}<p className="font-semibold text-emerald-700">✅ {aiResult.message}</p><p><b>{aiResult.plan.title}</b> – {aiResult.plan.summary}</p><ul className="list-disc space-y-1 pl-5">{aiResult.plan.days.map((d) => <li key={d.day}>Day {d.day}: {d.focus} ({d.exercises.length} exercises)</li>)}</ul><p className="text-xs text-slate-500">Generated by {aiResult.source === 'claude' ? 'Claude' : 'the FITCORE rules engine'}.</p></div>}
      </Modal>
    </Async>
  );
}

function HistoryDay({ h }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="p-4">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)}><span><b>{fmtDate(h.date, { weekday: 'short', day: 'numeric', month: 'short' })}</b> · {h.completed}/{h.exercises.length} exercises{h.volume > 0 && ` · ${Math.round(h.volume).toLocaleString('en-IN')} kg volume`}{h.duration > 0 && ` · ${h.duration} min`}</span><ChevronDown className={cn('h-4 w-4 transition', open && 'rotate-180')} /></button>
      {open && <ul className="mt-3 divide-y divide-slate-100 text-sm">{h.exercises.map((e, i) => <li key={i} className="flex justify-between py-1.5"><span>{e.completed ? '✅' : '⬜'} {e.name}</span><span className="text-slate-500">{e.sets}×{e.reps ?? '-'}{e.weightKg ? ` @ ${e.weightKg}kg` : ''}</span></li>)}</ul>}
    </Card>
  );
}

function WorkoutTimer() {
  const [sec, setSec] = useState(0);
  const [on, setOn] = useState(false);
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => setSec((s) => s + 1), 1000); return () => clearInterval(t); }, [on]);
  return (
    <div className="mt-5 rounded-2xl bg-soft p-4">
      <p className="flex items-center justify-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500"><Timer className="h-3.5 w-3.5" />Workout timer</p>
      <p className="my-2 font-mono text-3xl font-bold">{String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}</p>
      <div className="flex justify-center gap-2"><Button size="sm" variant={on ? 'outline' : 'primary'} onClick={() => setOn(!on)}>{on ? 'Pause' : 'Start'}</Button><Button size="sm" variant="ghost" onClick={() => { setOn(false); setSec(0); }}>Reset</Button></div>
    </div>
  );
}
