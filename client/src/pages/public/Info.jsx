import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Target, Users, Zap, HeartHandshake, Mail, Phone, MapPin, Check, X } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { Button, AnimatedNumber, cn } from '../../components/ui';
import { PageHero, Reveal, SectionTitle, DarkSkeleton } from './parts';
import { PlansGrid } from './Home';

export function About() {
  const stats = useApi('/public/stats');
  return (
    <>
      <PageHero eyebrow="About FITCORE" title="We build the software gyms deserve." subtitle="FITCORE started with a simple frustration: great coaches drowning in spreadsheets, WhatsApp groups and cash registers. We built one platform so they can focus on training people." />
      <section className="mx-auto max-w-7xl px-4 pb-20 md:px-6">
        <div className="grid gap-5 md:grid-cols-4">
          {[['Partner gyms', stats.data?.gyms], ['Trainers', stats.data?.trainers], ['Members', stats.data?.members], ['Weekly classes', stats.data?.classes]].map(([l, v]) => (
            <Reveal key={l}><div className="glass rounded-3xl p-6"><p className="text-4xl font-extrabold text-lime">{v != null ? <AnimatedNumber value={v} /> : '—'}</p><p className="text-sm text-white/50">{l}</p></div></Reveal>
          ))}
        </div>
        <div className="mt-20 grid gap-6 md:grid-cols-2">
          {[[Target, 'Our mission', 'Make world-class gym operations accessible to every independent gym and studio in India – not just the big chains.'], [Users, 'Built for three audiences', 'Owners run the business, trainers coach, and members train – each with a purpose-built experience.'], [Zap, 'Fast & mobile', 'Designed for the front desk, the gym floor and the phone in your pocket.'], [HeartHandshake, 'Trust first', 'Isolated tenant data, secure payments and AI that always keeps a human coach in the loop.']].map(([I, t, d], i) => (
            <Reveal key={t} delay={i * 0.05}><div className="glass h-full rounded-3xl p-8"><I className="h-8 w-8 text-lime" /><p className="mt-5 text-2xl font-bold">{t}</p><p className="mt-2 text-white/60">{d}</p></div></Reveal>
          ))}
        </div>
      </section>
    </>
  );
}

const COMPARE = [
  ['Members', '150', '1,000', 'Unlimited'], ['Trainers', '5', '25', 'Unlimited'], ['Branches', '1', '3', 'Unlimited'],
  ['Classes, bookings & waitlists', true, true, true], ['QR attendance & gamification', true, true, true], ['Razorpay payments & GST invoices', true, true, true], ['Reports & Excel/PDF export', true, true, true],
  ['CRM, leads & campaigns', false, true, true], ['AI workout & nutrition drafts', false, true, true], ['Equipment & maintenance', false, true, true], ['Priority support & API', false, false, true],
];

export function Pricing() {
  const plans = useApi('/public/plans');
  const [cycle, setCycle] = useState('MONTHLY');
  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple pricing for every gym" subtitle="Members never pay FITCORE – gyms subscribe, members pay their gym directly. 14-day free trial on every plan.">
        <div className="mt-8 inline-flex rounded-full p-1 glass">{['MONTHLY', 'YEARLY'].map((c) => <button key={c} onClick={() => setCycle(c)} className={cn('rounded-full px-5 py-2 text-sm font-semibold', cycle === c ? 'bg-lime text-ink' : 'text-white/60')}>{c === 'MONTHLY' ? 'Monthly' : 'Yearly · save ~17%'}</button>)}</div>
      </PageHero>
      <section className="mx-auto max-w-7xl px-4 pb-16 md:px-6">{plans.loading ? <div className="grid gap-6 md:grid-cols-3">{[0, 1, 2].map((i) => <DarkSkeleton key={i} className="h-96" />)}</div> : <PlansGrid plans={plans.data || []} cycle={cycle} />}</section>
      <section className="mx-auto max-w-5xl px-4 pb-24 md:px-6">
        <Reveal><SectionTitle center title="Compare plans" /></Reveal>
        <div className="glass overflow-x-auto rounded-3xl">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="border-b border-white/10 text-left"><th className="p-4">Feature</th>{['Basic', 'Professional', 'Enterprise'].map((p) => <th key={p} className="p-4 text-center">{p}</th>)}</tr></thead>
            <tbody>{COMPARE.map(([f, ...v]) => <tr key={f} className="border-b border-white/5"><td className="p-4 text-white/70">{f}</td>{v.map((x, i) => <td key={i} className="p-4 text-center">{x === true ? <Check className="mx-auto h-4 w-4 text-lime" /> : x === false ? <X className="mx-auto h-4 w-4 text-white/20" /> : x}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}

const contactSchema = z.object({ name: z.string().min(2, 'Enter your name'), email: z.string().email('Enter a valid email'), subject: z.string().optional(), message: z.string().min(10, 'Tell us a little more (10+ characters)') });

export function Contact() {
  const toast = useToast();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(contactSchema) });
  const onSubmit = async (v) => {
    try { await api.post('/public/contact', v); toast.success('Message sent', "We'll get back to you within one business day."); reset(); } catch (e) { toast.error('Could not send', errMsg(e)); }
  };
  return (
    <>
      <PageHero eyebrow="Contact" title="Let's talk." subtitle="Questions about plans, migrating your gym, or partnerships? We usually reply within a few hours." />
      <section className="mx-auto grid max-w-7xl gap-8 px-4 pb-24 md:px-6 lg:grid-cols-3">
        <div className="space-y-4">
          {[[Mail, 'Email', 'hello@fitcore.app'], [Phone, 'Phone', '+91 80 4000 1234'], [MapPin, 'Office', 'HSR Layout, Bengaluru 560102']].map(([I, l, v]) => <div key={l} className="glass flex items-center gap-4 rounded-3xl p-5"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lime text-ink"><I className="h-5 w-5" /></span><div><p className="text-xs text-white/50">{l}</p><p className="font-semibold">{v}</p></div></div>)}
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="glass space-y-4 rounded-3xl p-6 lg:col-span-2" noValidate>
          <div className="grid gap-4 md:grid-cols-2">
            <div><input {...register('name')} placeholder="Your name" className="input-dark" aria-label="Name" />{errors.name && <p className="mt-1 text-xs text-rose-400">{errors.name.message}</p>}</div>
            <div><input {...register('email')} placeholder="Email" className="input-dark" aria-label="Email" />{errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>}</div>
          </div>
          <input {...register('subject')} placeholder="Subject" className="input-dark" aria-label="Subject" />
          <div><textarea {...register('message')} rows={6} placeholder="How can we help?" className="input-dark" aria-label="Message" />{errors.message && <p className="mt-1 text-xs text-rose-400">{errors.message.message}</p>}</div>
          <Button variant="lime" size="lg" loading={isSubmitting}>Send message</Button>
        </form>
      </section>
    </>
  );
}

export function NotFound() {
  return (
    <section className="flex min-h-[80vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-8xl font-extrabold text-lime">404</p>
      <h1 className="mt-4 text-3xl font-bold">This page skipped leg day.</h1>
      <p className="mt-2 text-white/60">The page you're looking for doesn't exist.</p>
      <Link to="/" className="mt-8"><Button variant="lime" size="lg">Back to home</Button></Link>
    </section>
  );
}
