import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Star, Clock, Users, Award, ArrowUpRight } from 'lucide-react';
import { SmartImage, Avatar, cn } from '../../components/ui';
import { inr, fmtDay, fmtTime, titleCase } from '../../lib/format';

export function Reveal({ children, delay = 0, className }) {
  return <motion.div className={className} initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}>{children}</motion.div>;
}

export function SectionTitle({ eyebrow, title, subtitle, center, action }) {
  return (
    <div className={cn('mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between', center && 'items-center text-center md:flex-col md:items-center')}>
      <div className={cn(center && 'mx-auto max-w-2xl')}>
        {eyebrow && <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-lime/30 bg-lime/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-lime">{eyebrow}</p>}
        <h2 className="text-3xl font-extrabold md:text-5xl">{title}</h2>
        {subtitle && <p className="mt-3 text-white/60 md:text-lg">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHero({ eyebrow, title, subtitle, children }) {
  return (
    <section className="relative overflow-hidden pb-12 pt-32 md:pt-40">
      <div className="absolute inset-0 animated-gradient" />
      <div className="absolute inset-0 grid-bg [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div className="relative mx-auto max-w-7xl px-4 md:px-6">
        <Reveal>
          {eyebrow && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-lime">{eyebrow}</p>}
          <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.05] md:text-6xl">{title}</h1>
          {subtitle && <p className="mt-4 max-w-2xl text-lg text-white/60">{subtitle}</p>}
        </Reveal>
        {children}
      </div>
    </section>
  );
}

export function GymCard({ gym }) {
  const from = gym.membershipPlans?.[0]?.price;
  return (
    <motion.div whileHover={{ y: -6 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }}>
      <Link to={`/gyms/${gym.slug}`} className="group block overflow-hidden rounded-3xl border border-white/10 bg-charcoal/60 transition hover:border-lime/40">
        <div className="relative h-48 overflow-hidden">
          <SmartImage src={gym.coverUrl} alt={gym.name} className="h-full w-full transition duration-700 group-hover:scale-110" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-ink/80 px-2.5 py-1 text-xs font-bold text-white backdrop-blur"><Star className="h-3 w-3 fill-lime text-lime" />{gym.rating?.toFixed(1) || 'New'}</span>
          <div className="absolute bottom-3 left-4 right-4"><p className="text-xl font-extrabold">{gym.name}</p><p className="flex items-center gap-1 text-xs text-white/70"><MapPin className="h-3 w-3" />{[gym.address, gym.city].filter(Boolean).join(', ')}</p></div>
        </div>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-1.5">{(gym.categories || []).slice(0, 3).map((c) => <span key={c} className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-white/70">{c}</span>)}</div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-white/50">{gym._count?.trainers ?? 0} trainers · {gym._count?.classes ?? 0} classes</span>
            {from != null && <span className="font-semibold text-lime">from {inr(from)}</span>}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

export function TrainerCard({ t, to }) {
  return (
    <motion.div whileHover={{ y: -6 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }}>
      <Link to={to || `/trainers/${t.id}`} className="group block overflow-hidden rounded-3xl border border-white/10 bg-charcoal/60 p-5 transition hover:border-lime/40">
        <div className="flex items-center gap-4">
          <div className="relative"><Avatar name={t.user.name} src={t.user.avatarUrl} size="lg" className="!ring-lime/40" /><span className="absolute -bottom-1 -right-1 rounded-full bg-lime px-1.5 text-[10px] font-bold text-ink">{t.rating?.toFixed(1)}</span></div>
          <div className="min-w-0"><p className="truncate text-lg font-bold">{t.user.name}</p><p className="truncate text-sm text-white/60">{t.headline}</p><p className="text-xs text-white/40">{t.gym?.name}{t.gym?.city ? ` · ${t.gym.city}` : ''}</p></div>
          <ArrowUpRight className="ml-auto h-5 w-5 shrink-0 text-white/30 transition group-hover:text-lime" />
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">{t.specializations.slice(0, 4).map((s) => <span key={s.name} className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/70">{s.name}</span>)}</div>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/5 pt-4 text-center text-xs">
          <div><p className="text-base font-bold text-white">{t.experienceYears}y</p><p className="text-white/40">Experience</p></div>
          <div><p className="text-base font-bold text-white">{t.reviewCount}</p><p className="text-white/40">Reviews</p></div>
          <div><p className="text-base font-bold text-lime">{inr(t.sessionFee)}</p><p className="text-white/40">/ session</p></div>
        </div>
      </Link>
    </motion.div>
  );
}

export function ClassCard({ s, action }) {
  const c = s.class;
  return (
    <motion.div whileHover={{ y: -4 }} className="group overflow-hidden rounded-3xl border border-white/10 bg-charcoal/60">
      <div className="relative h-36 overflow-hidden">
        <SmartImage src={c.coverUrl} alt={c.name} className="h-full w-full transition duration-700 group-hover:scale-110" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink to-transparent" />
        <span className="absolute left-3 top-3 rounded-full bg-lime px-2.5 py-1 text-[11px] font-bold text-ink">{c.category}</span>
        <span className="absolute right-3 top-3 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">{titleCase(c.difficulty)}</span>
      </div>
      <div className="space-y-2 p-4">
        <p className="text-lg font-bold">{c.name}</p>
        <p className="flex items-center gap-1.5 text-sm text-white/60"><Clock className="h-3.5 w-3.5" />{fmtDay(s.startsAt)} · {fmtTime(s.startsAt)} · {c.durationMin} min</p>
        <p className="flex items-center gap-1.5 text-sm text-white/60"><Award className="h-3.5 w-3.5" />{c.trainer?.user?.name}{s.gym ? ` · ${s.gym.name}` : ''}</p>
        <div className="flex items-center justify-between pt-1 text-sm">
          <span className="flex items-center gap-1.5 text-white/60"><Users className="h-3.5 w-3.5" />{Math.max(s.capacity - s.bookedCount, 0)} seats left</span>
          <span className="font-semibold text-lime">{c.fee ? inr(c.fee) : 'Included'}</span>
        </div>
        {action}
      </div>
    </motion.div>
  );
}

export function DarkSkeleton({ className }) {
  return <div className={cn('animate-pulse rounded-3xl bg-white/5', className)} />;
}
