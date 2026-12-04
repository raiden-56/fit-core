export const inr = (paise, { decimals = 0 } = {}) =>
  `₹${((paise || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
export const inrCompact = (paise) => {
  const v = (paise || 0) / 100;
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(1)}Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  if (v >= 1e3) return `₹${(v / 1e3).toFixed(1)}k`;
  return `₹${v.toFixed(0)}`;
};
export const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
export const fromPaise = (paise) => (paise == null ? '' : paise / 100);

export const fmtDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => (d ? new Date(d).toLocaleDateString('en-IN', opts) : '—');
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—');
export const fmtDay = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
export const timeAgo = (d) => {
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(d);
};
export const daysUntil = (d) => Math.ceil((new Date(d) - Date.now()) / 864e5);
export const toLocalInput = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
export const isoDate = (d = new Date()) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const initials = (name = '') => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
export const titleCase = (s = '') => s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const ROLE_HOME = { SUPER_ADMIN: '/super-admin/dashboard', GYM_ADMIN: '/admin/dashboard', TRAINER: '/trainer/dashboard', MEMBER: '/member/dashboard' };
export const ROLE_BASE = { SUPER_ADMIN: 'super-admin', GYM_ADMIN: 'admin', TRAINER: 'trainer', MEMBER: 'member' };

const METHOD_LABEL = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', cash: 'Cash', upi_offline: 'UPI (offline)', card_offline: 'Card (POS)', DEMO: 'Demo', RAZORPAY: 'Razorpay', CASH: 'Cash' };
export const methodLabel = (p) => METHOD_LABEL[p.method] || METHOD_LABEL[p.provider] || titleCase(p.method || p.provider || '');
