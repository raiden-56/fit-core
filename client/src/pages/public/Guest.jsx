import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Crown, Building2, Dumbbell, User, ArrowRight, Eye, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { STATIC_DEMO } from '../../lib/guest';
import { ROLE_HOME } from '../../lib/format';
import { cn } from '../../components/ui';

export const GUEST_OPTIONS = [
  { role: 'MEMBER', label: 'Member', who: 'Priya · IronPulse Fitness', icon: User, points: ['Today’s workout & streaks', 'Book classes & trainers', 'Nutrition, progress & QR check-in'] },
  { role: 'TRAINER', label: 'Trainer', who: 'Arjun · Strength coach', icon: Dumbbell, points: ['Class rosters & schedule', 'Workout builder & AI drafts', 'Client progress & earnings'] },
  { role: 'GYM_ADMIN', label: 'Gym Owner', who: 'Rahul · IronPulse Fitness', icon: Building2, points: ['Revenue & attendance dashboard', 'Members, trainers & CRM', 'Payments, reports & billing'] },
  { role: 'SUPER_ADMIN', label: 'Super Admin', who: 'Aisha · FITCORE HQ', icon: Crown, points: ['Platform MRR & analytics', 'Approve & manage gyms', 'Plans, settings & audit logs'] },
];

/** Role picker used on /guest and on the login page. */
export function GuestPicker({ compact }) {
  const { enterGuest } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);
  const go = async (role) => {
    setBusy(role);
    try { const u = await enterGuest(role); navigate(ROLE_HOME[u.role], { replace: true }); } catch (e) { toast.error('Could not start guest mode', e.message); } finally { setBusy(null); }
  };
  return (
    <div className={cn('grid gap-3', compact ? 'grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4')}>
      {GUEST_OPTIONS.map(({ role, label, who, icon: Icon, points }, i) => (
        <motion.button key={role} type="button" onClick={() => go(role)} disabled={Boolean(busy)}
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ y: -4 }}
          className={cn('group flex flex-col rounded-3xl border border-white/10 bg-white/5 text-left transition hover:border-lime', compact ? 'p-3' : 'p-6')}>
          <span className={cn('flex items-center justify-center rounded-2xl bg-lime text-ink', compact ? 'h-9 w-9' : 'h-12 w-12')}>{busy === role ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5" />}</span>
          <span className={cn('font-bold', compact ? 'mt-2 text-sm' : 'mt-5 text-xl')}>{label}</span>
          <span className="text-xs text-white/50">{who}</span>
          {!compact && <ul className="mt-4 flex-1 space-y-1.5 text-sm text-white/70">{points.map((p) => <li key={p}>• {p}</li>)}</ul>}
          {!compact && <span className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-lime">Explore as {label} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>}
        </motion.button>
      ))}
    </div>
  );
}

export function Guest() {
  return (
    <section className="relative min-h-screen overflow-hidden px-4 pb-24 pt-32 md:px-6">
      <div className="absolute inset-0 animated-gradient" />
      <div className="absolute inset-0 grid-bg [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div className="relative mx-auto max-w-6xl">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-lime/30 bg-lime/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-lime"><Eye className="h-3.5 w-3.5" />Guest mode</p>
        <h1 className="max-w-3xl text-4xl font-extrabold leading-tight md:text-6xl">Explore FITCORE without an account.</h1>
        <p className="mt-4 max-w-2xl text-lg text-white/60">Pick a role and walk through the real dashboards with demo data from three gyms. Guest mode is read-only – nothing you click changes any data.</p>
        <div className="mt-10"><GuestPicker /></div>
        <p className="mt-8 text-sm text-white/40">{STATIC_DEMO ? 'This copy runs entirely in your browser (GitHub Pages) – there is no server behind it.' : <>Have an account? <Link to="/login" className="font-semibold text-lime">Sign in</Link> to make real changes.</>}</p>
      </div>
    </section>
  );
}
