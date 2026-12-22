/** Utilidades de data/hora em pt-BR, sem dependências. */

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayStr(): string {
  return toISODate(new Date());
}

export function addDaysStr(dateStr: string, days: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function isWeekday(dateStr: string): boolean {
  const dow = parseDate(dateStr).getDay();
  return dow >= 1 && dow <= 5;
}

export function fmtDate(dateStr: string): string {
  const d = parseDate(dateStr);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function fmtDateLong(dateStr: string): string {
  const d = parseDate(dateStr);
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function fmtTime(minuteOfDay: number): string {
  if (minuteOfDay < 0) return 'Sem hora';
  const h = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function weekdayShort(dateStr: string): string {
  return parseDate(dateStr).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
}

export function monthName(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

/** Próxima data a partir de uma regra de repetição (D/U/W/M), como no original. */
export function nextRepeatDate(rule: string, dateStr: string): string {
  const d = parseDate(dateStr);
  if (rule === 'W') d.setDate(d.getDate() + 7);
  else if (rule === 'M') d.setMonth(d.getMonth() + 1);
  else if (rule === 'U') {
    do {
      d.setDate(d.getDate() + 1);
    } while (d.getDay() === 0 || d.getDay() === 6);
  } else d.setDate(d.getDate() + 1);
  return toISODate(d);
}

export const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
