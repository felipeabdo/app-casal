import { useState } from 'react';
import { useStore } from '../lib/store';
import { fmtTime, todayStr } from '../lib/dates';
import { Card, Chip, Modal } from '../components/ui';
import type { Routine } from '../lib/types';

const STEP_OPTIONS: Array<[number, string]> = [[0, '1 vez'], [30, '30 min'], [60, '1 h'], [90, '1h30'], [120, '2 h'], [180, '3 h']];

function summary(r: Routine): string {
  const freq = r.stepMin <= 0 || r.endMin <= r.startMin ? `às ${fmtTime(r.startMin)}` : `a cada ${r.stepMin >= 60 ? `${Math.floor(r.stepMin / 60)}h${r.stepMin % 60 ? `${r.stepMin % 60}` : ''}` : `${r.stepMin} min`}, das ${fmtTime(r.startMin)} às ${fmtTime(r.endMin)}`;
  const unit = r.unit === 'M' ? 'mês/meses' : r.unit === 'A' ? 'ano/anos' : 'dia/dias';
  const per = r.every === 1 && r.unit === 'D' ? 'todo dia' : `a cada ${r.every} ${unit}`;
  return `${freq} · ${per}${r.endDate ? ` · até ${r.endDate.split('-').reverse().join('/')}` : ''}`;
}

export function LembretesScreen() {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Routine | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [step, setStep] = useState(90);
  const [startMin, setStartMin] = useState(8 * 60);
  const [endMin, setEndMin] = useState(20 * 60);
  const [every, setEvery] = useState(1);
  const [unit, setUnit] = useState<'D' | 'M' | 'A'>('D');

  const routines = store.data.routines;
  const groups = new Map<string, Routine[]>();
  for (const r of routines) {
    const g = r.category || 'Sem categoria';
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }

  function openNew() {
    setEditing(null); setName(''); setCategory(''); setStep(90); setStartMin(480); setEndMin(1200); setEvery(1); setUnit('D'); setOpen(true);
  }
  function openEdit(r: Routine) {
    setEditing(r); setName(r.name); setCategory(r.category); setStep(r.stepMin); setStartMin(r.startMin); setEndMin(r.endMin); setEvery(r.every); setUnit(r.unit); setOpen(true);
  }
  function save() {
    if (!name.trim()) return;
    const base = { name: name.trim(), category, startMin, endMin: Math.max(endMin, startMin), stepMin: step, every, unit, startDate: editing?.startDate ?? todayStr(), endDate: editing?.endDate ?? null, active: editing?.active ?? true };
    if (editing) store.updateRoutine(editing.id, base);
    else store.addRoutine(base);
    setOpen(false);
  }

  return (
    <div>
      <h1>Lembretes do dia</h1>
      <p className="sub">Avisos que se repetem ao longo do dia, como beber água, alongar ou tomar remédio. Toque em “Feito agora” cada vez que cumprir.</p>
      <button type="button" className="btn" onClick={openNew}>+ Novo lembrete</button>
      {routines.length === 0 && (
        <Card><p className="muted" style={{ margin: 0 }}>Nenhum lembrete ainda. Crie o primeiro, por exemplo “Beber água”.</p></Card>
      )}
      {[...groups.entries()].map(([group, items]) => (
        <div key={group}>
          <h2>{group} ({items.length})</h2>
          {items.map((r) => {
            const times = store.routineTimesToday(r);
            const doneToday = store.routineCountToday(r.id);
            return (
              <Card key={r.id}>
                <div className="row-between">
                  <div className="grow" onClick={() => openEdit(r)} style={{ cursor: 'pointer' }}>
                    <div style={{ fontWeight: 800, fontSize: 17 }}>{r.name}</div>
                    <div className="muted">{summary(r)}</div>
                    <div style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 13 }}>Hoje: {doneToday} de {times.length}</div>
                  </div>
                  <button
                    type="button" className="chip" aria-label={r.active ? 'Desativar' : 'Ativar'}
                    onClick={() => store.updateRoutine(r.id, { active: !r.active })}
                    style={{ borderColor: r.active ? 'var(--accent)' : undefined, color: r.active ? 'var(--accent)' : undefined }}
                  >
                    {r.active ? 'Ligado' : 'Desligado'}
                  </button>
                </div>
                <div style={{ marginTop: 10 }}>
                  <button type="button" className="btn-ghost" onClick={() => store.markRoutineDone(r.id)}>+ Feito agora</button>
                </div>
              </Card>
            );
          })}
        </div>
      ))}

      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h2 style={{ marginTop: 0 }}>{editing ? 'Editar lembrete' : 'Novo lembrete'}</h2>
          <label className="lbl" htmlFor="rt-name">Nome</label>
          <input id="rt-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Beber água" autoFocus />
          <label className="lbl" htmlFor="rt-cat">Categoria</label>
          <select id="rt-cat" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Sem categoria</option>
            {store.data.categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="lbl">Quantas vezes por dia</label>
          <div className="chips" style={{ margin: '4px 0 12px' }}>
            {STEP_OPTIONS.map(([v, l]) => <Chip key={v} label={l} active={step === v} onClick={() => setStep(v)} />)}
          </div>
          <div className="row">
            <div className="grow">
              <label className="lbl" htmlFor="rt-start">Começa às</label>
              <input id="rt-start" className="field" type="time" value={fmtTime(startMin)} onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) setStartMin(h * 60 + (m || 0)); }} />
            </div>
            <div className="grow">
              <label className="lbl" htmlFor="rt-end">Termina às</label>
              <input id="rt-end" className="field" type="time" value={fmtTime(endMin)} onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) setEndMin(h * 60 + (m || 0)); }} />
            </div>
          </div>
          <label className="lbl">Repetir a cada</label>
          <div className="row" style={{ margin: '4px 0 12px' }}>
            <button type="button" className="chip" onClick={() => setEvery(Math.max(1, every - 1))}>−</button>
            <strong>{every}</strong>
            <button type="button" className="chip" onClick={() => setEvery(Math.min(99, every + 1))}>+</button>
            <Chip label="dia(s)" active={unit === 'D'} onClick={() => setUnit('D')} />
            <Chip label="mês(es)" active={unit === 'M'} onClick={() => setUnit('M')} />
            <Chip label="ano(s)" active={unit === 'A'} onClick={() => setUnit('A')} />
          </div>
          <button type="button" className="btn" style={{ width: '100%' }} disabled={!name.trim()} onClick={save}>Salvar</button>
          {editing && (
            <div style={{ marginTop: 10 }}>
              <button type="button" className="btn-danger" onClick={() => { store.removeRoutine(editing.id); setOpen(false); }}>Excluir lembrete</button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
