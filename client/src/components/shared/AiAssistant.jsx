import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send, Sparkles, X, ShieldAlert } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { cn } from '../ui';

const SUGGESTIONS = ['How much protein do I need?', 'How do I lose fat safely?', 'Best warm-up before squats?', 'How many rest days per week?'];

export default function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([{ role: 'assistant', content: "Hi! I'm FITCORE Coach. Ask me about training, technique, nutrition basics or recovery. I don't give medical advice – for anything health-related, talk to a doctor." }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState(null);
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, open]);

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    const next = [...messages, { role: 'user', content }];
    setMessages(next); setInput(''); setBusy(true);
    try {
      const r = await api.post('/ai/chat', { messages: next.filter((m, i) => i > 0) });
      setSource(r.data.source);
      setMessages((m) => [...m, { role: 'assistant', content: r.data.reply }]);
    } catch (e) { setMessages((m) => [...m, { role: 'assistant', content: `Sorry – ${errMsg(e)}` }]); }
    finally { setBusy(false); }
  };

  return (
    <>
      <motion.button onClick={() => setOpen((o) => !o)} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-lime shadow-glow lg:bottom-6 lg:right-6" aria-label={open ? 'Close AI coach' : 'Open AI coach'}>
        {open ? <X className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20 }} className="fixed bottom-36 right-4 z-40 flex h-[min(560px,70vh)] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lift lg:bottom-24 lg:right-6" role="dialog" aria-label="AI fitness coach">
            <div className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime text-ink"><Bot className="h-5 w-5" /></span>
              <div className="flex-1"><p className="font-bold">FITCORE Coach</p><p className="text-[11px] text-white/50">{source === 'rules' ? 'Offline rules engine (no AI key configured)' : source === 'claude' ? 'Powered by Claude' : 'AI fitness assistant'}</p></div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto bg-soft p-4 scrollbar-thin">
              {messages.map((m, i) => (
                <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={cn('max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm', m.role === 'user' ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-white text-slate-700 shadow-card')}>{m.content}</div>
                </div>
              ))}
              {busy && <div className="flex gap-1 px-2">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
              {messages.length === 1 && <div className="flex flex-wrap gap-2 pt-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:border-ink">{s}</button>)}</div>}
              <div ref={endRef} />
            </div>
            <p className="flex items-center gap-1.5 border-t border-slate-100 px-4 pt-2 text-[11px] text-slate-400"><ShieldAlert className="h-3 w-3" />General guidance only – not medical advice.</p>
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 p-3">
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about training or nutrition…" className="input" maxLength={1000} aria-label="Message" />
              <button disabled={busy || !input.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime text-ink disabled:opacity-40" aria-label="Send"><Send className="h-4 w-4" /></button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
