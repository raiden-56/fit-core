import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Building2, User, ShieldCheck, Dumbbell, Crown, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, errMsg } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { ROLE_HOME } from '../../lib/format';
import { Button, cn } from '../../components/ui';
import { STATIC_DEMO } from '../../lib/guest';
import { GuestPicker } from './Guest';
import Logo from '../../components/layout/Logo';

const password = z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number');

function Shell({ title, subtitle, children, side }) {
  return (
    <div className="grid min-h-screen bg-ink text-white lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block">
        <div className="absolute inset-0 animated-gradient" />
        <img src="https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1400&q=70" alt="" className="absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-luminosity" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link to="/"><Logo /></Link>
          {side || <div><p className="text-5xl font-extrabold leading-tight">Your fitness.<br /><span className="text-lime">Your platform.</span></p><p className="mt-4 max-w-md text-white/60">Members, trainers and gym owners – all in one place.</p></div>}
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-16">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <Link to="/" className="mb-10 inline-block lg:hidden"><Logo /></Link>
          <h1 className="text-3xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-2 text-white/60">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </motion.div>
      </div>
    </div>
  );
}

function DarkField({ label, error, children }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-white/50">{label}</span>{children}{error && <span className="mt-1 block text-xs text-rose-400">{error}</span>}</label>;
}

function PasswordInput({ reg, placeholder = '••••••••', autoComplete = 'current-password' }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input type={show ? 'text' : 'password'} {...reg} placeholder={placeholder} autoComplete={autoComplete} className="input-dark pr-11" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
    </div>
  );
}

const DEMOS = [
  ['Super Admin', 'superadmin@fitcore.app', Crown], ['Gym Owner', 'owner@ironpulse.in', Building2], ['Trainer', 'trainer@ironpulse.in', Dumbbell], ['Member', 'member@ironpulse.in', User],
];

export function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') })) });
  const onSubmit = async (v) => {
    try {
      const user = await login(v.email, v.password);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      navigate(location.state?.from && location.state.from.startsWith(`/${ROLE_HOME[user.role].split('/')[1]}`) ? location.state.from : ROLE_HOME[user.role], { replace: true });
    } catch (e) { toast.error('Sign in failed', errMsg(e)); }
  };
  const demo = (email) => { setValue('email', email); setValue('password', 'Demo@1234'); handleSubmit(onSubmit)(); };
  return (
    <Shell title="Welcome back" subtitle="Sign in to your FITCORE account.">
      {STATIC_DEMO && <p className="mb-6 rounded-2xl border border-lime/30 bg-lime/10 p-3 text-sm text-white/80">This is a static demo hosted on GitHub Pages – there is no server. Use a demo account below or explore as a guest.</p>}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <DarkField label="Email" error={errors.email?.message}><input {...register('email')} type="email" autoComplete="email" placeholder="you@example.com" className="input-dark" /></DarkField>
        <DarkField label="Password" error={errors.password?.message}><PasswordInput reg={register('password')} /></DarkField>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-sm text-white/60 hover:text-lime">Forgot password?</Link></div>
        <Button variant="lime" size="lg" className="w-full" loading={isSubmitting}>Sign in</Button>
      </form>
      <p className="mt-6 text-center text-sm text-white/60">New here? <Link to="/register" className="font-semibold text-lime">Create an account</Link></p>
      <div className="mt-10"><p className="mb-3 text-xs font-semibold uppercase tracking-wide text-white/50">Or explore as a guest – no account needed</p><GuestPicker compact /></div>
      <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-4">
        <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white/50"><KeyRound className="h-3.5 w-3.5" />Demo accounts · password Demo@1234</p>
        <div className="grid grid-cols-2 gap-2">{DEMOS.map(([label, email, Icon]) => <button key={email} type="button" onClick={() => demo(email)} className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-left text-sm transition hover:border-lime hover:text-lime"><Icon className="h-4 w-4" /><span><span className="block font-semibold">{label}</span><span className="block truncate text-[10px] text-white/40">{email}</span></span></button>)}</div>
      </div>
    </Shell>
  );
}

export function Register() {
  const { register: signUp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [type, setType] = useState(params.get('type') === 'owner' ? 'GYM_OWNER' : 'MEMBER');
  const gyms = useApi('/public/gyms', { pageSize: 50 });
  const schema = z.object({ name: z.string().min(2, 'Enter your full name'), email: z.string().email('Enter a valid email'), phone: z.string().regex(/^\d{10}$/, '10-digit mobile number').optional().or(z.literal('')), password, gymSlug: z.string().optional() })
    .refine((v) => type !== 'MEMBER' || v.gymSlug, { message: 'Choose your gym', path: ['gymSlug'] });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { gymSlug: params.get('gym') || '' } });
  const onSubmit = async (v) => {
    try {
      const user = await signUp({ ...v, phone: v.phone || undefined, accountType: type, gymSlug: type === 'MEMBER' ? v.gymSlug : undefined });
      toast.success('Account created 🎉', type === 'MEMBER' ? 'Pick a membership to get started.' : 'Next, set up your gym profile.');
      navigate(user.role === 'MEMBER' ? '/member/membership' : '/admin/onboarding', { replace: true });
    } catch (e) { toast.error('Could not create account', errMsg(e)); }
  };
  return (
    <Shell title="Create your account" subtitle="Join as a member or list your gym on FITCORE.">
      {STATIC_DEMO && <p className="mb-6 rounded-2xl border border-lime/30 bg-lime/10 p-3 text-sm text-white/80">Sign-up needs the FITCORE API, which this GitHub Pages demo doesn’t have. <Link to="/guest" className="font-semibold text-lime">Explore as a guest</Link> instead.</p>}
      <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl bg-white/5 p-1.5">
        {[['MEMBER', 'I want to train', User], ['GYM_OWNER', 'I own a gym', Building2]].map(([v, l, I]) => <button key={v} type="button" onClick={() => setType(v)} className={cn('flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition', type === v ? 'bg-lime text-ink' : 'text-white/60')}><I className="h-4 w-4" />{l}</button>)}
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <DarkField label="Full name" error={errors.name?.message}><input {...register('name')} autoComplete="name" className="input-dark" placeholder="Priya Sharma" /></DarkField>
        <div className="grid gap-4 sm:grid-cols-2">
          <DarkField label="Email" error={errors.email?.message}><input {...register('email')} type="email" autoComplete="email" className="input-dark" placeholder="you@example.com" /></DarkField>
          <DarkField label="Mobile (optional)" error={errors.phone?.message}><input {...register('phone')} inputMode="numeric" autoComplete="tel" className="input-dark" placeholder="9876543210" /></DarkField>
        </div>
        {type === 'MEMBER' && (
          <DarkField label="Your gym" error={errors.gymSlug?.message}>
            <select {...register('gymSlug')} className="input-dark"><option value="" className="text-ink">Select a gym</option>{gyms.data?.items.map((g) => <option key={g.slug} value={g.slug} className="text-ink">{g.name} – {g.city}</option>)}</select>
          </DarkField>
        )}
        <DarkField label="Password" error={errors.password?.message}><PasswordInput reg={register('password')} autoComplete="new-password" placeholder="8+ characters with a number" /></DarkField>
        <Button variant="lime" size="lg" className="w-full" loading={isSubmitting}>{type === 'MEMBER' ? 'Join gym' : 'Create owner account'}</Button>
        <p className="flex items-start gap-2 text-xs text-white/40"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />By continuing you agree to the FITCORE terms and privacy policy.</p>
      </form>
      <p className="mt-6 text-center text-sm text-white/60">Already have an account? <Link to="/login" className="font-semibold text-lime">Sign in</Link></p>
    </Shell>
  );
}

export function ForgotPassword() {
  const toast = useToast();
  const [sent, setSent] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid email') })) });
  const onSubmit = async (v) => {
    try { const r = await api.post('/auth/forgot-password', v); setSent(r.data); } catch (e) { toast.error('Could not send reset link', errMsg(e)); }
  };
  return (
    <Shell title="Reset your password" subtitle="We'll email you a secure link to set a new password.">
      {sent ? (
        <div className="space-y-4 rounded-2xl border border-lime/30 bg-lime/10 p-5 text-sm">
          <p>{sent.message}</p>
          {sent.devResetUrl && <p className="text-white/60">Development mode (no email server configured): <Link className="font-semibold text-lime underline" to={sent.devResetUrl.replace(/^https?:\/\/[^/]+/, '')}>open reset link</Link></p>}
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DarkField label="Email" error={errors.email?.message}><input {...register('email')} type="email" className="input-dark" placeholder="you@example.com" /></DarkField>
          <Button variant="lime" size="lg" className="w-full" loading={isSubmitting}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-white/60"><Link to="/login" className="font-semibold text-lime">Back to sign in</Link></p>
    </Shell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const toast = useToast();
  const navigate = useNavigate();
  const welcome = params.get('welcome');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })) });
  const onSubmit = async (v) => {
    try { await api.post('/auth/reset-password', { token: params.get('token'), password: v.password }); toast.success('Password updated', 'You can sign in now.'); navigate('/login'); } catch (e) { toast.error('Reset failed', errMsg(e)); }
  };
  return (
    <Shell title={welcome ? 'Set up your account' : 'Choose a new password'} subtitle={welcome ? 'Your gym created a FITCORE account for you. Choose a password to get started.' : undefined}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <DarkField label="New password" error={errors.password?.message}><PasswordInput reg={register('password')} autoComplete="new-password" /></DarkField>
        <DarkField label="Confirm password" error={errors.confirm?.message}><PasswordInput reg={register('confirm')} autoComplete="new-password" /></DarkField>
        <Button variant="lime" size="lg" className="w-full" loading={isSubmitting}>Save password</Button>
      </form>
    </Shell>
  );
}

export function AcceptInvite() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const { acceptInvite } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.get(`/auth/invite/${token}`).then((r) => setInvite(r.data)).catch((e) => setError(errMsg(e))); }, [token]);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ name: z.string().min(2), phone: z.string().optional(), password })) , values: invite ? { name: invite.name, phone: '', password: '' } : undefined });
  const onSubmit = async (v) => {
    try { await acceptInvite({ token, ...v }); toast.success('Welcome aboard!', 'Complete your profile – your gym admin will approve you shortly.'); navigate('/trainer/profile', { replace: true }); } catch (e) { toast.error('Could not accept invite', errMsg(e)); }
  };
  return (
    <Shell title={invite ? `Join ${invite.gym.name}` : 'Trainer invitation'} subtitle={invite ? `You've been invited to coach on FITCORE as ${invite.email}.` : undefined}>
      {error ? <p className="rounded-2xl bg-rose-500/10 p-4 text-sm text-rose-300">{error}</p> : !invite ? <p className="text-white/50">Checking invitation…</p> : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <DarkField label="Full name" error={errors.name?.message}><input {...register('name')} className="input-dark" /></DarkField>
          <DarkField label="Mobile"><input {...register('phone')} className="input-dark" /></DarkField>
          <DarkField label="Create password" error={errors.password?.message}><PasswordInput reg={register('password')} autoComplete="new-password" /></DarkField>
          <Button variant="lime" size="lg" className="w-full" loading={isSubmitting}>Accept & continue</Button>
        </form>
      )}
    </Shell>
  );
}
