import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { addDaysStr, fmtDateLong, fmtTime, todayStr } from '../lib/dates';
import { last7Days } from '../lib/stats';
import { downloadIcs, googleCalendarUrl } from '../lib/calendar';
import { Card, ProgressRing, TaskRow } from '../components/ui';
import type { Owner, Task } from '../lib/types';

export function HojeScreen({ onEdit, onNew }: { onEdit: (t: Task) => void; onNew: () => void }) {
  const store = useStore();
  const today = todayStr();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Separar tarefas por pessoa: "todos" mostra tudo; os demais filtram
  // pelo dono da tarefa ('eu' = nameA, 'ela' = nameB, 'nos' = nós dois).
  const [personFilter, setPersonFilter] = useState<'todos' | Owner>('todos');

  const tasks = useMemo(
    () => store.data.tasks.filter((t) => !t.deletedAt && (personFilter === 'todos' || t.owner === personFilter)),
    [store.data.tasks, personFilter],
  );

  // Vencidas: de hoje (hora já passou) ou de até 7 dias atrás, não feitas.
  // Ficam no topo, em destaque, até confirmar — é a cobrança do lado do app,
  // que complementa o push repetido do servidor no iPhone.
  const overdue = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.done) return false;
        if (t.date > today) return false;
        if (t.date < addDaysStr(today, -7)) return false;
        if (t.date === today) return t.minuteOfDay >= 0 ? t.minuteOfDay <= nowMin : false;
        return true;
      }).sort((a, b) => (a.date + String(a.minuteOfDay)).localeCompare(b.date + String(b.minuteOfDay))),
    [tasks, today, nowMin],
  );

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.date === today).sort((a, b) => a.minuteOfDay - b.minuteOfDay),
    [tasks, today],
  );
  const tomorrowTasks = useMemo(
    () => tasks.filter((t) => t.date === addDaysStr(today, 1)).sort((a, b) => a.minuteOfDay - b.minuteOfDay),
    [tasks, today],
  );
  const doneToday = todayTasks.filter((t) => t.done).length;
  const important = todayTasks.filter((t) => t.important && !t.done);
  const pending = todayTasks.filter((t) => !t.done && !t.important);
  const week = last7Days(tasks, today);
  const greeting = now.getHours() < 12 ? 'Bom dia' : now.getHours() < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <div>
      <h1>{greeting}</h1>
      <p className="sub" style={{ textTransform: 'capitalize' }}>{fmtDateLong(today)}</p>

      <Card>
        <div className="row-between">
          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>Hoje</div>
            <div className="muted">
              {todayTasks.length === 0
                ? 'Nada agendado. Dia livre!'
                : `${doneToday} de ${todayTasks.length} feitas${overdue.length > 0 ? ` · ${overdue.length} vencida${overdue.length > 1 ? 's' : ''}` : ''}`}
            </div>
          </div>
          <ProgressRing done={doneToday} total={todayTasks.length} />
        </div>
        <div className="chips" style={{ marginTop: 12 }}>
          {([
            ['todos', 'Todos'],
            ['eu', store.settings.nameA],
            ['ela', store.settings.nameB],
            ['nos', 'Nós dois'],
          ] as Array<['todos' | Owner, string]>).map(([value, label]) => (
            <button key={value} type="button" className={`chip${personFilter === value ? ' on' : ''}`} onClick={() => setPersonFilter(value)}>
              {label}
            </button>
          ))}
        </div>
      </Card>

      {overdue.length > 0 && (
        <div>
          <h2 style={{ color: 'var(--danger)' }}>Vencidas — precisam de confirmação</h2>
          <p className="sub">Estas tarefas já passaram da hora e ainda não foram confirmadas. Confirme, adie ou jogue no calendário do celular.</p>
          {overdue.map((t) => (
            <div key={t.id} className="card overdue">
              <div className="row">
                <button type="button" className="check" onClick={() => store.toggleTask(t.id)} aria-label="Marcar como feita">✓</button>
                <div className="grow" onClick={() => onEdit(t)} style={{ cursor: 'pointer' }}>
                  <div className="task-title">{t.title}</div>
                  <div className="muted">
                    {t.date === today ? `Hoje · ${t.minuteOfDay >= 0 ? fmtTime(t.minuteOfDay) : 'sem hora'}` : `De ${t.date.split('-').reverse().join('/')} · ${t.minuteOfDay >= 0 ? fmtTime(t.minuteOfDay) : 'sem hora'}`}
                    {t.location ? ` · ${t.location}` : ''}
                  </div>
                </div>
              </div>
              <div className="chips" style={{ marginTop: 10 }}>
                <button type="button" className="btn" style={{ padding: '8px 14px' }} onClick={() => store.toggleTask(t.id)}>Feito ✓</button>
                <button type="button" className="btn-ghost" onClick={() => store.snoozeTask(t.id, store.settings.snoozeMinutes)}>
                  Soneca {store.settings.snoozeMinutes} min
                </button>
                <button type="button" className="btn-ghost" onClick={() => downloadIcs(t)}>Calendário (.ics)</button>
                <a className="btn-ghost" href={googleCalendarUrl(t)} target="_blank" rel="noreferrer">Google Agenda</a>
              </div>
            </div>
          ))}
        </div>
      )}

      {important.length > 0 && (
        <div>
          <h2>★ Importantes</h2>
          {important.map((t) => (
            <TaskRow key={t.id} task={t} onToggle={() => store.toggleTask(t.id)} onEdit={() => onEdit(t)} onSnooze={() => store.snoozeTask(t.id, store.settings.snoozeMinutes)} />
          ))}
        </div>
      )}

      <h2>Pendentes de hoje</h2>
      {pending.length === 0 && <p className="muted">{todayTasks.length === 0 ? 'Nenhuma tarefa hoje. Aproveite ou crie a primeira.' : 'Tudo feito por aqui. 🎉'}</p>}
      {pending.map((t) => (
        <TaskRow key={t.id} task={t} onToggle={() => store.toggleTask(t.id)} onEdit={() => onEdit(t)} onSnooze={() => store.snoozeTask(t.id, store.settings.snoozeMinutes)} />
      ))}

      {doneToday > 0 && (
        <div>
          <h2>Feitas hoje</h2>
          {todayTasks.filter((t) => t.done).map((t) => (
            <TaskRow key={t.id} task={t} onToggle={() => store.toggleTask(t.id)} onEdit={() => onEdit(t)} />
          ))}
        </div>
      )}

      <h2>Amanhã</h2>
      {tomorrowTasks.length === 0 && <p className="muted">Nada agendado para amanhã.</p>}
      {tomorrowTasks.map((t) => (
        <TaskRow key={t.id} task={t} onToggle={() => store.toggleTask(t.id)} onEdit={() => onEdit(t)} showDate />
      ))}

      <h2>Últimos 7 dias</h2>
      <Card>
        <div className="bars">
          {week.map((d) => (
            <div key={d.date} className="bar-col">
              <span className="small" style={{ fontWeight: 700 }}>{d.done}/{d.total}</span>
              <div className="bar" style={{ height: `${d.total === 0 ? 4 : Math.max(8, (d.done / d.total) * 70)}px`, opacity: d.total === 0 ? 0.25 : 1 }} />
              <span className="muted small">{d.date.slice(8)} / {d.date.slice(5, 7)}</span>
            </div>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>Feitas / total por dia.</p>
      </Card>

      <button type="button" className="fab" onClick={onNew} aria-label="Nova tarefa">+</button>
    </div>
  );
}
