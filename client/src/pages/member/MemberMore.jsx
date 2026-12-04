import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Droplets, Plus, Trash2, Salad, Scale, Camera, Ticket, Check, Download, CreditCard, QrCode, Flame, ScanLine, Lock, Snowflake, ArrowUpCircle, RefreshCw } from 'lucide-react';
import { api, downloadFile } from '../../lib/api';
import { useApi, useAction } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { usePay } from '../../context/PaymentContext';
import { inr, fmtDate, fmtDateTime, titleCase, isoDate, daysUntil, methodLabel } from '../../lib/format';
import { Async, Badge, Button, Card, CardHeader, DemoBadge, EmptyState, Field, Input, Modal, PageHeader, ProgressBar, Ring, Select, SmartImage, Stagger, StatCard, StatusBadge, Tabs, Textarea, Toggle, cn } from '../../components/ui';
import DataTable from '../../components/ui/DataTable';
import { ChartCard, Bars, Lines } from '../../components/ui/Charts';
import { MediaInput } from '../../components/shared/Shared';

const MEAL_LABEL = { BREAKFAST: '🍳 Breakfast', LUNCH: '🍛 Lunch', SNACK: '🥜 Snack', DINNER: '🍲 Dinner' };

// ───────── Nutrition ─────────
export function Nutrition() {
  const [date, setDate] = useState(isoDate());
  const { data, loading, error, refetch, reload } = useApi('/member/nutrition', { date });
  const [add, setAdd] = useState(null);
  const { run, busy } = useAction();
  const logWater = async (ml) => { await run(() => api.post('/member/nutrition/log', { waterMl: ml, date }), { success: `+${ml} ml water 💧` }); reload(); };
  const logMeal = async (m) => { await run(() => api.post('/member/nutrition/log', { mealType: m.mealType, foodName: m.foodName, calories: m.calories, protein: m.protein, carbs: m.carbs, fats: m.fats, date }), { success: `${m.foodName} logged` }); reload(); };
  const p = data?.plan; const t = data?.totals;
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-5">
          <PageHeader title="Nutrition" subtitle={p ? `${p.title} · by ${p.trainer.user.name}` : 'Track meals, water and macros.'} actions={<><Input type="date" value={date} max={isoDate()} onChange={(e) => setDate(e.target.value)} className="w-44" aria-label="Date" /><Button icon={Plus} onClick={() => setAdd({ mealType: 'SNACK', foodName: '', calories: '', protein: '', carbs: '', fats: '' })}>Log food</Button></>} />
          <div className="grid gap-4 lg:grid-cols-4">
            <Card className="flex flex-col items-center justify-center p-5 text-center"><Ring value={t.calories} max={p?.dailyCalories || 2000} label={t.calories} sub={`of ${p?.dailyCalories || 2000} kcal`} size={150} /><p className="mt-2 text-sm text-slate-500">{Math.max(0, (p?.dailyCalories || 2000) - t.calories)} kcal left</p></Card>
            <Card className="space-y-4 p-5 lg:col-span-2"><p className="font-bold">Macros</p>{[['Protein', t.protein, p?.proteinG || 120, 'green'], ['Carbs', t.carbs, p?.carbsG || 250, 'lime'], ['Fats', t.fats, p?.fatsG || 60, 'ink']].map(([l, v, max, tone]) => <div key={l}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{l}</span><span className="text-slate-500">{v} / {max} g</span></div><ProgressBar value={v} max={max} tone={tone} /></div>)}</Card>
            <Card className="p-5"><p className="flex items-center gap-2 font-bold"><Droplets className="h-4 w-4 text-sky-500" />Water</p><p className="mt-2 text-3xl font-extrabold">{(t.waterMl / 1000).toFixed(2)} <span className="text-base font-medium text-slate-400">/ {p?.waterLiters || 3} L</span></p><ProgressBar value={t.waterMl} max={(p?.waterLiters || 3) * 1000} className="mt-2" /><div className="mt-3 flex gap-2">{[250, 500].map((ml) => <Button key={ml} size="sm" variant="outline" loading={busy} onClick={() => logWater(ml)}>+{ml} ml</Button>)}</div></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader title="Today's meal plan" subtitle={p ? 'Tap a meal to log it' : undefined} />
              {!p ? <EmptyState icon={Salad} title="No meal plan assigned" body="Your trainer will share one – you can still log food." /> : <ul className="space-y-2 p-4">{p.meals.map((m) => { const logged = data.logs.some((l) => l.foodName === m.foodName); return <li key={m.id}><button disabled={logged} onClick={() => logMeal(m)} className={cn('flex w-full items-center gap-3 rounded-2xl p-3 text-left transition', logged ? 'bg-lime/20' : 'bg-soft hover:ring-2 hover:ring-lime')}><span className="w-24 shrink-0 text-xs font-semibold text-slate-500">{MEAL_LABEL[m.mealType]}<br />{m.time}</span><span className="flex-1"><span className="block text-sm font-semibold">{m.foodName}</span><span className="text-xs text-slate-500">{m.quantity} · P{Math.round(m.protein)} C{Math.round(m.carbs)} F{Math.round(m.fats)}</span></span><span className="text-sm font-bold">{m.calories}</span>{logged && <Check className="h-4 w-4 text-emerald-600" />}</button></li>; })}{p.notes && <li className="rounded-xl bg-sky-50 p-3 text-xs text-sky-800">💡 {p.notes}</li>}</ul>}
            </Card>
            <Card><CardHeader title="Food log" subtitle={fmtDate(date)} />
              <ul className="divide-y divide-slate-100 px-4 pb-4">{data.logs.length === 0 && <li className="py-8 text-center text-sm text-slate-500">Nothing logged yet.</li>}{data.logs.map((l) => <li key={l.id} className="flex items-center gap-3 py-2.5 text-sm"><span className="flex-1">{l.foodName ? <><b>{l.foodName}</b> <span className="text-xs text-slate-400">{l.mealType && titleCase(l.mealType)}</span></> : <span className="text-sky-600">💧 {l.waterMl} ml water</span>}</span>{l.calories > 0 && <span className="font-semibold">{l.calories} kcal</span>}<button aria-label="Delete entry" onClick={async () => { await run(() => api.delete(`/member/nutrition/log/${l.id}`)); reload(); }} className="text-slate-300 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></li>)}</ul>
            </Card>
          </div>
          <ChartCard title="Calories – last 7 days" data={data.weekly} columns={[{ key: 'label', header: 'Day' }, { key: 'value', header: 'kcal' }]} height={220}><Bars data={data.weekly} x="label" bars={[{ key: 'value', name: 'Calories' }]} /></ChartCard>
          <Modal open={Boolean(add)} onClose={() => setAdd(null)} title="Log food" footer={<Button loading={busy} disabled={!add?.foodName} onClick={async () => { await run(() => api.post('/member/nutrition/log', { ...add, date, calories: Number(add.calories || 0), protein: Number(add.protein || 0), carbs: Number(add.carbs || 0), fats: Number(add.fats || 0) }), { success: 'Logged' }); setAdd(null); reload(); }}>Save</Button>}>
            {add && <div className="grid grid-cols-2 gap-4"><Field label="Meal"><Select value={add.mealType} onChange={(e) => setAdd({ ...add, mealType: e.target.value })} options={Object.keys(MEAL_LABEL)} /></Field><Field label="Food"><Input value={add.foodName} onChange={(e) => setAdd({ ...add, foodName: e.target.value })} placeholder="2 idlis + sambar" /></Field>{['calories', 'protein', 'carbs', 'fats'].map((k) => <Field key={k} label={k === 'calories' ? 'Calories (kcal)' : `${titleCase(k)} (g)`}><Input type="number" value={add[k]} onChange={(e) => setAdd({ ...add, [k]: e.target.value })} /></Field>)}</div>}
          </Modal>
        </div>
      )}
    </Async>
  );
}

// ───────── Progress ─────────
export function Progress() {
  const { data, loading, error, refetch, reload } = useApi('/member/progress');
  const [meas, setMeas] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [metric, setMetric] = useState('weightKg');
  const [compare, setCompare] = useState([]);
  const { run, busy } = useAction();
  const ms = data?.measurements || [];
  const first = ms[0]; const last = ms[ms.length - 1];
  const series = ms.map((m) => ({ date: fmtDate(m.date, { day: 'numeric', month: 'short' }), value: m[metric] }));
  const METRICS = [['weightKg', 'Weight (kg)'], ['bmi', 'BMI'], ['bodyFatPct', 'Body fat %'], ['waistCm', 'Waist (cm)'], ['chestCm', 'Chest (cm)'], ['armsCm', 'Arms (cm)']];
  const cmp = (data?.photos || []).filter((p) => compare.includes(p.id));
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      <PageHeader title="Fitness progress" subtitle="Weight, BMI, body fat, measurements and progress photos." actions={<><Button variant="outline" icon={Camera} onClick={() => setPhoto({ url: '', caption: '' })}>Add photo</Button><Button icon={Scale} onClick={() => setMeas({ weightKg: last?.weightKg || '', heightCm: data?.profile.heightCm || '', bodyFatPct: '', waistCm: '', chestCm: '', hipsCm: '', armsCm: '', thighsCm: '', targetWeightKg: last?.targetWeightKg || '' })}>Log measurements</Button></>} />
      {ms.length === 0 ? <Card><EmptyState icon={Scale} title="Start tracking" body="Log your first measurements to see your progress over time." action={<Button onClick={() => setMeas({ weightKg: '', heightCm: data?.profile.heightCm || '', bodyFatPct: '', waistCm: '', chestCm: '', hipsCm: '', armsCm: '', thighsCm: '', targetWeightKg: '' })}>Log measurements</Button>} /></Card> : (
        <div className="space-y-5">
          <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard tone="dark" label="Current weight" value={last.weightKg} format={(v) => `${v.toFixed(1)} kg`} hint={`${(last.weightKg - first.weightKg).toFixed(1)} kg since ${fmtDate(first.date)}`} />
            <StatCard label="BMI" value={last.bmi || 0} format={(v) => (last.bmi ? v.toFixed(1) : '—')} hint={last.bmi ? (last.bmi < 18.5 ? 'Underweight range' : last.bmi < 25 ? 'Healthy range' : last.bmi < 30 ? 'Overweight range' : 'Obese range') : 'Add height'} />
            <StatCard label="Body fat" value={last.bodyFatPct || 0} format={(v) => (last.bodyFatPct ? `${v.toFixed(1)}%` : '—')} />
            <StatCard label="Target" value={last.targetWeightKg || 0} format={(v) => (last.targetWeightKg ? `${v.toFixed(1)} kg` : '—')} hint={last.targetWeightKg ? `${Math.abs(last.weightKg - last.targetWeightKg).toFixed(1)} kg to go` : undefined} />
          </Stagger>
          <ChartCard title="Progress over time" data={series} columns={[{ key: 'date', header: 'Date' }, { key: 'value', header: METRICS.find((m) => m[0] === metric)[1] }]} action={<Select value={metric} onChange={(e) => setMetric(e.target.value)} options={METRICS.map(([value, label]) => ({ value, label }))} className="!h-8 !w-40 !py-1 text-xs" />}>
            <Lines data={series} x="date" lines={[{ key: 'value', name: METRICS.find((m) => m[0] === metric)[1] }]} />
          </ChartCard>
          <DataTable rows={[...ms].reverse()} toolbar={<p className="font-bold">Measurement history</p>} columns={[{ key: 'date', header: 'Date', render: (m) => fmtDate(m.date) }, { key: 'weightKg', header: 'Weight', render: (m) => `${m.weightKg} kg` }, { key: 'bmi', header: 'BMI' }, { key: 'bodyFatPct', header: 'Fat %', render: (m) => m.bodyFatPct ?? '—' }, { key: 'waistCm', header: 'Waist', render: (m) => m.waistCm ?? '—', hideOnMobile: true }, { key: 'chestCm', header: 'Chest', render: (m) => m.chestCm ?? '—', hideOnMobile: true }, { key: 'x', header: '', render: (m) => <button aria-label="Delete" onClick={async () => { await run(() => api.delete(`/member/progress/measurements/${m.id}`)); reload(); }} className="text-slate-300 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> }]} />
        </div>
      )}
      <Card className="mt-5 p-5">
        <div className="flex items-center justify-between"><p className="font-bold">Progress photos</p>{cmp.length === 2 && <Badge tone="lime">Comparing 2 photos</Badge>}</div>
        {data?.photos.length === 0 ? <EmptyState icon={Camera} title="No photos yet" body="Photos are private to you and your trainer." /> : (
          <>
            {cmp.length === 2 && <div className="mt-4 grid grid-cols-2 gap-3">{cmp.sort((a, b) => new Date(a.takenAt) - new Date(b.takenAt)).map((p) => <div key={p.id}><SmartImage src={p.url} alt={p.caption || ''} className="aspect-[3/4] w-full rounded-2xl" /><p className="mt-1 text-center text-xs text-slate-500">{fmtDate(p.takenAt)}</p></div>)}</div>}
            <div className="mt-4 grid grid-cols-3 gap-3 md:grid-cols-6">{data?.photos.map((p) => <div key={p.id} className="group relative"><button onClick={() => setCompare(compare.includes(p.id) ? compare.filter((x) => x !== p.id) : [...compare, p.id].slice(-2))} className={cn('block w-full overflow-hidden rounded-2xl ring-2', compare.includes(p.id) ? 'ring-lime' : 'ring-transparent')}><SmartImage src={p.url} alt={p.caption || ''} className="aspect-square w-full" /></button><p className="mt-1 text-[11px] text-slate-500">{fmtDate(p.takenAt)}</p><button aria-label="Delete photo" onClick={async () => { await run(() => api.delete(`/member/progress/photos/${p.id}`)); reload(); }} className="absolute right-1 top-1 hidden rounded-lg bg-white/90 p-1 text-rose-600 group-hover:block"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div>
            <p className="mt-2 text-xs text-slate-400">Select two photos to compare side by side.</p>
          </>
        )}
      </Card>
      <Modal open={Boolean(meas)} onClose={() => setMeas(null)} title="Log measurements" footer={<Button loading={busy} disabled={!meas?.weightKg} onClick={async () => { const body = Object.fromEntries(Object.entries(meas).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, Number(v)])); await run(() => api.post('/member/progress/measurements', body), { success: 'Measurements saved' }); setMeas(null); reload(); }}>Save</Button>}>
        {meas && <div className="grid grid-cols-2 gap-3">{[['weightKg', 'Weight (kg) *'], ['heightCm', 'Height (cm)'], ['targetWeightKg', 'Target weight (kg)'], ['bodyFatPct', 'Body fat %'], ['waistCm', 'Waist (cm)'], ['chestCm', 'Chest (cm)'], ['hipsCm', 'Hips (cm)'], ['armsCm', 'Arms (cm)'], ['thighsCm', 'Thighs (cm)']].map(([k, l]) => <Field key={k} label={l}><Input type="number" step="0.1" value={meas[k]} onChange={(e) => setMeas({ ...meas, [k]: e.target.value })} /></Field>)}</div>}
      </Modal>
      <Modal open={Boolean(photo)} onClose={() => setPhoto(null)} title="Add progress photo" footer={<Button loading={busy} disabled={!photo?.url} onClick={async () => { await run(() => api.post('/member/progress/photos', { url: photo.url, caption: photo.caption || undefined }), { success: 'Photo added' }); setPhoto(null); reload(); }}>Save</Button>}>
        {photo && <div className="space-y-4"><MediaInput label="Photo" value={photo.url} onChange={(v) => setPhoto({ ...photo, url: v })} /><Field label="Caption"><Input value={photo.caption} onChange={(e) => setPhoto({ ...photo, caption: e.target.value })} /></Field></div>}
      </Modal>
    </Async>
  );
}

// ───────── Membership ─────────
export function Membership() {
  const { data, loading, error, refetch, reload } = useApi('/member/membership');
  const { user } = useAuth();
  const [buy, setBuy] = useState(null);
  const [quote, setQuote] = useState(null);
  const pay = usePay();
  const { run, busy } = useAction();
  const getQuote = async (b) => { const r = await run(() => api.post('/member/membership/quote', { planId: b.plan.id, couponCode: b.coupon || undefined, mode: b.mode })); setQuote(r.data); };
  const checkout = async () => {
    const r = await run(() => api.post('/member/membership/checkout', { planId: buy.plan.id, couponCode: buy.coupon || undefined, mode: buy.mode }));
    setBuy(null); setQuote(null);
    if ((await pay(r.data)) === 'PAID') reload();
  };
  const open = (plan, mode) => { setBuy({ plan, mode, coupon: '' }); setQuote(null); run(() => api.post('/member/membership/quote', { planId: plan.id, mode })).then((r) => setQuote(r.data)).catch(() => {}); };
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-5">
          <PageHeader title="Membership" subtitle={`Your plan at ${user.gym?.name}.`} />
          {data.current ? (
            <Card className="relative overflow-hidden bg-ink p-6 text-white">
              <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-lime/25 blur-3xl" />
              <div className="relative flex flex-wrap items-center justify-between gap-6">
                <div><Badge tone="lime">Active</Badge><p className="mt-2 text-3xl font-extrabold">{data.current.plan.name}</p><p className="text-white/60">{fmtDate(data.current.startDate)} → {fmtDate(data.current.endDate)}{data.current.plan.sessionLimit && ` · ${data.current.sessionsUsed}/${data.current.plan.sessionLimit} sessions used`}</p></div>
                <div className="text-center"><p className="text-5xl font-extrabold text-lime">{daysUntil(data.current.endDate)}</p><p className="text-xs text-white/50">days left</p></div>
                <div className="flex flex-col gap-2"><Button variant="lime" icon={RefreshCw} onClick={() => open(data.current.plan, 'renew')}>Renew</Button><Toggle checked={data.current.autoRenew} onChange={async (v) => { await run(() => api.patch('/member/membership/auto-renew', { autoRenew: v }), { success: v ? 'Renewal reminders on' : 'Turned off' }); reload(); }} label={<span className="text-white/70">Remind me to renew</span>} /></div>
              </div>
            </Card>
          ) : data.frozen ? <Card className="flex items-center gap-4 p-5"><Snowflake className="h-8 w-8 text-sky-500" /><div><p className="font-bold">{data.frozen.plan.name} is frozen</p><p className="text-sm text-slate-500">Contact the front desk to resume – your end date extends by the frozen days.</p></div></Card>
            : <Card className="flex items-center gap-4 border-amber-200 bg-amber-50 p-5"><Lock className="h-8 w-8 text-amber-600" /><div><p className="font-bold text-amber-900">No active membership</p><p className="text-sm text-amber-800">Choose a plan below to unlock classes, check-in and booking.</p></div></Card>}
          <div><h2 className="mb-3 text-lg font-bold">{data.current ? 'Upgrade or buy another plan' : 'Choose a plan'}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.plans.filter((p) => p.price > 0).map((p) => {
              const isCurrent = data.current?.planId === p.id;
              const canUpgrade = data.current && p.price > data.current.plan.price;
              return (
                <Card key={p.id} className={cn('flex flex-col p-5', p.isPopular && 'ring-2 ring-ink')}>
                  <div className="flex items-start justify-between"><div><Badge>{titleCase(p.type)}</Badge><p className="mt-2 text-lg font-bold">{p.name}</p></div>{p.isPopular && <Badge tone="ink">Popular</Badge>}</div>
                  <p className="mt-2 text-3xl font-extrabold">{inr(p.price)}</p><p className="text-sm text-slate-500">{p.durationDays} days · {p.sessionLimit ? `${p.sessionLimit} sessions` : 'unlimited'} · {inr(Math.round(p.price / (p.durationDays / 30)))}/mo</p>
                  <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-600">{p.features.map((f) => <li key={f} className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600" />{f}</li>)}</ul>
                  <div className="mt-4 flex gap-2">{canUpgrade ? <Button className="flex-1" icon={ArrowUpCircle} onClick={() => open(p, 'upgrade')}>Upgrade now</Button> : <Button className="flex-1" variant={isCurrent ? 'outline' : 'primary'} onClick={() => open(p, data.current ? 'renew' : 'new')}>{isCurrent ? 'Renew' : data.current ? 'Buy after current' : 'Buy plan'}</Button>}</div>
                </Card>
              );
            })}</div>
          </div>
          <DataTable rows={data.history} toolbar={<p className="font-bold">Membership history</p>} columns={[{ key: 'plan', header: 'Plan', render: (s) => s.plan.name }, { key: 'period', header: 'Period', render: (s) => `${fmtDate(s.startDate)} → ${fmtDate(s.endDate)}` }, { key: 'amount', header: 'Paid', render: (s) => inr(s.amount) }, { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status === 'ACTIVE' && new Date(s.endDate) < new Date() ? 'EXPIRED' : s.status} /> }]} />
          <Modal open={Boolean(buy)} onClose={() => { setBuy(null); setQuote(null); }} title={buy?.mode === 'upgrade' ? `Upgrade to ${buy?.plan.name}` : buy?.mode === 'renew' ? `Renew ${buy?.plan.name}` : `Buy ${buy?.plan.name}`} size="sm" footer={<Button variant="lime" loading={busy} onClick={checkout} disabled={!quote}>Pay {quote && inr(quote.amount)}</Button>}>
            {buy && <div className="space-y-4">
              <p className="text-sm text-slate-500">{buy.mode === 'upgrade' ? 'Your new plan starts today. Unused days on your current plan are credited.' : buy.mode === 'renew' && data.current ? `Starts when your current plan ends (${fmtDate(data.current.endDate)}).` : 'Starts immediately after payment.'}</p>
              <div className="flex gap-2"><Input value={buy.coupon} onChange={(e) => setBuy({ ...buy, coupon: e.target.value.toUpperCase() })} placeholder="Coupon code" aria-label="Coupon code" /><Button variant="outline" onClick={() => getQuote(buy)} disabled={!buy.coupon}>Apply</Button></div>
              {quote && <div className="space-y-1.5 rounded-2xl bg-soft p-4 text-sm"><div className="flex justify-between"><span>Plan price</span><span>{inr(quote.planPrice)}</span></div>{quote.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Coupon {quote.coupon?.code}</span><span>−{inr(quote.discount)}</span></div>}{quote.credit > 0 && <div className="flex justify-between text-emerald-700"><span>Unused-days credit</span><span>−{inr(quote.credit)}</span></div>}<div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><span>Total (incl. GST)</span><span>{inr(quote.amount)}</span></div></div>}
              <p className="flex items-center gap-1.5 text-xs text-slate-500"><CreditCard className="h-3.5 w-3.5" />UPI, cards, net banking & wallets via Razorpay.</p>
            </div>}
          </Modal>
        </div>
      )}
    </Async>
  );
}

// ───────── Payments ─────────
export function Payments() {
  const { data, loading } = useApi('/member/payments');
  const paid = (data || []).filter((p) => p.status === 'PAID').reduce((s, p) => s + p.amount, 0);
  return (
    <div className="space-y-5">
      <PageHeader title="Payments" subtitle="Your payment history and invoices." />
      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-3"><StatCard tone="dark" label="Total paid" value={paid} format={inr} icon={CreditCard} /><StatCard label="Transactions" value={data?.length || 0} /><StatCard label="Refunds" value={(data || []).reduce((s, p) => s + p.refunds.reduce((a, r) => a + r.amount, 0), 0)} format={inr} /></Stagger>
      <DataTable loading={loading} rows={data || []} empty={<EmptyState icon={CreditCard} title="No payments yet" />} columns={[
        { key: 'description', header: 'Item', render: (p) => <span className="font-semibold text-ink">{p.description}</span> },
        { key: 'amount', header: 'Amount', render: (p) => inr(p.amount), sortable: true },
        { key: 'method', header: 'Method', render: (p) => methodLabel(p), hideOnMobile: true },
        { key: 'status', header: 'Status', render: (p) => <span className="flex items-center gap-1.5"><StatusBadge status={p.status} />{p.isDemo && <DemoBadge />}</span> },
        { key: 'date', header: 'Date', render: (p) => fmtDateTime(p.paidAt || p.createdAt) },
        { key: 'inv', header: '', render: (p) => p.invoice && <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadFile(`/payments/invoices/${p.invoice.id}/pdf`, `${p.invoice.number}.pdf`)}>Invoice</Button> },
      ]} />
    </div>
  );
}

// ───────── Attendance ─────────
export function Attendance() {
  const { data, loading, error, refetch, reload } = useApi('/member/attendance');
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const { run, busy } = useAction();
  const submit = async (value) => {
    const v = (value || code).trim();
    const path = v.startsWith('FITCORE-CLASS:') ? '/member/attendance/class-check-in' : '/member/attendance/check-in';
    await run(() => api.post(path, { code: v }), { success: 'Checked in – have a great session! 💪' });
    setCode(''); setScan(false); reload();
  };
  return (
    <Async loading={loading} error={error} onRetry={refetch}>
      {data && (
        <div className="space-y-5">
          <PageHeader title="Attendance" subtitle="Check in with your QR and track your consistency." />
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="flex flex-col items-center p-6 text-center"><p className="font-bold">Your check-in QR</p><p className="mb-4 text-xs text-slate-500">Show this at the front desk</p><div className="rounded-3xl bg-white p-4 shadow-lift ring-1 ring-slate-200"><QRCodeSVG value={data.qrCode} size={180} fgColor="#101827" /></div><p className="mt-3 font-mono text-[10px] text-slate-400">{data.qrCode}</p></Card>
            <Card className="space-y-4 p-6">
              <p className="font-bold">Self check-in</p>
              <p className="text-sm text-slate-500">Scan the QR at reception (gym check-in) or the one your trainer shows (class check-in).</p>
              {'BarcodeDetector' in window && <Button variant="lime" icon={ScanLine} className="w-full" onClick={() => setScan(true)}>Scan QR with camera</Button>}
              <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex gap-2"><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Or paste the code" aria-label="Check-in code" /><Button loading={busy} disabled={!code}>Go</Button></form>
            </Card>
            <Card className="flex flex-col items-center justify-center p-6 text-center"><Ring value={data.consistency} max={100} label={`${data.consistency}%`} sub="last 28 days" size={140} /><p className="mt-3 flex items-center gap-1 text-sm font-semibold"><Flame className="h-4 w-4 text-orange-500" />{data.streak.current}-day streak · best {data.streak.longest}</p></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="Weekly attendance" data={data.weeks} columns={[{ key: 'label', header: 'Week' }, { key: 'value', header: 'Visits' }]} height={220}><Bars data={data.weeks} x="label" bars={[{ key: 'value', name: 'Visits' }]} /></ChartCard>
            <Card className="p-5 lg:col-span-2"><p className="font-bold">Last 12 weeks</p><div className="mt-4 grid grid-flow-col grid-rows-7 gap-1">{data.heatmap.map((d) => <span key={d.key} title={`${d.label}: ${d.value}`} className={cn('aspect-square rounded-[4px]', d.value === 0 ? 'bg-slate-100' : d.value === 1 ? 'bg-lime/60' : 'bg-ink')} />)}</div><p className="mt-3 flex items-center gap-2 text-xs text-slate-500">Less <span className="h-3 w-3 rounded-sm bg-slate-100" /><span className="h-3 w-3 rounded-sm bg-lime/60" /><span className="h-3 w-3 rounded-sm bg-ink" /> More</p></Card>
          </div>
          <DataTable rows={data.items} toolbar={<p className="font-bold">Attendance history</p>} empty={<EmptyState icon={QrCode} title="No check-ins yet" />} columns={[{ key: 'checkInAt', header: 'Date & time', render: (a) => fmtDateTime(a.checkInAt) }, { key: 'type', header: 'For', render: (a) => a.schedule?.class.name || 'Gym floor' }, { key: 'method', header: 'Method', render: (a) => <Badge>{a.method}</Badge> }]} />
          {scan && <QrScanner onResult={submit} onClose={() => setScan(false)} />}
        </div>
      )}
    </Async>
  );
}

function QrScanner({ onResult, onClose }) {
  const [err, setErr] = useState(null);
  const ref = (video) => {
    if (!video || video.dataset.started) return;
    video.dataset.started = '1';
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((stream) => {
      video.srcObject = stream; video.play();
      const tick = async () => {
        if (!video.isConnected) { stream.getTracks().forEach((t) => t.stop()); return; }
        try { const codes = await detector.detect(video); if (codes[0]) { stream.getTracks().forEach((t) => t.stop()); onResult(codes[0].rawValue); return; } } catch { /* keep scanning */ }
        requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => setErr('Camera access was blocked. Paste the code instead.'));
  };
  return (
    <Modal open onClose={onClose} title="Scan check-in QR" size="sm">
      {err ? <p className="text-sm text-rose-600">{err}</p> : <video ref={ref} className="aspect-square w-full rounded-2xl bg-ink object-cover" muted playsInline />}
    </Modal>
  );
}

// ───────── Profile ─────────
export function Profile() {
  const { data, loading, reload } = useApi('/member/profile');
  const { user, reloadUser } = useAuth();
  const [f, setF] = useState(null);
  const [a, setA] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const { run, busy } = useAction();
  if (loading || !data) return null;
  const v = f || { dateOfBirth: data.dateOfBirth?.slice(0, 10) || '', gender: data.gender || '', heightCm: data.heightCm || '', goal: data.goal || '', experienceLevel: data.experienceLevel, medicalNotes: data.medicalNotes || '', emergencyContact: data.emergencyContact || '' };
  const acct = a || { name: user.name, phone: user.phone || '', avatarUrl: user.avatarUrl || '' };
  return (
    <div className="space-y-5">
      <PageHeader title="Profile" subtitle="Your details, fitness profile and account security." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-4 p-6 lg:col-span-2">
          <p className="font-bold">Personal & fitness details</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Full name"><Input value={acct.name} onChange={(e) => setA({ ...acct, name: e.target.value })} /></Field>
            <Field label="Phone"><Input value={acct.phone} onChange={(e) => setA({ ...acct, phone: e.target.value })} /></Field>
            <MediaInput label="Profile photo" value={acct.avatarUrl} onChange={(x) => setA({ ...acct, avatarUrl: x })} />
            <Field label="Date of birth"><Input type="date" value={v.dateOfBirth} onChange={(e) => setF({ ...v, dateOfBirth: e.target.value })} /></Field>
            <Field label="Gender"><Select value={v.gender} onChange={(e) => setF({ ...v, gender: e.target.value })} placeholder="Select" options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }, { value: 'O', label: 'Other' }]} /></Field>
            <Field label="Height (cm)"><Input type="number" value={v.heightCm} onChange={(e) => setF({ ...v, heightCm: e.target.value })} /></Field>
            <Field label="Experience"><Select value={v.experienceLevel} onChange={(e) => setF({ ...v, experienceLevel: e.target.value })} options={['BEGINNER', 'INTERMEDIATE', 'ADVANCED']} /></Field>
            <Field label="Emergency contact"><Input value={v.emergencyContact} onChange={(e) => setF({ ...v, emergencyContact: e.target.value })} /></Field>
            <Field label="Fitness goal" className="md:col-span-2"><Input value={v.goal} onChange={(e) => setF({ ...v, goal: e.target.value })} /></Field>
            <Field label="Health notes for your trainer" hint="Injuries or conditions – only your gym's staff can see this." className="md:col-span-2"><Textarea value={v.medicalNotes} onChange={(e) => setF({ ...v, medicalNotes: e.target.value })} /></Field>
          </div>
          <Button loading={busy} disabled={!f && !a} onClick={async () => {
            if (f) await run(() => api.put('/member/profile', { ...v, heightCm: v.heightCm ? Number(v.heightCm) : null, dateOfBirth: v.dateOfBirth || null }));
            if (a) { await run(() => api.patch('/auth/profile', acct)); await reloadUser(); }
            setF(null); setA(null); reload();
          }}>Save changes</Button>
        </Card>
        <div className="space-y-5">
          <Card className="p-5"><p className="font-bold">Your gym</p><p className="mt-2 text-sm"><b>{data.gym.name}</b><br /><span className="text-slate-500">{data.gym.address}</span><br /><span className="text-slate-500">{data.gym.phone}</span></p>{data.trainer && <p className="mt-3 text-sm">Trainer: <b>{data.trainer.user.name}</b></p>}</Card>
          <Card className="space-y-3 p-5"><p className="font-bold">Change password</p><Input type="password" placeholder="Current password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" /><Input type="password" placeholder="New password (8+ chars, a number)" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" /><Button size="sm" loading={busy} disabled={!pw.currentPassword || pw.newPassword.length < 8} onClick={async () => { await run(() => api.post('/auth/change-password', pw), { success: 'Password changed' }); setPw({ currentPassword: '', newPassword: '' }); }}>Update password</Button></Card>
        </div>
      </div>
    </div>
  );
}
