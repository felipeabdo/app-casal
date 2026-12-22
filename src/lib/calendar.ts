/**
 * Fallback Calendário — a saída prática para o iPhone.
 *
 * Como o iOS não deixa um PWA tocar alarme em tela cheia nem cobrar com
 * repetição, o caminho confiável no iPhone é o calendário nativo: os alertas
 * do Apple Calendar / Google Calendar são do sistema, aparecem na tela
 * bloqueada, tocam e funcionam com o app fechado. Por isso cada tarefa pode
 * virar um evento:
 * - "Adicionar ao calendário" (Apple): baixa um arquivo .ics que o iPhone
 *   abre no Calendário, já com alarme 10 minutos antes.
 * - "Google Agenda": abre o Google Agenda na web com o evento pré-preenchido.
 */
import type { Task } from './types';
import { fmtTime, parseDate } from './dates';

function icsDate(dateStr: string, minuteOfDay: number): string {
  const d = parseDate(dateStr);
  const h = minuteOfDay >= 0 ? Math.floor(minuteOfDay / 60) : 9;
  const m = minuteOfDay >= 0 ? minuteOfDay % 60 : 0;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(h)}${p(m)}00`;
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function taskToIcs(task: Task): string {
  const start = icsDate(task.date, task.minuteOfDay);
  const endMin = task.minuteOfDay >= 0 ? task.minuteOfDay + 30 : 9 * 60 + 30;
  const end = icsDate(task.date, endMin);
  const uid = `${task.id}@nossa-agenda`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nossa Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${icsEscape(task.title)}`,
    task.location ? `LOCATION:${icsEscape(task.location)}` : '',
    task.notes ? `DESCRIPTION:${icsEscape(task.notes)}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-PT10M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(task.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.filter(Boolean).join('\r\n');
}

export function downloadIcs(task: Task): void {
  const blob = new Blob([taskToIcs(task)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${task.title.replace(/[^\wÀ-ÿ-]+/g, '-').slice(0, 40) || 'tarefa'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Link do Google Agenda com o evento pré-preenchido (abre no navegador). */
export function googleCalendarUrl(task: Task): string {
  const start = icsDate(task.date, task.minuteOfDay);
  const endMin = task.minuteOfDay >= 0 ? task.minuteOfDay + 30 : 9 * 60 + 30;
  const end = icsDate(task.date, endMin);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: task.title,
    dates: `${start}/${end}`,
    details: task.notes || 'Criado na Nossa Agenda',
    location: task.location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function taskTimeLabel(task: Task): string {
  return task.minuteOfDay >= 0 ? fmtTime(task.minuteOfDay) : 'o dia todo';
}
