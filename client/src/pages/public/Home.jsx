import { Suspense, lazy, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Search, Dumbbell, Flame, HeartPulse, Bike, Swords, Activity, Sparkles, ShieldCheck, Smartphone, CalendarCheck, BarChart3, Bot, CreditCard, Check, ChevronDown, Quote, Mail } from 'lucide-react';
import { useApi, usePrefersReducedMotion } from '../../hooks/useApi';
import { api, errMsg } from '../../lib/api';
import { inr } from '../../lib/format';
import { AnimatedNumber, Avatar, Button, Stars, cn } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { Reveal, SectionTitle, GymCard, TrainerCard, ClassCard, DarkSkeleton } from './parts';

const HeroScene = lazy(() => import('../../components/three/HeroScene'));

const CATEGORIES = [
  { name: 'Strength Training', slug: 'strength-training', icon: Dumbbell, color: 'from-lime/30' },
  { name: 'HIIT', slug: 'hiit', icon: Flame, color: 'from-orange-500/30' },
  { name: 'Yoga', slug: 'yoga', icon: HeartPulse, color: 'from-sky-400/30' },
  { name: 'Cardio', slug: 'cardio', icon: Bike, color: 'from-fuchsia-500/30' },
  { name: 'Boxing', slug: 'boxing', icon: Swords, color: 'from-rose-500/30' },
  { name: 'Functional Training', slug: 'functional-training', icon: Activity, color: 'from-emerald-400/30' },
];

const WHY = [
  [CalendarCheck, 'Smart scheduling', 'Conflict-free classes, PT sessions and waiting lists that fill themselves.'],
  [Bot, 'AI coach, human-approved', 'AI drafts workouts and meal plans – certified trainers review before members see them.'],
  [CreditCard, 'UPI-first payments', 'Razorpay checkout with UPI, cards, net banking and wallets. GST invoices built in.'],
  [BarChart3, 'Real-time analytics', 'Revenue, retention, occupancy and trainer performance – live from your data.'],
  [ShieldCheck, 'Private by design', 'Every gym is an isolated tenant. Members only ever see their own data.'],
  [Smartphone, 'Works everywhere', 'Desktop, tablet and phone – QR check-in, streaks and reminders on the go.'],
];

function Hero() {
  const reduced = usePrefersReducedMotion();
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 600], [0, 120]);
  const opacity = useTransform(scrollY, [0, 500], [1, 0.2]);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState('gyms');
  const navigate = useNavigate();
  const stats = useApi('/public/stats');

  return (
    <section className="relative min-h-[100svh] overflow-hidden">
      <motion.div style={{ y: reduced ? 0 : y, opacity }} className="absolute inset-0">
        {reduced ? <div className="h-full w-full animated-gradient" /> : (
          <Suspense fallback={<div className="h-full w-full animated-gradient" />}><HeroScene mobile={isMobile} /></Suspense>
        )}
      </motion.div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />
      <div className="relative mx-auto flex min-h-[100svh] max-w-7xl flex-col justify-center px-4 pb-16 pt-28 md:px-6">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} className="max-w-3xl">
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-lime/30 bg-lime/10 px-3 py-1.5 text-xs font-semibold text-lime backdrop-blur"><Sparkles className="h-3.5 w-3.5" />India's premium gym operating system</span>
          <h1 className="text-[44px] font-extrabold leading-[0.98] sm:text-6xl lg:text-[84px]">Train harder.<br /><span className="text-gradient">Run smarter.</span></h1>
          <p className="mt-6 max-w-xl text-lg text-white/70">FITCORE connects gym owners, trainers and members in one platform – memberships, classes, workouts, nutrition and UPI payments, beautifully done.</p>
          <form onSubmit={(e) => { e.preventDefault(); navigate(`/${mode}?q=${encodeURIComponent(q)}`); }} className="glass mt-8 flex max-w-xl flex-col gap-2 rounded-2xl p-2 sm:flex-row">
            <div className="flex rounded-xl bg-white/5 p-1">
              {['gyms', 'trainers'].map((m) => <button type="button" key={m} onClick={() => setMode(m)} className={cn('rounded-lg px-3 py-2 text-sm font-semibold capitalize transition', mode === m ? 'bg-lime text-ink' : 'text-white/60')}>{m}</button>)}
            </div>
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={mode === 'gyms' ? 'City, area or gym name' : 'Trainer name or speciality'} className="h-full min-h-11 w-full rounded-xl bg-transparent pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/40" aria-label="Search" /></div>
            <Button variant="lime" type="submit">Search <ArrowRight className="h-4 w-4" /></Button>
          </form>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/guest"><Button variant="lime" size="lg">Explore the live demo <ArrowRight className="h-4 w-4" /></Button></Link>
            <Link to="/register?type=owner"><Button variant="outline-dark" size="lg">List your gym – 14 days free</Button></Link>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-14 grid max-w-2xl grid-cols-2 gap-6 sm:grid-cols-4">
          {[['Partner gyms', stats.data?.gyms], ['Expert trainers', stats.data?.trainers], ['Active members', stats.data?.members], ['Weekly classes', stats.data?.classes]].map(([l, v]) => (
            <div key={l}><p className="text-3xl font-extrabold text-lime md:text-4xl">{v != null ? <AnimatedNumber value={v} format={(n) => `${Math.round(n)}+`} /> : '—'}</p><p className="text-xs text-white/50">{l}</p></div>
          ))}
        </motion.div>
        <ChevronDown className="absolute bottom-6 left-1/2 hidden h-6 w-6 -translate-x-1/2 animate-bounce text-white/40 md:block" />
      </div>
    </section>
  );
}

function Categories() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 md:px-6">
      <Reveal><SectionTitle eyebrow="Find your thing" title="Popular fitness categories" subtitle="From heavy barbells to sunrise flows – pick what moves you." /></Reveal>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {CATEGORIES.map((c, i) => (
          <Reveal key={c.slug} delay={i * 0.05}>
            <Link to={`/trainers?category=${c.slug}`}>
              <motion.div whileHover={{ y: -8, rotateX: 6, rotateY: -6 }} style={{ transformPerspective: 800 }} className={cn('group relative h-44 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br to-charcoal p-5', c.color)}>
                <c.icon className="h-8 w-8 text-white transition group-hover:scale-110 group-hover:text-lime" />
                <p className="absolute bottom-5 left-5 right-5 text-lg font-bold leading-tight">{c.name}</p>
                <ArrowRight className="absolute right-5 top-5 h-4 w-4 -rotate-45 text-white/30 transition group-hover:rotate-0 group-hover:text-lime" />
              </motion.div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Featured() {
  const gyms = useApi('/public/gyms', { featured: 1, pageSize: 3 });
  const trainers = useApi('/public/trainers', { pageSize: 3, sort: 'rating' });
  const classes = useApi('/public/classes', { pageSize: 3 });
  const grid = (loading, items, render) => (
    <div className="grid gap-6 md:grid-cols-3">{loading ? [0, 1, 2].map((i) => <DarkSkeleton key={i} className="h-72" />) : items?.map(render)}</div>
  );
  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-6">
        <Reveal><SectionTitle eyebrow="Featured" title="Top-rated gyms" action={<Link to="/gyms" className="inline-flex items-center gap-1 text-sm font-semibold text-lime">Explore all <ArrowRight className="h-4 w-4" /></Link>} /></Reveal>
        {grid(gyms.loading, gyms.data?.items, (g) => <Reveal key={g.id}><GymCard gym={g} /></Reveal>)}
      </section>
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-6">
        <Reveal><SectionTitle eyebrow="Coaches" title="Top-rated trainers" action={<Link to="/trainers" className="inline-flex items-center gap-1 text-sm font-semibold text-lime">See all trainers <ArrowRight className="h-4 w-4" /></Link>} /></Reveal>
        {grid(trainers.loading, trainers.data?.items, (t) => <Reveal key={t.id}><TrainerCard t={t} /></Reveal>)}
      </section>
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-6">
        <Reveal><SectionTitle eyebrow="This week" title="Popular fitness classes" action={<Link to="/classes" className="inline-flex items-center gap-1 text-sm font-semibold text-lime">Full timetable <ArrowRight className="h-4 w-4" /></Link>} /></Reveal>
        {grid(classes.loading, classes.data?.items, (s) => <Reveal key={s.id}><ClassCard s={s} /></Reveal>)}
      </section>
    </>
  );
}

export function PlansGrid({ plans, cycle }) {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {plans.filter((p) => p.code !== 'TRIAL').map((p, i) => {
        const popular = p.code === 'PROFESSIONAL';
        const price = cycle === 'YEARLY' ? p.yearlyPrice : p.monthlyPrice;
        return (
          <Reveal key={p.id} delay={i * 0.08}>
            <motion.div whileHover={{ y: -6 }} className={cn('relative h-full rounded-3xl border p-7', popular ? 'border-lime bg-lime text-ink shadow-glow' : 'border-white/10 bg-charcoal/60')}>
              {popular && <span className="absolute -top-3 left-7 rounded-full bg-ink px-3 py-1 text-xs font-bold text-lime">Most popular</span>}
              <p className="text-lg font-bold">{p.name}</p>
              <p className={cn('mt-1 text-sm', popular ? 'text-ink/70' : 'text-white/50')}>{p.description}</p>
              <p className="mt-6 text-4xl font-extrabold">{inr(price)}<span className={cn('text-base font-medium', popular ? 'text-ink/60' : 'text-white/40')}>/{cycle === 'YEARLY' ? 'yr' : 'mo'}</span></p>
              {cycle === 'YEARLY' && <p className={cn('text-xs font-semibold', popular ? 'text-ink/70' : 'text-lime')}>Save {inr(p.monthlyPrice * 12 - p.yearlyPrice)} a year</p>}
              <ul className="mt-6 space-y-2.5 text-sm">
                {[`${p.maxMembers ? `Up to ${p.maxMembers.toLocaleString('en-IN')}` : 'Unlimited'} members`, `${p.maxTrainers ? `Up to ${p.maxTrainers}` : 'Unlimited'} trainers`, `${p.maxBranches ? `${p.maxBranches} branch${p.maxBranches > 1 ? 'es' : ''}` : 'Unlimited branches'}`, 'Classes, bookings & QR attendance', 'Razorpay payments & GST invoices',
                  ...(p.features.includes('crm') ? ['CRM, leads & campaigns'] : []), ...(p.features.includes('ai') ? ['AI workout & nutrition drafts'] : []), ...(p.features.includes('equipment') ? ['Equipment & maintenance'] : []), ...(p.features.includes('priority-support') ? ['Priority support & API access'] : [])].map((f) => (
                  <li key={f} className="flex items-start gap-2"><Check className={cn('mt-0.5 h-4 w-4 shrink-0', popular ? 'text-ink' : 'text-lime')} />{f}</li>
                ))}
              </ul>
              <Link to="/register?type=owner" className="mt-8 block"><Button variant={popular ? 'primary' : 'lime'} className="w-full">Start free trial</Button></Link>
            </motion.div>
          </Reveal>
        );
      })}
    </div>
  );
}

function Pricing() {
  const plans = useApi('/public/plans');
  const [cycle, setCycle] = useState('MONTHLY');
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 md:px-6">
      <Reveal><SectionTitle center eyebrow="For gym owners" title="Plans that grow with your gym" subtitle="Start with a 14-day free trial. Switch plans or cancel any time." /></Reveal>
      <div className="mb-10 flex justify-center"><div className="glass inline-flex rounded-full p-1">{['MONTHLY', 'YEARLY'].map((c) => <button key={c} onClick={() => setCycle(c)} className={cn('rounded-full px-5 py-2 text-sm font-semibold transition', cycle === c ? 'bg-lime text-ink' : 'text-white/60')}>{c === 'MONTHLY' ? 'Monthly' : 'Yearly · 2 months free'}</button>)}</div></div>
      {plans.loading ? <div className="grid gap-6 md:grid-cols-3">{[0, 1, 2].map((i) => <DarkSkeleton key={i} className="h-96" />)}</div> : <PlansGrid plans={plans.data || []} cycle={cycle} />}
    </section>
  );
}

function Why() {
  return (
    <section className="relative overflow-hidden py-20">
      <div className="absolute inset-0 grid-bg opacity-50" />
      <div className="relative mx-auto max-w-7xl px-4 md:px-6">
        <Reveal><SectionTitle eyebrow="Why FITCORE" title="Everything your gym needs. Nothing it doesn't." /></Reveal>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {WHY.map(([Icon, t, d], i) => (
            <Reveal key={t} delay={i * 0.05}>
              <motion.div whileHover={{ y: -4 }} className="glass h-full rounded-3xl p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lime text-ink"><Icon className="h-5 w-5" /></span>
                <p className="mt-5 text-lg font-bold">{t}</p><p className="mt-1.5 text-sm text-white/60">{d}</p>
              </motion.div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Stories({ content }) {
  const testimonials = useApi('/public/testimonials');
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 md:px-6">
      <Reveal><SectionTitle eyebrow="Real results" title="Fitness success stories" /></Reveal>
      <div className="grid gap-6 md:grid-cols-3">
        {(content?.stories || []).map((s, i) => (
          <Reveal key={s.name} delay={i * 0.08}>
            <div className="group relative h-80 overflow-hidden rounded-3xl">
              <img src={s.image} alt={s.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
              <div className="absolute bottom-0 p-6"><p className="text-2xl font-extrabold text-lime">{s.result}</p><p className="mt-2 text-sm text-white/80">“{s.quote}”</p><p className="mt-3 text-xs font-semibold text-white/50">— {s.name}</p></div>
            </div>
          </Reveal>
        ))}
      </div>
      <div className="mt-16 grid gap-5 md:grid-cols-3">
        {(testimonials.data || []).slice(0, 6).map((t, i) => (
          <Reveal key={t.id} delay={(i % 3) * 0.06}>
            <div className="glass h-full rounded-3xl p-6">
              <Quote className="h-6 w-6 text-lime" />
              <p className="mt-3 text-white/80">{t.comment}</p>
              <div className="mt-5 flex items-center gap-3"><Avatar name={t.author.name} src={t.author.avatarUrl} size="sm" /><div><p className="text-sm font-semibold">{t.author.name}</p><p className="text-xs text-white/40">{t.gym.name}</p></div><span className="ml-auto"><Stars value={t.rating} /></span></div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Faq({ content }) {
  const [open, setOpen] = useState(0);
  return (
    <section className="mx-auto max-w-3xl px-4 py-20 md:px-6">
      <Reveal><SectionTitle center eyebrow="FAQ" title="Questions, answered" /></Reveal>
      <div className="space-y-3">
        {(content?.faqs || []).map((f, i) => (
          <div key={f.q} className="glass overflow-hidden rounded-2xl">
            <button onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold" aria-expanded={open === i}>{f.q}<ChevronDown className={cn('h-5 w-5 shrink-0 transition', open === i && 'rotate-180 text-lime')} /></button>
            <motion.div initial={false} animate={{ height: open === i ? 'auto' : 0 }} className="overflow-hidden"><p className="px-5 pb-5 text-sm text-white/60">{f.a}</p></motion.div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Newsletter() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/public/newsletter', { email }); toast.success('Subscribed!', 'Fitness tips and product news, twice a month.'); setEmail(''); } catch (err) { toast.error('Could not subscribe', errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 md:px-6">
      <Reveal>
        <div className="relative overflow-hidden rounded-[2rem] bg-lime p-8 text-ink md:p-14">
          <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/40 blur-3xl" />
          <div className="relative grid items-center gap-8 md:grid-cols-2">
            <div><h2 className="text-3xl font-extrabold md:text-4xl">Get stronger every week.</h2><p className="mt-2 text-ink/70">Training tips, nutrition guides and FITCORE updates. No spam.</p></div>
            <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" /><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="h-12 w-full rounded-xl bg-white pl-9 pr-3 text-sm outline-none ring-ink focus:ring-2" aria-label="Email" /></div>
              <Button size="lg" loading={busy}>Subscribe</Button>
            </form>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export default function Home() {
  const content = useApi('/public/content');
  return (
    <>
      <Hero />
      <Categories />
      <Featured />
      <Pricing />
      <Why />
      <Stories content={content.data} />
      <Faq content={content.data} />
      <Newsletter />
    </>
  );
}
