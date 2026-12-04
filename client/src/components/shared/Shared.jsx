// Pages and widgets shared across roles: messages, notifications, support, uploads.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, ImagePlus, LifeBuoy, Loader2, MessageSquare, Send, Plus, Link2 } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi, useAction } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fmtDateTime, timeAgo, titleCase } from '../../lib/format';
import { Async, Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, StatusBadge, Textarea, cn } from '../ui';

// ───────── Messages ─────────
export function MessagesPage() {
  const { user, lastEvent } = useAuth();
  const [params, setParams] = useSearchParams();
  const threads = useApi('/messages/threads');
  const contacts = useApi('/messages/contacts');
  const activeId = params.get('with');
  const [msgs, setMsgs] = useState([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);
  const toast = useToast();

  const people = useMemo(() => {
    const map = new Map();
    (threads.data || []).forEach((t) => map.set(t.user.id, { ...t.user, last: t.last, unread: t.unread }));
    (contacts.data || []).forEach((c) => { if (!map.has(c.id)) map.set(c.id, c); });
    return [...map.values()];
  }, [threads.data, contacts.data]);
  const active = people.find((p) => p.id === activeId);

  useEffect(() => { if (activeId) api.get(`/messages/${activeId}`).then((r) => { setMsgs(r.data); threads.reload(); }); }, [activeId]); // eslint-disable-line
  useEffect(() => {
    if (lastEvent?.type === 'message') {
      if (lastEvent.data.senderId === activeId) setMsgs((m) => [...m, lastEvent.data]);
      threads.reload();
    }
  }, [lastEvent]); // eslint-disable-line
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const send = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try { const r = await api.post('/messages', { to: activeId, body }); setMsgs((m) => [...m, r.data]); setBody(''); threads.reload(); } catch (err) { toast.error('Message not sent', errMsg(err)); } finally { setSending(false); }
  };

  return (
    <div>
      <PageHeader title="Messages" subtitle="Talk to your trainer, members or gym team in real time." />
      <Card className="grid h-[calc(100vh-15rem)] min-h-[480px] overflow-hidden md:grid-cols-[300px_1fr]">
        <div className={cn('border-r border-slate-100 overflow-y-auto scrollbar-thin', activeId && 'hidden md:block')}>
          {people.length === 0 && !threads.loading && <EmptyState icon={MessageSquare} title="No contacts yet" body="Once you're connected with a trainer or members, they'll show up here." />}
          {people.map((p) => (
            <button key={p.id} onClick={() => setParams({ with: p.id })} className={cn('flex w-full items-center gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-soft', activeId === p.id && 'bg-lime/15')}>
              <Avatar name={p.name} src={p.avatarUrl} size="sm" />
              <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold">{p.name}</span>{p.last && <span className="text-[10px] text-slate-400">{timeAgo(p.last.createdAt)}</span>}</span>
                <span className="block truncate text-xs text-slate-500">{p.last ? p.last.body : titleCase(p.role)}</span></span>
              {p.unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-lime">{p.unread}</span>}
            </button>
          ))}
        </div>
        <div className={cn('flex min-h-0 flex-col', !activeId && 'hidden md:flex')}>
          {!active ? <EmptyState icon={MessageSquare} title="Select a conversation" body="Pick someone from the list to start chatting." className="m-auto" /> : (
            <>
              <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                <button className="text-sm font-semibold text-slate-500 md:hidden" onClick={() => setParams({})}>←</button>
                <Avatar name={active.name} src={active.avatarUrl} size="sm" /><div><p className="text-sm font-bold">{active.name}</p><p className="text-xs text-slate-500">{titleCase(active.role)}</p></div>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto bg-soft/60 p-4 scrollbar-thin">
                {msgs.length === 0 && <p className="py-10 text-center text-sm text-slate-400">Say hello 👋</p>}
                {msgs.map((m) => (
                  <div key={m.id} className={cn('flex', m.senderId === user.id ? 'justify-end' : 'justify-start')}>
                    <div className={cn('max-w-[75%] rounded-2xl px-3.5 py-2 text-sm', m.senderId === user.id ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-white shadow-card')}>
                      <p className="whitespace-pre-wrap">{m.body}</p><p className={cn('mt-0.5 text-[10px]', m.senderId === user.id ? 'text-white/50' : 'text-slate-400')}>{fmtDateTime(m.createdAt)}</p>
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <form onSubmit={send} className="flex gap-2 border-t border-slate-100 p-3">
                <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message…" maxLength={2000} aria-label="Message" />
                <Button type="submit" variant="lime" loading={sending} icon={Send} aria-label="Send" />
              </form>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

// ───────── Notifications ─────────
export function NotificationsPage() {
  const { setUnread } = useAuth();
  const { data, loading, error, refetch, reload } = useApi('/notifications', { limit: 100 });
  const readAll = async () => { await api.post('/notifications/read-all'); setUnread(0); reload(); };
  const remove = async (id) => { await api.delete(`/notifications/${id}`); reload(); };
  return (
    <div>
      <PageHeader title="Notifications" subtitle="Class reminders, trainer messages, payments and announcements." actions={<Button variant="outline" onClick={readAll}>Mark all as read</Button>} />
      <Async loading={loading} error={error} onRetry={refetch}>
        <Card className="divide-y divide-slate-100">
          {data?.items.length === 0 && <EmptyState icon={Bell} title="No notifications" body="You're all caught up." />}
          {data?.items.map((n) => (
            <div key={n.id} className={cn('flex items-start gap-3 p-4', !n.readAt && 'bg-lime/10')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-slate-200' : 'bg-lime-600')} />
              <div className="flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{n.title}</p><Badge>{titleCase(n.type)}</Badge></div><p className="text-sm text-slate-600">{n.body}</p><p className="mt-1 text-xs text-slate-400">{timeAgo(n.createdAt)}</p></div>
              <button onClick={() => remove(n.id)} className="text-xs font-semibold text-slate-400 hover:text-rose-600">Delete</button>
            </div>
          ))}
        </Card>
      </Async>
    </div>
  );
}

// ───────── Support tickets ─────────
export function SupportPage({ title = 'Help & support', subtitle }) {
  const { user } = useAuth();
  const { data, loading, error, refetch, reload } = useApi('/tickets');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject: '', description: '', priority: 'MEDIUM' });
  const [reply, setReply] = useState({});
  const { run, busy } = useAction();
  const create = async () => { await run(() => api.post('/tickets', form), { success: 'Ticket submitted' }); setOpen(false); setForm({ subject: '', description: '', priority: 'MEDIUM' }); reload(); };
  const sendReply = async (id) => { await run(() => api.post(`/tickets/${id}/reply`, { body: reply[id] }), { success: 'Reply sent' }); setReply((r) => ({ ...r, [id]: '' })); reload(); };
  const target = user.role === 'GYM_ADMIN' ? 'the FITCORE support team' : 'your gym';
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle || `Raise a ticket with ${target} and track its status.`} actions={<Button icon={Plus} onClick={() => setOpen(true)}>New ticket</Button>} />
      <Async loading={loading} error={error} onRetry={refetch}>
        <div className="space-y-3">
          {data?.length === 0 && <Card><EmptyState icon={LifeBuoy} title="No tickets" body="Need help? Raise a ticket and we'll get back to you." action={<Button onClick={() => setOpen(true)}>New ticket</Button>} /></Card>}
          {data?.map((t) => <TicketCard key={t.id} t={t} reply={reply[t.id] || ''} onReply={(v) => setReply((r) => ({ ...r, [t.id]: v }))} onSend={() => sendReply(t.id)} busy={busy} />)}
        </div>
      </Async>
      <Modal open={open} onClose={() => setOpen(false)} title="New support ticket" footer={<Button loading={busy} onClick={create} disabled={form.subject.length < 3 || form.description.length < 5}>Submit</Button>}>
        <div className="space-y-4">
          <Field label="Subject"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field label="Priority"><Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} options={['LOW', 'MEDIUM', 'HIGH', 'URGENT']} /></Field>
          <Field label="Describe the issue"><Textarea rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

export function TicketCard({ t, reply, onReply, onSend, busy, extra }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Card className="p-4">
      <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setExpanded((e) => !e)}>
        <div><p className="font-semibold">{t.subject}</p><p className="text-xs text-slate-500">{t.createdBy?.name && `${t.createdBy.name} · `}{t.gym?.name && `${t.gym.name} · `}{timeAgo(t.createdAt)}</p></div>
        <div className="flex gap-2"><StatusBadge status={t.priority} /><StatusBadge status={t.status} /></div>
      </button>
      {expanded && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <p className="text-sm text-slate-600">{t.description}</p>
          {t.replies?.map((r) => <div key={r.id} className="rounded-xl bg-soft p-3 text-sm"><p className="text-xs font-semibold text-slate-500">{r.author.name} · {titleCase(r.author.role)} · {timeAgo(r.createdAt)}</p><p className="mt-1">{r.body}</p></div>)}
          {extra}
          <div className="flex gap-2"><Input value={reply} onChange={(e) => onReply(e.target.value)} placeholder="Write a reply…" /><Button onClick={onSend} loading={busy} disabled={!reply.trim()}>Reply</Button></div>
        </div>
      )}
    </Card>
  );
}

// ───────── Image / video upload with URL fallback ─────────
export function MediaInput({ label, value, onChange, kind = 'image' }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const fileRef = useRef(null);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', file);
      const r = await api.post(`/uploads?kind=${kind}`, fd);
      onChange(r.data.url);
      toast.success('Uploaded');
    } catch (e) { toast.error('Upload failed', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Field label={label} hint={kind === 'video' ? 'MP4/WebM up to 50 MB – compressed automatically. Or paste a YouTube/Vimeo link.' : 'JPG/PNG/WebP up to 8 MB – optimised automatically. Or paste an image URL.'}>
      <div className="flex gap-2">
        <div className="relative flex-1"><Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="https://…" /></div>
        <input ref={fileRef} type="file" hidden accept={kind === 'video' ? 'video/*' : 'image/*'} onChange={(e) => upload(e.target.files?.[0])} />
        <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy} icon={busy ? Loader2 : ImagePlus}>Upload</Button>
      </div>
      {value && kind === 'image' && <img src={value} alt="" className="mt-2 h-24 w-40 rounded-xl object-cover ring-1 ring-slate-200" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
    </Field>
  );
}

/** Embeds YouTube/Vimeo links or plays a direct video file. */
export function VideoEmbed({ url, title }) {
  if (!url) return null;
  const yt = url.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/);
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  const src = yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}` : vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : null;
  return (
    <div className="aspect-video overflow-hidden rounded-2xl bg-ink">
      {src ? <iframe src={src} title={title} className="h-full w-full" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" /> : <video src={url} controls preload="metadata" className="h-full w-full" />}
    </div>
  );
}
