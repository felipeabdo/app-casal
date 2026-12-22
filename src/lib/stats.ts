import { addDaysStr, todayStr } from './dates';
import type { Task } from './types';

export interface CategoryStats {
  name: string;
  total: number;
  done: number;
  pct: number;
}

export interface Stats {
  rate7: number | null;
  rate30: number | null;
  streak: number;
  bestWeekday: string | null;
  worstWeekday: string | null;
  total7: number;
  done7: number;
  total30: number;
  done30: number;
  byCategory: CategoryStats[];
  hardest: string[];
}

/** Sequência de dias com tudo feito, contando para trás a partir de hoje
 *  (ou de ontem, se hoje ainda tem pendência — igual ao original). */
export function computeStreak(tasks: Task[], today: string): number {
  const byDay = new Map<string, { total: number; done: number }>();
  for (const t of tasks) {
    const e = byDay.get(t.date) ?? { total: 0, done: 0 };
    e.total += 1;
    if (t.done) e.done += 1;
    byDay.set(t.date, e);
  }
  let day = today;
  let entry = byDay.get(day);
  if (entry && entry.total > 0 && entry.done < entry.total) day = addDaysStr(day, -1);
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const e = byDay.get(day);
    if (!e || e.total === 0 || e.done < e.total) break;
    streak += 1;
    day = addDaysStr(day, -1);
  }
  return streak;
}

function rate(tasks: Task[], from: string, to: string): { pct: number | null; total: number; done: number } {
  const list = tasks.filter((t) => t.date >= from && t.date <= to);
  const total = list.length;
  const done = list.filter((t) => t.done).length;
  return { pct: total === 0 ? null : Math.round((done / total) * 100), total, done };
}

export function computeStats(tasks: Task[], today: string): Stats {
  const from7 = addDaysStr(today, -6);
  const from30 = addDaysStr(today, -29);
  const r7 = rate(tasks, from7, today);
  const r30 = rate(tasks, from30, today);

  // Melhor/pior dia da semana (só com 2+ tarefas no dia).
  const wd = new Map<number, { total: number; done: number }>();
  for (const t of tasks) {
    if (t.date < from30 || t.date > today) continue;
    const dow = new Date(`${t.date}T12:00:00`).getDay();
    const e = wd.get(dow) ?? { total: 0, done: 0 };
    e.total += 1;
    if (t.done) e.done += 1;
    wd.set(dow, e);
  }
  const names = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  let best: string | null = null;
  let worst: string | null = null;
  let bestPct = -1;
  let worstPct = 101;
  for (const [dow, e] of wd) {
    if (e.total < 2) continue;
    const p = (e.done / e.total) * 100;
    if (p > bestPct) {
      bestPct = p;
      best = names[dow];
    }
    if (p < worstPct) {
      worstPct = p;
      worst = names[dow];
    }
  }
  if (best === worst) {
    best = null;
    worst = null;
  }

  const cats = new Map<string, { total: number; done: number }>();
  for (const t of tasks) {
    if (t.date < from30 || t.date > today) continue;
    const name = t.category || 'Sem categoria';
    const e = cats.get(name) ?? { total: 0, done: 0 };
    e.total += 1;
    if (t.done) e.done += 1;
    cats.set(name, e);
  }
  const byCategory: CategoryStats[] = [...cats.entries()]
    .map(([name, e]) => ({ name, total: e.total, done: e.done, pct: Math.round((e.done / e.total) * 100) }))
    .sort((a, b) => a.pct - b.pct);
  const hardest = byCategory.filter((c) => c.total >= 3 && c.pct < 100).slice(0, 2).map((c) => c.name);

  return {
    rate7: r7.pct,
    rate30: r30.pct,
    streak: computeStreak(tasks, today),
    bestWeekday: best,
    worstWeekday: worst,
    total7: r7.total,
    done7: r7.done,
    total30: r30.total,
    done30: r30.done,
    byCategory,
    hardest,
  };
}

/** Análise offline por regras (sem IA), no espírito do original. */
export function offlineInsight(stats: Stats, today: string): string {
  const lines: string[] = [];
  lines.push(
    stats.rate7 === null
      ? 'Sem tarefas nos últimos 7 dias para analisar.'
      : `Nos últimos 7 dias você concluiu ${stats.done7} de ${stats.total7} tarefas (${stats.rate7}%).`,
  );
  if (stats.streak > 1) lines.push(`Sequência atual: ${stats.streak} dias com tudo feito. Continue assim.`);
  else if (stats.streak === 1) lines.push('Sequência atual: 1 dia com tudo feito. Um dia de cada vez.');
  if (stats.bestWeekday) lines.push(`Seu melhor dia da semana é ${stats.bestWeekday}.`);
  if (stats.worstWeekday) lines.push(`O dia mais difícil é ${stats.worstWeekday} — vale deixar menos coisa para ele.`);
  if (stats.hardest.length > 0) lines.push(`Categorias mais difíceis no momento: ${stats.hardest.join(', ')}.`);
  if (stats.rate30 !== null && stats.rate30 < 60) {
    lines.push('A taxa dos últimos 30 dias está abaixo de 60%. Que tal dividir as tarefas grandes em passos menores?');
  }
  void today;
  return lines.join(' ');
}

/** Contagem de tarefas por dia nos últimos 7 dias, para o gráfico. */
export function last7Days(tasks: Task[], today: string): Array<{ date: string; total: number; done: number }> {
  const out: Array<{ date: string; total: number; done: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDaysStr(today, -i);
    const list = tasks.filter((t) => t.date === d);
    out.push({ date: d, total: list.length, done: list.filter((t) => t.done).length });
  }
  return out;
}

export { todayStr };
