import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { MapPin, Phone, Mail, Clock, Star, Search, Check, Globe, Camera as Instagram, Award, Languages, Users, CalendarDays, Dumbbell, ArrowLeft } from 'lucide-react';
import { useApi, useDebounce } from '../../hooks/useApi';
import { inr, fmtDay, fmtTime, DAYS, isoDate, titleCase } from '../../lib/format';
import { Avatar, Button, Stars, SmartImage, cn } from '../../components/ui';
import { PageHero, Reveal, GymCard, TrainerCard, ClassCard, DarkSkeleton } from './parts';

const darkSelect = 'input-dark appearance-none';

function DarkEmpty({ title, body }) {
  return <div className="rounded-3xl border border-dashed border-white/10 p-12 text-center"><p className="text-lg font-bold">{title}</p><p className="mt-1 text-sm text-white/50">{body}</p></div>;
}

function Pager({ data, page, setPage }) {
  if (!data || data.pages <= 1) return null;
  return (
    <div className="mt-10 flex items-center justify-center gap-2">
      <Button variant="outline-dark" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <span className="text-sm text-white/50">Page {page} of {data.pages}</span>
      <Button variant="outline-dark" size="sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button>
    </div>
  );
}

export function Gyms() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, loading } = useApi('/public/gyms', { q: dq || undefined, city: city || undefined, category: category || undefined, page });
  return (
    <>
      <PageHero eyebrow="Explore gyms" title="Find a gym that fits your goals" subtitle="Browse verified FITCORE partner gyms, compare facilities and plans, then join in minutes.">
        <div className="glass mt-8 grid gap-2 rounded-2xl p-2 md:grid-cols-[1fr_200px_220px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by name or area" className="input-dark pl-9" aria-label="Search gyms" /></div>
          <select value={city} onChange={(e) => { setCity(e.target.value); setPage(1); }} className={darkSelect} aria-label="City"><option value="" className="text-ink">All cities</option>{data?.cities?.map((c) => <option key={c} className="text-ink">{c}</option>)}</select>
          <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className={darkSelect} aria-label="Category"><option value="" className="text-ink">All categories</option>{['Strength Training', 'HIIT', 'Yoga', 'Zumba', 'Pilates', 'Boxing', 'Weight Loss', 'Functional Training', 'CrossFit'].map((c) => <option key={c} className="text-ink">{c}</option>)}</select>
        </div>
      </PageHero>
      <section className="mx-auto max-w-7xl px-4 pb-24 md:px-6">
        {loading ? <div className="grid gap-6 md:grid-cols-3">{[0, 1, 2].map((i) => <DarkSkeleton key={i} className="h-72" />)}</div>
          : data?.items.length ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{data.items.map((g) => <Reveal key={g.id}><GymCard gym={g} /></Reveal>)}</div>
            : <DarkEmpty title="No gyms match your search" body="Try another city or clear the filters." />}
        <Pager data={data} page={page} setPage={setPage} />
      </section>
    </>
  );
}

export function GymDetail() {
  const { slug } = useParams();
  const { data: g, loading, error } = useApi(`/public/gyms/${slug}`);
  if (loading) return <div className="mx-auto max-w-7xl px-4 pt-32"><DarkSkeleton className="h-96" /></div>;
  if (error) return <div className="mx-auto max-w-7xl px-4 pb-24 pt-32"><DarkEmpty title="Gym not found" body={error.message} /></div>;
  return (
    <>
      <section className="relative h-[60vh] min-h-[420px] overflow-hidden">
        <SmartImage src={g.coverUrl} alt={g.name} className="h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/20" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 pb-10 md:px-6">
          <Link to="/gyms" className="mb-4 inline-flex items-center gap-1 text-sm text-white/60 hover:text-lime"><ArrowLeft className="h-4 w-4" />All gyms</Link>
          <p className="text-sm font-semibold uppercase tracking-widest text-lime">{g.tagline}</p>
          <h1 className="mt-2 text-4xl font-extrabold md:text-6xl">{g.name}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-white/70">
            <span className="flex items-center gap-1"><Star className="h-4 w-4 fill-lime text-lime" />{g.rating?.toFixed(1)} ({g.reviewCount} reviews)</span>
            <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{[g.address, g.city].filter(Boolean).join(', ')}</span>
            <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{g.openingTime} – {g.closingTime}</span>
          </div>
          <div className="mt-6 flex flex-wrap gap-3"><Link to={`/register?gym=${g.slug}`}><Button variant="lime" size="lg">Join {g.name}</Button></Link>{g.phone && <a href={`tel:${g.phone}`}><Button variant="outline-dark" size="lg" icon={Phone}>Call</Button></a>}</div>
        </div>
      </section>
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:px-6 lg:grid-cols-3">
        <div className="space-y-12 lg:col-span-2">
          <Reveal><h2 className="text-2xl font-bold">About</h2><p className="mt-3 leading-relaxed text-white/70">{g.description}</p>
            <div className="mt-5 flex flex-wrap gap-2">{g.facilities.map((f) => <span key={f} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-sm text-white/80"><Check className="h-3.5 w-3.5 text-lime" />{f}</span>)}</div></Reveal>
          {g.photos?.length > 0 && <Reveal><h2 className="mb-4 text-2xl font-bold">Gallery</h2><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{g.photos.map((p, i) => <SmartImage key={i} src={p} alt={`${g.name} photo ${i + 1}`} className="aspect-square w-full rounded-2xl" />)}</div></Reveal>}
          <Reveal><h2 className="mb-4 text-2xl font-bold">Membership plans</h2>
            <div className="grid gap-4 md:grid-cols-2">{g.membershipPlans.map((p) => (
              <div key={p.id} className={cn('rounded-3xl border p-5', p.isPopular ? 'border-lime bg-lime/10' : 'border-white/10 bg-charcoal/60')}>
                <div className="flex items-start justify-between"><div><p className="font-bold">{p.name}</p><p className="text-xs text-white/50">{p.description}</p></div>{p.isPopular && <span className="rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold text-ink">Popular</span>}</div>
                <p className="mt-4 text-3xl font-extrabold">{p.price ? inr(p.price) : 'Free'}</p>
                <ul className="mt-3 space-y-1 text-sm text-white/70">{p.features.map((f) => <li key={f} className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-lime" />{f}</li>)}</ul>
              </div>
            ))}</div></Reveal>
          <Reveal><h2 className="mb-4 text-2xl font-bold">Trainers</h2><div className="grid gap-4 md:grid-cols-2">{g.trainers.map((t) => <TrainerCard key={t.id} t={{ ...t, gym: { name: g.name } }} />)}</div></Reveal>
          <Reveal><h2 className="mb-4 text-2xl font-bold">Upcoming classes</h2>{g.upcoming.length ? <div className="grid gap-4 md:grid-cols-2">{g.upcoming.slice(0, 6).map((s) => <ClassCard key={s.id} s={s} />)}</div> : <DarkEmpty title="No classes this week" body="Check back soon." />}</Reveal>
          {g.reviews.length > 0 && <Reveal><h2 className="mb-4 text-2xl font-bold">Member reviews</h2><div className="space-y-3">{g.reviews.map((r) => <div key={r.id} className="glass rounded-2xl p-4"><div className="flex items-center gap-3"><Avatar name={r.author.name} size="sm" /><p className="font-semibold">{r.author.name}</p><span className="ml-auto"><Stars value={r.rating} /></span></div><p className="mt-2 text-sm text-white/70">{r.comment}</p></div>)}</div></Reveal>}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="glass rounded-3xl p-5">
            <p className="font-bold">Contact & location</p>
            <ul className="mt-4 space-y-3 text-sm text-white/70">
              <li className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-lime" />{[g.address, g.city, g.state, g.pincode].filter(Boolean).join(', ')}</li>
              {g.phone && <li className="flex gap-2"><Phone className="h-4 w-4 text-lime" />{g.phone}</li>}
              {g.email && <li className="flex gap-2"><Mail className="h-4 w-4 text-lime" />{g.email}</li>}
              {g.socialLinks?.instagram && <li className="flex gap-2"><Instagram className="h-4 w-4 text-lime" /><a className="hover:text-lime" href={g.socialLinks.instagram} target="_blank" rel="noreferrer">Instagram</a></li>}
              {g.socialLinks?.website && <li className="flex gap-2"><Globe className="h-4 w-4 text-lime" /><a className="hover:text-lime" href={g.socialLinks.website} target="_blank" rel="noreferrer">Website</a></li>}
            </ul>
            {g.latitude && <iframe title="Map" className="mt-4 h-52 w-full rounded-2xl border-0 grayscale invert-[0.9]" loading="lazy" src={`https://maps.google.com/maps?q=${g.latitude},${g.longitude}&z=15&output=embed`} />}
          </div>
          {g.branches.length > 1 && <div className="glass rounded-3xl p-5"><p className="font-bold">Branches</p><ul className="mt-3 space-y-2 text-sm text-white/70">{g.branches.map((b) => <li key={b.id}><span className="font-semibold text-white">{b.name}</span><br />{b.address}</li>)}</ul></div>}
        </aside>
      </div>
    </>
  );
}

export function Trainers() {
  const [params] = useSearchParams();
  const [f, setF] = useState({ q: params.get('q') || '', category: params.get('category') || '', minExp: '', maxPrice: '', minRating: '', day: '', sort: 'rating' });
  const [page, setPage] = useState(1);
  const dq = useDebounce(f.q);
  const specs = useApi('/public/specializations');
  const clean = Object.fromEntries(Object.entries({ ...f, q: dq, page }).filter(([, v]) => v !== '' && v != null));
  const { data, loading } = useApi('/public/trainers', clean);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  return (
    <>
      <PageHero eyebrow="Explore trainers" title="Coaches who get results" subtitle="Filter by speciality, experience, price, rating and availability." >
        <div className="glass mt-8 grid gap-2 rounded-2xl p-2 sm:grid-cols-2 lg:grid-cols-7">
          <div className="relative lg:col-span-2"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" /><input value={f.q} onChange={set('q')} placeholder="Search trainers" className="input-dark pl-9" aria-label="Search trainers" /></div>
          <select value={f.category} onChange={set('category')} className={darkSelect} aria-label="Category"><option value="" className="text-ink">All categories</option>{specs.data?.map((s) => <option key={s.slug} value={s.slug} className="text-ink">{s.name}</option>)}</select>
          <select value={f.minExp} onChange={set('minExp')} className={darkSelect} aria-label="Experience"><option value="" className="text-ink">Any experience</option>{[3, 5, 8].map((n) => <option key={n} value={n} className="text-ink">{n}+ years</option>)}</select>
          <select value={f.maxPrice} onChange={set('maxPrice')} className={darkSelect} aria-label="Price"><option value="" className="text-ink">Any price</option>{[1000, 1500, 2000].map((n) => <option key={n} value={n} className="text-ink">Up to ₹{n}</option>)}</select>
          <select value={f.minRating} onChange={set('minRating')} className={darkSelect} aria-label="Rating"><option value="" className="text-ink">Any rating</option>{[4, 4.5].map((n) => <option key={n} value={n} className="text-ink">{n}+ stars</option>)}</select>
          <select value={f.day} onChange={set('day')} className={darkSelect} aria-label="Availability"><option value="" className="text-ink">Any day</option>{DAYS.map((d, i) => <option key={d} value={i} className="text-ink">Available {d}</option>)}</select>
        </div>
      </PageHero>
      <section className="mx-auto max-w-7xl px-4 pb-24 md:px-6">
        {loading ? <div className="grid gap-6 md:grid-cols-3">{[0, 1, 2].map((i) => <DarkSkeleton key={i} className="h-64" />)}</div>
          : data?.items.length ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{data.items.map((t) => <Reveal key={t.id}><TrainerCard t={t} /></Reveal>)}</div>
            : <DarkEmpty title="No trainers match" body="Loosen a filter or two." />}
        <Pager data={data} page={page} setPage={setPage} />
      </section>
    </>
  );
}

export function TrainerDetail() {
  const { id } = useParams();
  const { data: t, loading, error } = useApi(`/public/trainers/${id}`);
  if (loading) return <div className="mx-auto max-w-7xl px-4 pt-32"><DarkSkeleton className="h-96" /></div>;
  if (error) return <div className="mx-auto max-w-7xl px-4 pb-24 pt-32"><DarkEmpty title="Trainer not found" body={error.message} /></div>;
  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 pt-28 md:px-6">
      <Link to="/trainers" className="mb-6 inline-flex items-center gap-1 text-sm text-white/60 hover:text-lime"><ArrowLeft className="h-4 w-4" />All trainers</Link>
      <div className="grid gap-10 lg:grid-cols-3">
        <aside className="glass rounded-3xl p-6 text-center lg:sticky lg:top-24 lg:self-start">
          <Avatar name={t.user.name} src={t.user.avatarUrl} size="xl" className="mx-auto !h-32 !w-32 !ring-4 !ring-lime/40" />
          <h1 className="mt-4 text-3xl font-extrabold">{t.user.name}</h1>
          <p className="text-white/60">{t.headline}</p>
          <div className="mt-3 flex items-center justify-center gap-2"><Stars value={t.rating} /><span className="text-sm text-white/60">{t.rating} · {t.reviewCount} reviews</span></div>
          <div className="mt-6 grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-2xl bg-white/5 p-3"><p className="text-xl font-bold">{t.experienceYears}y</p><p className="text-[11px] text-white/40">experience</p></div>
            <div className="rounded-2xl bg-white/5 p-3"><p className="text-xl font-bold">{t._count.members}</p><p className="text-[11px] text-white/40">clients</p></div>
            <div className="rounded-2xl bg-white/5 p-3"><p className="text-xl font-bold">{t._count.ptSessions}</p><p className="text-[11px] text-white/40">sessions</p></div>
          </div>
          <p className="mt-6 text-3xl font-extrabold text-lime">{inr(t.sessionFee)}<span className="text-sm font-medium text-white/40"> / session</span></p>
          <Link to={`/register?gym=${t.gym.slug}`} className="mt-4 block"><Button variant="lime" className="w-full" size="lg">Train with {t.user.name.split(' ')[0]}</Button></Link>
          <p className="mt-3 text-xs text-white/40">Coaches at <Link className="text-lime" to={`/gyms/${t.gym.slug}`}>{t.gym.name}</Link>, {t.gym.city}</p>
        </aside>
        <div className="space-y-10 lg:col-span-2">
          <Reveal><h2 className="text-2xl font-bold">About</h2><p className="mt-3 leading-relaxed text-white/70">{t.bio}</p></Reveal>
          <Reveal className="grid gap-4 md:grid-cols-2">
            <div className="glass rounded-3xl p-5"><p className="flex items-center gap-2 font-bold"><Dumbbell className="h-4 w-4 text-lime" />Specialisations</p><div className="mt-3 flex flex-wrap gap-2">{t.specializations.map((s) => <span key={s.id} className="rounded-full bg-lime/10 px-3 py-1 text-sm text-lime">{s.name}</span>)}</div></div>
            <div className="glass rounded-3xl p-5"><p className="flex items-center gap-2 font-bold"><Award className="h-4 w-4 text-lime" />Certifications</p><ul className="mt-3 space-y-1 text-sm text-white/70">{t.certifications.map((c) => <li key={c}>• {c}</li>)}</ul><p className="mt-4 flex items-center gap-2 text-sm text-white/60"><Languages className="h-4 w-4" />{t.languages.join(', ')}</p></div>
          </Reveal>
          <Reveal><h2 className="mb-4 text-2xl font-bold">Weekly availability</h2>
            <div className="grid grid-cols-7 gap-2">{DAYS.map((d, i) => { const slots = t.availability.filter((a) => a.dayOfWeek === i); return <div key={d} className={cn('rounded-2xl p-3 text-center text-xs', slots.length ? 'bg-lime/10 text-lime' : 'bg-white/5 text-white/30')}><p className="font-bold">{d}</p>{slots.map((s) => <p key={s.startTime} className="mt-1">{s.startTime}–{s.endTime}</p>)}{!slots.length && <p className="mt-1">Off</p>}</div>; })}</div></Reveal>
          {t.classes.length > 0 && <Reveal><h2 className="mb-4 text-2xl font-bold">Classes</h2><div className="grid gap-3 md:grid-cols-2">{t.classes.map((c) => <div key={c.id} className="glass flex items-center gap-4 rounded-2xl p-4"><SmartImage src={c.coverUrl} alt={c.name} className="h-14 w-14 rounded-xl" /><div><p className="font-semibold">{c.name}</p><p className="text-xs text-white/50">{c.daysOfWeek.map((d) => DAYS[d]).join(', ')} · {c.startTime}–{c.endTime}</p></div></div>)}</div></Reveal>}
          <Reveal><h2 className="mb-4 text-2xl font-bold">Reviews</h2>{t.reviews.length ? <div className="space-y-3">{t.reviews.map((r) => <div key={r.id} className="glass rounded-2xl p-4"><div className="flex items-center gap-3"><Avatar name={r.author.name} size="sm" /><p className="font-semibold">{r.author.name}</p><span className="ml-auto"><Stars value={r.rating} /></span></div><p className="mt-2 text-sm text-white/70">{r.comment}</p></div>)}</div> : <DarkEmpty title="No reviews yet" />}</Reveal>
        </div>
      </div>
    </section>
  );
}

export function Classes() {
  const [category, setCategory] = useState('');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading } = useApi('/public/classes', { category: category || undefined, date: date || undefined, page });
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  return (
    <>
      <PageHero eyebrow="Fitness classes" title="Book your next sweat session" subtitle="HIIT, strength, yoga, Zumba, boxing and more across FITCORE gyms. Members book in one tap.">
        <div className="mt-8 flex flex-wrap gap-2">
          <button onClick={() => { setDate(''); setPage(1); }} className={cn('rounded-2xl px-4 py-2.5 text-sm font-semibold', !date ? 'bg-lime text-ink' : 'glass text-white/70')}>Next 14 days</button>
          {days.map((d) => <button key={d.toISOString()} onClick={() => { setDate(isoDate(d)); setPage(1); }} className={cn('rounded-2xl px-4 py-2.5 text-sm font-semibold', date === isoDate(d) ? 'bg-lime text-ink' : 'glass text-white/70')}>{d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })}</button>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">{['', ...(data?.categories || [])].map((c) => <button key={c || 'all'} onClick={() => { setCategory(c); setPage(1); }} className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold', category === c ? 'border-lime text-lime' : 'border-white/10 text-white/60')}>{c || 'All'}</button>)}</div>
      </PageHero>
      <section className="mx-auto max-w-7xl px-4 pb-24 md:px-6">
        {loading ? <div className="grid gap-6 md:grid-cols-3">{[0, 1, 2].map((i) => <DarkSkeleton key={i} className="h-72" />)}</div>
          : data?.items.length ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{data.items.map((s) => <Reveal key={s.id}><ClassCard s={s} action={<Link to={`/register?gym=${s.gym.slug}`}><Button variant="outline-dark" size="sm" className="mt-2 w-full">Join to book</Button></Link>} /></Reveal>)}</div>
            : <DarkEmpty title="No classes on this day" body="Pick another day or category." />}
        <Pager data={data} page={page} setPage={setPage} />
      </section>
    </>
  );
}
