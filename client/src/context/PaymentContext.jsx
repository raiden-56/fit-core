// Checkout orchestration. With Razorpay keys configured on the API, opens Razorpay Checkout
// (UPI, cards, net banking, wallets) and verifies the signature server-side. Without keys (local
// development) it opens a clearly-labelled DEMO checkout – no money moves.
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { CreditCard, Landmark, Smartphone, Wallet, ShieldCheck, FlaskConical } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { inr } from '../lib/format';
import { Button, Modal, cn } from '../components/ui';
import { useToast } from './ToastContext';

const PayCtx = createContext(null);

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true); s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

const METHODS = [
  { id: 'upi', label: 'UPI', sub: 'GPay, PhonePe, Paytm, BHIM', icon: Smartphone },
  { id: 'card', label: 'Card', sub: 'Debit or credit card', icon: CreditCard },
  { id: 'netbanking', label: 'Net banking', sub: 'All major Indian banks', icon: Landmark },
  { id: 'wallet', label: 'Wallet', sub: 'Paytm, Amazon Pay, Mobikwik', icon: Wallet },
];

export function PaymentProvider({ children }) {
  const toast = useToast();
  const [demo, setDemo] = useState(null);
  const [method, setMethod] = useState('upi');
  const [busy, setBusy] = useState(false);
  const resolver = useRef(null);

  const finishDemo = async (outcome) => {
    setBusy(true);
    try {
      const r = await api.post('/payments/demo-complete', { paymentId: demo.paymentId, method, outcome });
      if (r.data.status === 'PAID') toast.success('Payment successful', `${inr(demo.amount)} paid (demo – no money moved).`);
      else toast.error('Payment failed', 'Simulated failure. You can retry any time.');
      resolver.current?.(r.data.status);
    } catch (e) { toast.error('Payment error', errMsg(e)); resolver.current?.('FAILED'); }
    finally { setBusy(false); setDemo(null); }
  };

  const pay = useCallback(async (checkout) => {
    if (checkout.mode === 'demo') {
      setMethod('upi');
      setDemo(checkout);
      return new Promise((resolve) => { resolver.current = resolve; });
    }
    const ok = await loadRazorpay();
    if (!ok) { toast.error('Could not load Razorpay', 'Check your connection and try again.'); return 'FAILED'; }
    return new Promise((resolve) => {
      const rzp = new window.Razorpay({
        key: checkout.keyId, order_id: checkout.orderId, amount: checkout.amount, currency: 'INR', name: 'FITCORE', description: checkout.description, prefill: checkout.prefill, theme: { color: '#101827' },
        handler: async (resp) => {
          try {
            await api.post('/payments/verify', { paymentId: checkout.paymentId, ...resp });
            toast.success('Payment successful', `${inr(checkout.amount)} received.`);
            resolve('PAID');
          } catch (e) { toast.error('Verification failed', errMsg(e)); resolve('FAILED'); }
        },
        modal: { ondismiss: () => { api.post('/payments/failed', { paymentId: checkout.paymentId, reason: 'Checkout closed' }).catch(() => {}); resolve('CANCELLED'); } },
      });
      rzp.on('payment.failed', (r) => { api.post('/payments/failed', { paymentId: checkout.paymentId, reason: r.error?.description }).catch(() => {}); toast.error('Payment failed', r.error?.description); });
      rzp.open();
    });
  }, [toast]);

  return (
    <PayCtx.Provider value={pay}>
      {children}
      <Modal open={Boolean(demo)} onClose={() => { if (!busy) { resolver.current?.('CANCELLED'); setDemo(null); } }} title="Checkout" subtitle={demo?.description} size="sm"
        footer={<><Button variant="outline" disabled={busy} onClick={() => finishDemo('failure')}>Simulate failure</Button><Button variant="lime" loading={busy} onClick={() => finishDemo('success')}>Pay {demo && inr(demo.amount)}</Button></>}>
        {demo && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
              <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
              <p><b>Demo checkout.</b> Razorpay keys are not configured on this server, so this is a sandbox simulation. No money will be charged.</p>
            </div>
            <div className="rounded-2xl bg-ink p-4 text-white">
              <p className="text-xs uppercase tracking-widest text-white/50">Amount payable</p>
              <p className="text-3xl font-extrabold text-lime">{inr(demo.amount)}</p>
              <p className="text-xs text-white/50">incl. 18% GST · Order {demo.orderId.slice(-10)}</p>
            </div>
            <div className="space-y-2" role="radiogroup" aria-label="Payment method">
              {METHODS.map((m) => (
                <button key={m.id} role="radio" aria-checked={method === m.id} onClick={() => setMethod(m.id)} className={cn('flex w-full items-center gap-3 rounded-xl border p-3 text-left transition', method === m.id ? 'border-ink bg-lime/15' : 'border-slate-200 hover:border-slate-300')}>
                  <m.icon className="h-5 w-5" /><span className="flex-1"><span className="block text-sm font-semibold">{m.label}</span><span className="block text-xs text-slate-500">{m.sub}</span></span>
                  <span className={cn('h-4 w-4 rounded-full border-2', method === m.id ? 'border-ink bg-lime' : 'border-slate-300')} />
                </button>
              ))}
            </div>
            <p className="flex items-center gap-1.5 text-xs text-slate-500"><ShieldCheck className="h-3.5 w-3.5" />In production this opens Razorpay's secure checkout.</p>
          </div>
        )}
      </Modal>
    </PayCtx.Provider>
  );
}

export const usePay = () => useContext(PayCtx);
