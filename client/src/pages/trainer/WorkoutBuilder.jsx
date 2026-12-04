import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Reorder, useDragControls } from 'framer-motion';
import { Plus, Sparkles, Bot, Trash2, GripVertical, Search, Users, CheckCircle2, Copy, Dumbbell, ShieldAlert } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi, useAction } from '../../hooks/useApi';
import { titleCase, timeAgo } from '../../lib/format';
import { Badge, Button, Card, ChipSelect, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, SearchInput, Select, SmartImage, StatusBadge, Tabs, Textarea, cn } from '../../components/ui';

const blank = { title: '', category: 'Strength Training', level: 'BEGINNER', type: 'WEEKLY', description: '', durationWeeks: 4, sessionMinutes: 60, isTemplate: true, days: 3, exercises: [] };
let uid = 0;

// Drag only from the grip handle so typing in the inputs never starts a drag.
function DragRow({ value, children }) {
  const controls = useDragControls();
  return <Reorder.Item value={value} dragListener={false} dragControls={controls} className="rounded-2xl bg-soft p-3 ring-1 ring-slate-200">{children(controls)}</Reorder.Item>;
}
const withKeys = (rows) => rows.map((r) => ({ ...r, _k: ++uid }));

export function Workouts() {
  const [params, setParams] = useSearchParams();
  const list = useApi('/trainer/workouts');
  const library = useApi('/trainer/exercises');
  const members = useApi('/trainer/members');
  const [filter, setFilter] = useState(params.get('drafts') ? 'drafts' : 'all');
  const [plan, setPlan] = useState(null);
  const [day, setDay] = useState(1);
  const [aiOpen, setAiOpen] = useState(null);
  const [aiInfo, setAiInfo] = useState(null);
  const [assign, setAssign] = useState(null);
  const [del, setDel] = useState(null);
  const [q, setQ] = useState('');
  const { run, busy } = useAction();

  const exById = useMemo(() => Object.fromEntries((library.data || []).map((e) => [e.id, e])), [library.data]);

  const open = async (id) => {
    const r = await api.get(`/trainer/workouts/${id}`);
    const p = r.data;
    setPlan({ ...p, description: p.description || '', days: Math.max(1, ...p.exercises.map((e) => e.day)), exercises: withKeys(p.exercises.map(({ id: _id, planId, exercise, progress, ...e }) => ({ ...e, weightKg: e.weightKg ?? '', notes: e.notes || '' }))) });
    setDay(1); setAiInfo(p.isAiGenerated && !p.aiApproved ? { source: 'draft' } : null);
  };
  useEffect(() => { const id = params.get('edit'); if (id) open(id); }, []); // eslint-disable-line

  const rows = plan?.exercises.filter((e) => e.day === day) || [];
  const setRows = (next) => setPlan({ ...plan, exercises: [...plan.exercises.filter((e) => e.day !== day), ...next.map((e, i) => ({ ...e, order: i }))] });
  const update = (k, field, value) => setPlan({ ...plan, exercises: plan.exercises.map((e) => (e._k === k ? { ...e, [field]: value } : e)) });
  const addExercise = (ex) => setRows([...rows, { _k: ++uid, exerciseId: ex.id, day, order: rows.length, sets: 3, reps: '10', weightKg: '', restSec: 60, notes: '' }]);

  const payload = () => ({
    title: plan.title, category: plan.category, level: plan.level, type: plan.type, description: plan.description || null, durationWeeks: Number(plan.durationWeeks), sessionMinutes: Number(plan.sessionMinutes), isTemplate: plan.isTemplate,
    exercises: plan.exercises.map(({ _k, ...e }) => ({ exerciseId: e.exerciseId, day: e.day, order: e.order, sets: Number(e.sets), reps: String(e.reps), weightKg: e.weightKg === '' || e.weightKg == null ? null : Number(e.weightKg), restSec: Number(e.restSec), notes: e.notes || null })),
  });
  const save = async ({ approve } = {}) => {
    const body = payload();
    let r;
    if (plan.id) {
      r = await run(() => api.put(`/trainer/workouts/${plan.id}`, body), { success: 'Plan saved' });
      if (approve) await run(() => api.post(`/trainer/workouts/${plan.id}/approve`), { success: 'Approved – member notified' });
    } else {
      r = await run(() => api.post('/trainer/workouts', { ...body, isAiGenerated: Boolean(aiInfo) }), { success: aiInfo ? 'AI draft reviewed & saved' : 'Plan created' });
    }
    setPlan(null); setAiInfo(null); setParams({}); list.reload();
    return r;
  };

  const generate = async () => {
    const r = await run(() => api.post('/trainer/ai/workout', { ...aiOpen, daysPerWeek: Number(aiOpen.daysPerWeek), sessionMinutes: Number(aiOpen.sessionMinutes) }));
    await library.reload();
    const p = r.data.plan;
    setPlan({ ...blank, title: p.title, category: aiOpen.goal, level: p.level || aiOpen.level, description: `${p.summary}\n\nSafety: ${(p.safetyNotes || []).join(' ')}`, sessionMinutes: p.sessionMinutes || aiOpen.sessionMinutes, days: p.daysPerWeek || p.days.length, exercises: withKeys(r.data.exercises.map((e) => ({ ...e, weightKg: '', notes: e.notes || '' }))) });
    setAiInfo({ source: r.data.source, safety: p.safetyNotes });
    setDay(1); setAiOpen(null);
  };

  const filtered = (list.data || []).filter((p) => (filter === 'drafts' ? !p.aiApproved : filter === 'templates' ? p.isTemplate : true));
  const libFiltered = (library.data || []).filter((e) => !q || e.name.toLowerCase().includes(q.toLowerCase()) || e.targetMuscle.toLowerCase().includes(q.toLowerCase()));

  if (plan) {
    return (
      <div className="space-y-5">
        <PageHeader title={plan.id ? 'Edit workout plan' : 'New workout plan'} subtitle="Build day by day. Drag to reorder exercises." actions={<><Button variant="outline" onClick={() => { setPlan(null); setAiInfo(null); setParams({}); }}>Cancel</Button>{plan.id && !plan.aiApproved ? <Button variant="lime" icon={CheckCircle2} loading={busy} onClick={() => save({ approve: true })} disabled={!plan.title || !plan.exercises.length}>Approve & publish</Button> : <Button loading={busy} onClick={() => save()} disabled={!plan.title || !plan.exercises.length}>{aiInfo ? 'Approve & save' : 'Save plan'}</Button>}</>} />
        {aiInfo && <div className="flex gap-3 rounded-2xl bg-violet-50 p-4 text-sm text-violet-900 ring-1 ring-violet-200"><Bot className="h-5 w-5 shrink-0" /><div><p className="font-semibold">{aiInfo.source === 'draft' ? 'AI-generated draft requested by a member – it is hidden from them until you approve it.' : `Draft generated by ${aiInfo.source === 'claude' ? 'Claude' : 'the built-in rules engine (no AI key configured)'}.`}</p><p>Check exercise choice, volume and any health notes before approving. AI never replaces your judgement.</p>{aiInfo.safety?.length > 0 && <ul className="mt-2 list-disc pl-5">{aiInfo.safety.map((s) => <li key={s}>{s}</li>)}</ul>}</div></div>}
        <Card className="grid gap-4 p-5 md:grid-cols-4">
          <Field label="Workout title" className="md:col-span-2"><Input value={plan.title} onChange={(e) => setPlan({ ...plan, title: e.target.value })} /></Field>
          <Field label="Category"><Input value={plan.category} onChange={(e) => setPlan({ ...plan, category: e.target.value })} /></Field>
          <Field label="Difficulty"><Select value={plan.level} onChange={(e) => setPlan({ ...plan, level: e.target.value })} options={['BEGINNER', 'INTERMEDIATE', 'ADVANCED']} /></Field>
          <Field label="Programme type"><Select value={plan.type} onChange={(e) => setPlan({ ...plan, type: e.target.value })} options={[{ value: 'DAILY', label: 'Daily' }, { value: 'WEEKLY', label: 'Weekly' }, { value: 'MONTHLY', label: 'Monthly' }, { value: 'CUSTOM', label: 'Custom / personal' }]} /></Field>
          <Field label="Duration (weeks)"><Input type="number" value={plan.durationWeeks} onChange={(e) => setPlan({ ...plan, durationWeeks: e.target.value })} /></Field>
          <Field label="Workout duration (min)"><Input type="number" value={plan.sessionMinutes} onChange={(e) => setPlan({ ...plan, sessionMinutes: e.target.value })} /></Field>
          <Field label="Training days in cycle"><Input type="number" min={1} max={31} value={plan.days} onChange={(e) => setPlan({ ...plan, days: Math.max(1, Math.min(31, Number(e.target.value))) })} /></Field>
          <Field label="Description & instructions" className="md:col-span-4"><Textarea value={plan.description} onChange={(e) => setPlan({ ...plan, description: e.target.value })} /></Field>
        </Card>
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <Card className="p-5">
            <Tabs value={day} onChange={setDay} tabs={[...Array(plan.days)].map((_, i) => ({ value: i + 1, label: `Day ${i + 1}`, count: plan.exercises.filter((e) => e.day === i + 1).length }))} />
            {rows.length === 0 ? <EmptyState icon={Dumbbell} title={`Day ${day} is empty`} body="Add exercises from the library on the right. Leave a day empty for rest." /> : (
              <Reorder.Group axis="y" values={rows} onReorder={setRows} className="mt-4 space-y-2">
                {rows.map((r) => {
                  const ex = exById[r.exerciseId];
                  return (
                    <DragRow key={r._k} value={r}>
                      {(controls) => (<>
                      <div className="flex items-center gap-3">
                        <button type="button" onPointerDown={(e) => controls.start(e)} className="touch-none" aria-label="Drag to reorder"><GripVertical className="h-5 w-5 shrink-0 cursor-grab text-slate-400" /></button>
                        <SmartImage src={ex?.imageUrl} alt={ex?.name || ''} className="h-12 w-12 shrink-0 rounded-xl" />
                        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{ex?.name || 'Exercise'}</p><p className="text-xs text-slate-500">{ex?.targetMuscle} · {ex?.equipment?.join(', ') || 'Bodyweight'}</p></div>
                        <button onClick={() => setRows(rows.filter((x) => x._k !== r._k))} className="text-slate-400 hover:text-rose-600" aria-label="Remove exercise"><Trash2 className="h-4 w-4" /></button>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <Field label="Sets"><Input type="number" value={r.sets} onChange={(e) => update(r._k, 'sets', e.target.value)} /></Field>
                        <Field label="Reps"><Input value={r.reps} onChange={(e) => update(r._k, 'reps', e.target.value)} placeholder="8-12" /></Field>
                        <Field label="Weight (kg)"><Input type="number" value={r.weightKg} onChange={(e) => update(r._k, 'weightKg', e.target.value)} /></Field>
                        <Field label="Rest (sec)"><Input type="number" value={r.restSec} onChange={(e) => update(r._k, 'restSec', e.target.value)} /></Field>
                        <Field label="Notes" className="col-span-2 sm:col-span-1"><Input value={r.notes} onChange={(e) => update(r._k, 'notes', e.target.value)} /></Field>
                      </div>
                      </>)}
                    </DragRow>
                  );
                })}
              </Reorder.Group>
            )}
          </Card>
          <Card className="flex max-h-[720px] flex-col p-4">
            <p className="font-bold">Exercise library</p>
            <SearchInput value={q} onChange={setQ} placeholder="Search name or muscle" className="mt-3" />
            <ul className="mt-3 flex-1 space-y-1.5 overflow-y-auto scrollbar-thin">{libFiltered.map((e) => (
              <li key={e.id}><button onClick={() => addExercise(e)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-lime/15"><SmartImage src={e.imageUrl} alt={e.name} className="h-10 w-10 shrink-0 rounded-lg" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{e.name}</span><span className="block text-xs text-slate-500">{e.targetMuscle} · {titleCase(e.difficulty)}</span></span><Plus className="h-4 w-4 text-slate-400" /></button></li>
            ))}</ul>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Workout builder" subtitle="Daily, weekly and monthly programmes for every level." actions={<><Button variant="outline" icon={Sparkles} onClick={() => setAiOpen({ goal: 'Muscle gain', level: 'BEGINNER', daysPerWeek: 3, sessionMinutes: 60, equipment: 'full gym', notes: '' })}>Generate with AI</Button><Button icon={Plus} onClick={() => { setPlan({ ...blank, exercises: [] }); setDay(1); }}>New plan</Button></>} />
      <Tabs value={filter} onChange={setFilter} tabs={[{ value: 'all', label: 'All plans' }, { value: 'templates', label: 'Templates' }, { value: 'drafts', label: 'Awaiting review', count: (list.data || []).filter((p) => !p.aiApproved).length }]} />
      {list.loading ? null : filtered.length === 0 ? <Card><EmptyState icon={Dumbbell} title={filter === 'drafts' ? 'No AI drafts to review' : 'No workout plans yet'} body="Create one from scratch or let the AI draft a starting point." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map((p) => (
          <Card key={p.id} hover className="flex cursor-pointer flex-col p-5" onClick={() => open(p.id)}>
            <div className="flex items-start justify-between gap-2"><p className="font-bold">{p.title}</p>{!p.aiApproved ? <Badge tone="violet"><Bot className="h-3 w-3" />Review</Badge> : p.isAiGenerated ? <Badge tone="slate">AI-assisted</Badge> : null}</div>
            <p className="text-sm text-slate-500">{p.category} · {titleCase(p.type)} · {p.durationWeeks} wk</p>
            <div className="mt-3 flex flex-wrap gap-2"><StatusBadge status={p.level} /><Badge>{p._count.exercises} exercises</Badge><Badge>{p.sessionMinutes} min</Badge></div>
            <div className="mt-auto flex items-center justify-between pt-4 text-sm"><span className="flex items-center gap-1 text-slate-500"><Users className="h-4 w-4" />{p._count.assignments} assigned</span><span className="flex gap-1">
              <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setAssign({ plan: p, memberIds: [] }); }} disabled={!p.aiApproved}>Assign</Button>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label="Delete" onClick={(e) => { e.stopPropagation(); setDel(p); }} />
            </span></div>
            <p className="mt-2 text-xs text-slate-400">Updated {timeAgo(p.updatedAt)}</p>
          </Card>
        ))}</div>
      )}
      <Modal open={Boolean(aiOpen)} onClose={() => setAiOpen(null)} title="Generate a workout with AI" subtitle="You'll get an editable draft – nothing is shared until you save it." footer={<Button icon={Sparkles} loading={busy} onClick={generate}>Generate draft</Button>}>
        {aiOpen && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Goal" className="md:col-span-2"><Select value={aiOpen.goal} onChange={(e) => setAiOpen({ ...aiOpen, goal: e.target.value })} options={['Muscle gain', 'Weight loss', 'Strength', 'General fitness', 'Endurance'].map((x) => ({ value: x, label: x }))} /></Field>
          <Field label="Experience level"><Select value={aiOpen.level} onChange={(e) => setAiOpen({ ...aiOpen, level: e.target.value })} options={['BEGINNER', 'INTERMEDIATE', 'ADVANCED']} /></Field>
          <Field label="Days per week"><Input type="number" min={1} max={6} value={aiOpen.daysPerWeek} onChange={(e) => setAiOpen({ ...aiOpen, daysPerWeek: e.target.value })} /></Field>
          <Field label="Session length (min)"><Input type="number" value={aiOpen.sessionMinutes} onChange={(e) => setAiOpen({ ...aiOpen, sessionMinutes: e.target.value })} /></Field>
          <Field label="Equipment"><Select value={aiOpen.equipment} onChange={(e) => setAiOpen({ ...aiOpen, equipment: e.target.value })} options={[{ value: 'full gym', label: 'Full gym' }, { value: 'dumbbells only', label: 'Dumbbells only' }, { value: 'bodyweight', label: 'Bodyweight' }]} /></Field>
          <Field label="Notes (injuries, preferences)" className="md:col-span-2"><Textarea value={aiOpen.notes} onChange={(e) => setAiOpen({ ...aiOpen, notes: e.target.value })} /></Field>
          <p className="flex items-start gap-2 text-xs text-slate-500 md:col-span-2"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />The assistant gives general fitness guidance only and flags medical conditions for professional clearance.</p>
        </div>}
      </Modal>
      <Modal open={Boolean(assign)} onClose={() => setAssign(null)} title={`Assign “${assign?.plan.title}”`} footer={<Button loading={busy} disabled={!assign?.memberIds.length} onClick={async () => { await run(() => api.post(`/trainer/workouts/${assign.plan.id}/assign`, { memberIds: assign.memberIds }), { success: 'Plan assigned' }); setAssign(null); list.reload(); }}>Assign to {assign?.memberIds.length || 0} member(s)</Button>}>
        {assign && (members.data?.length ? <ChipSelect options={members.data.map((m) => ({ value: m.id, label: m.user.name }))} value={assign.memberIds} onChange={(v) => setAssign({ ...assign, memberIds: v })} /> : <EmptyState title="No assigned members" />)}
        <p className="mt-4 text-xs text-slate-500">Assigning replaces each member's current active plan.</p>
      </Modal>
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} danger title={`Delete ${del?.title}?`} confirmLabel="Delete" busy={busy} onConfirm={async () => { await run(() => api.delete(`/trainer/workouts/${del.id}`), { success: 'Plan deleted' }); setDel(null); list.reload(); }} />
    </div>
  );
}
