import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { fmtDateLong, monthName, parseDate, toISODate, todayStr, weekdayShort } from '../lib/dates';
import { categoryColor, TaskRow } from '../components/ui';
import type { Task } from '../lib/types';

export function CalendarioScreen({ onEdit, onNew }: { onEdit: (t: Task) => void; onNew: (date: string) => void }) {
  const store = useStore();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selected, setSelected] = useState(todayStr());

  const tasks = useMemo(() => store.data.tasks.filter((t) => !t.deletedAt), [store.data.tasks]);
  const byDate = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks) {
      const list = m.get(t.date) ?? [];
      list.push(t);
      m.set(t.date, list);
    }
    return m;
  }, [tasks]);

  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<string | null> = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => toISODate(new Date(year, month, i + 1)))];
  const selectedTasks = (byDate.get(selected) ?? []).sort((a, b) => a.minuteOfDay - b.minuteOfDay);

  function shift(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  return (
    <div>
      <h1>Calendário</h1>
      <div className="row-between">
        <button type="button" className="btn-ghost" onClick={() => shift(-1)}>‹ Anterior</button>
        <strong style={{ textTransform: 'capitalize' }}>{monthName(year, month)}</strong>
        <button type="button" className="btn-ghost" onClick={() => shift(1)}>Próximo ›</button>
      </div>
      <div className="cal-grid" style={{ marginTop: 12 }}>
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
          <div key={i} className="muted small" style={{ textAlign: 'center', fontWeight: 700 }}>{d}</div>
        ))}
        {cells.map((date, i) => {
          if (!date) return <div key={i} />;
          const list = byDate.get(date) ?? [];
          const done = list.filter((t) => t.done).length;
          return (
            <button
              key={date}
              type="button"
              className={`cal-day${date === selected ? ' sel' : ''}${date === todayStr() ? ' today' : ''}`}
              onClick={() => setSelected(date)}
            >
              <span>{parseDate(date).getDate()}</span>
              <span className="dots">
                {list.slice(0, 3).map((t) => (
                  <span key={t.id} className="dot" style={{ background: date === selected ? '#fff' : categoryColor(t.category || 'Sem categoria'), opacity: t.done ? 0.35 : 1 }} />
                ))}
              </span>
              <span className="small" style={{ fontSize: 9, color: date === selected ? '#fff' : 'var(--ink-soft)' }}>
                {list.length > 0 ? `${done}/${list.length}` : ''}
              </span>
            </button>
          );
        })}
      </div>

      <h2 style={{ textTransform: 'capitalize' }}>{fmtDateLong(selected)}</h2>
      <p className="muted">{selectedTasks.length === 0 ? 'Nada neste dia.' : `${selectedTasks.length} ${selectedTasks.length === 1 ? 'tarefa' : 'tarefas'} · ${selectedTasks.filter((t) => t.done).length} feitas`}</p>
      {selectedTasks.map((t) => (
        <TaskRow key={t.id} task={t} onToggle={() => store.toggleTask(t.id)} onEdit={() => onEdit(t)} onSnooze={() => store.snoozeTask(t.id, store.settings.snoozeMinutes)} />
      ))}
      <button type="button" className="btn" onClick={() => onNew(selected)}>+ Nova tarefa neste dia ({weekdayShort(selected)})</button>
    </div>
  );
}
