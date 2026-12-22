import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { addDaysStr, todayStr, weekdayShort } from '../lib/dates';
import { computeStats, last7Days, offlineInsight } from '../lib/stats';
import { Card } from '../components/ui';

const REASONS = ['Esqueci', 'Sem tempo', 'Sem energia/foco', 'Era difícil começar', 'Não era prioridade', 'Imprevisto'];

export function EstatisticasScreen({ onOpenCommand }: { onOpenCommand: () => void }) {
  const store = useStore();
  const today = todayStr();
  const tasks = useMemo(() => store.data.tasks.filter((t) => !t.deletedAt), [store.data.tasks]);
  const stats = useMemo(() => computeStats(tasks, today), [tasks, today]);
  const week = last7Days(tasks, today);
  const [insight, setInsight] = useState<string | null>(null);

  const pendingReasons = tasks
    .filter((t) => !t.done && !store.data.reasons[t.id] && (t.date >= addDaysStr(today, -3) && t.date <= today))
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div>
      <h1>Números</h1>
      <p className="sub">Como estão indo as tarefas — sem julgamento, só para ajustar a rotina.</p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Card><div style={{ fontSize: 26, fontWeight: 800 }}>{stats.rate7 === null ? '—' : `${stats.rate7}%`}</div><div className="muted">concluídas · 7 dias</div></Card>
        <Card><div style={{ fontSize: 26, fontWeight: 800 }}>{stats.rate30 === null ? '—' : `${stats.rate30}%`}</div><div className="muted">concluídas · 30 dias</div></Card>
        <Card><div style={{ fontSize: 26, fontWeight: 800 }}>{stats.streak} {stats.streak === 1 ? 'dia' : 'dias'}</div><div className="muted">de sequência</div></Card>
        <Card><div style={{ fontSize: 26, fontWeight: 800 }}>{stats.done7}/{stats.total7}</div><div className="muted">feitas · 7 dias</div></Card>
      </div>

      <h2>Últimos 7 dias</h2>
      <Card>
        <div className="bars">
          {week.map((d) => (
            <div key={d.date} className="bar-col">
              <span className="small" style={{ fontWeight: 700 }}>{d.done}/{d.total}</span>
              <div className="bar" style={{ height: `${d.total === 0 ? 4 : Math.max(8, (d.done / d.total) * 70)}px`, opacity: d.total === 0 ? 0.25 : 1 }} />
              <span className="muted small">{weekdayShort(d.date)}</span>
            </div>
          ))}
        </div>
      </Card>

      <h2>Por categoria (30 dias)</h2>
      {stats.byCategory.length === 0 && <p className="muted">Sem tarefas nos últimos 30 dias.</p>}
      {stats.byCategory.map((c) => (
        <Card key={c.name}>
          <div className="row-between">
            <strong>{c.name}</strong>
            <span className="muted">{c.done}/{c.total} · {c.pct}%</span>
          </div>
          <div className="bar-track" style={{ marginTop: 8 }}><div className="bar-fill" style={{ width: `${c.pct}%` }} /></div>
          {stats.hardest.includes(c.name) && <p className="small" style={{ color: 'var(--danger)', margin: '6px 0 0' }}>⚠ categoria mais difícil no momento</p>}
        </Card>
      ))}
      {stats.bestWeekday && <p className="muted">Melhor dia da semana: <strong>{stats.bestWeekday}</strong>. {stats.worstWeekday ? `Mais difícil: ${stats.worstWeekday}.` : ''}</p>}

      <h2>Análise</h2>
      <Card>
        <p style={{ margin: 0, lineHeight: 1.55 }}>{insight ?? offlineInsight(stats, today)}</p>
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-ghost" onClick={() => setInsight(offlineInsight(stats, today))}>Atualizar análise offline</button>
          <button type="button" className="btn-ghost" onClick={onOpenCommand}>Pedir análise com IA no Comando</button>
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>A análise offline usa só os seus números, no aparelho. A análise com IA (opcional, com a sua chave do Gemini) é feita pela tela de Comando.</p>
      </Card>

      {pendingReasons.length > 0 && (
        <div>
          <h2>Por que ficou sem fazer?</h2>
          <p className="sub">Só para entender o padrão — sem sermão. Toque no motivo da tarefa.</p>
          {pendingReasons.map((t) => (
            <Card key={t.id}>
              <div style={{ fontWeight: 700 }}>{t.title}</div>
              <div className="chips" style={{ marginTop: 8 }}>
                {REASONS.map((r) => (
                  <button key={r} type="button" className="chip" onClick={() => store.setReason(t.id, r)}>{r}</button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
