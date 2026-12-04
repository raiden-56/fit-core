export default function Logo({ compact, light = true }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label="FITCORE">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime text-ink shadow-glow">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" /></svg>
      </span>
      {!compact && <span className={`text-lg font-extrabold tracking-[0.14em] ${light ? 'text-white' : 'text-ink'}`}>FIT<span className="text-lime">CORE</span></span>}
    </span>
  );
}
