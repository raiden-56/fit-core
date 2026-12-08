import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X, Camera as Instagram, AtSign as Twitter, Briefcase as Linkedin, PlayCircle as Youtube } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../lib/format';
import { Button, cn } from '../ui';
import Logo from './Logo';
import ErrorBoundary from './ErrorBoundary';

const LINKS = [['/gyms', 'Gyms'], ['/trainers', 'Trainers'], ['/classes', 'Classes'], ['/pricing', 'Pricing'], ['/about', 'About'], ['/contact', 'Contact']];

export default function PublicLayout() {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { const h = () => setScrolled(window.scrollY > 10); h(); window.addEventListener('scroll', h, { passive: true }); return () => window.removeEventListener('scroll', h); }, []);
  useEffect(() => { setOpen(false); window.scrollTo({ top: 0 }); }, [pathname]);

  return (
    <div className="min-h-screen bg-ink text-white">
      <header className={cn('fixed inset-x-0 top-0 z-50 transition-all', scrolled ? 'border-b border-white/5 bg-ink/80 backdrop-blur-xl' : 'bg-transparent')}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 md:h-20 md:px-6">
          <Link to="/" aria-label="FITCORE home"><Logo /></Link>
          <nav className="hidden flex-1 items-center justify-center gap-1 lg:flex" aria-label="Primary">
            {LINKS.map(([to, l]) => (
              <NavLink key={to} to={to} className={({ isActive }) => cn('relative rounded-full px-4 py-2 text-sm font-medium transition', isActive ? 'text-lime' : 'text-white/70 hover:text-white')}>
                {({ isActive }) => (<>{isActive && <motion.span layoutId="pub-nav" className="absolute inset-0 rounded-full bg-white/5" />}<span className="relative">{l}</span></>)}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-2 lg:flex">
            {user ? <Link to={ROLE_HOME[user.role]}><Button variant="lime">Open dashboard</Button></Link> : (<><Link to="/login"><Button variant="ghost" className="!text-white/80 hover:!bg-white/5 hover:!text-white">Log in</Button></Link><Link to="/guest"><Button variant="outline-dark">Try as guest</Button></Link><Link to="/register"><Button variant="lime">Get started</Button></Link></>)}
          </div>
          <button className="ml-auto rounded-xl p-2 text-white lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
        </div>
        <AnimatePresence>
          {open && (
            <motion.nav initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-white/5 bg-ink lg:hidden">
              <div className="space-y-1 px-4 py-4">
                {LINKS.map(([to, l]) => <NavLink key={to} to={to} className="block rounded-xl px-3 py-2.5 text-white/80 hover:bg-white/5">{l}</NavLink>)}
                <div className="flex gap-2 pt-3">{user ? <Link to={ROLE_HOME[user.role]} className="flex-1"><Button variant="lime" className="w-full">Dashboard</Button></Link> : <><Link to="/login" className="flex-1"><Button variant="outline-dark" className="w-full">Log in</Button></Link><Link to="/guest" className="flex-1"><Button variant="lime" className="w-full">Try as guest</Button></Link></>}</div>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
      <ErrorBoundary key={pathname}>
        <motion.main key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
          <Outlet />
        </motion.main>
      </ErrorBoundary>
      <Footer />
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/5 bg-[#0b111c]">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-5 md:px-6">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-4 max-w-sm text-sm text-white/50">The operating system for modern gyms – memberships, coaching, classes, nutrition and payments in one premium platform. Made in India 🇮🇳</p>
          <div className="mt-5 flex gap-2">{[Instagram, Twitter, Linkedin, Youtube].map((I, i) => <span key={i} className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-white/60 transition hover:border-lime hover:text-lime"><I className="h-4 w-4" /></span>)}</div>
        </div>
        {[['Platform', [['/gyms', 'Explore gyms'], ['/trainers', 'Find trainers'], ['/classes', 'Fitness classes'], ['/pricing', 'Pricing']]], ['Company', [['/about', 'About us'], ['/contact', 'Contact'], ['/register', 'List your gym']]], ['Account', [['/login', 'Log in'], ['/register', 'Sign up'], ['/forgot-password', 'Reset password']]]].map(([h, ls]) => (
          <div key={h}><p className="text-sm font-bold">{h}</p><ul className="mt-4 space-y-2.5">{ls.map(([to, l]) => <li key={to + l}><Link to={to} className="text-sm text-white/50 hover:text-lime">{l}</Link></li>)}</ul></div>
        ))}
      </div>
      <div className="border-t border-white/5 py-6 text-center text-xs text-white/40">© {new Date().getFullYear()} FITCORE. All rights reserved. · Payments secured by Razorpay</div>
    </footer>
  );
}
