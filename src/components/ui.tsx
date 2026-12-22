import type { ReactNode } from 'react';
import type { Task } from '../lib/types';
import { fmtDate, fmtTime } from '../lib/dates';
import { useStore } from '../lib/store';

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`card${className ? ` ${className}` : ''}`}>{children}</div>;
}

export function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`chip${active ? ' on' : ''}`} onClick={onClick}>
      {label}
    </button>
  );
}

export function ProgressRing({ done, total, size = 92 }: { done: number; total: number; size?: number }) {
  const pct = total === 0 ? 0 : done / total;
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" role="img" aria-label={`${done} de ${total} feitas`}>
      <circle cx="48" cy="48" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="9" />
      <circle
        cx="48" cy="48" r={r} fill="none" stroke="var(--accent)" strokeWidth="9"
        strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
        transform="rotate(-90 48 48)"
      />
      <text x="48" y="46" textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--ink)">
        {total === 0 ? '—' : `${Math.round(pct * 100)}%`}
      </text>
      <text x="48" y="62" textAnchor="middle" fontSize="10" fill="var(--ink-soft)">
        {done}/{total}
      </text>
    </svg>
  );
}

export function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

const CATEGORY_COLORS = ['#5b7c6f', '#3e7a74', '#a86a48', '#7a6a9e', '#96703a', '#5d7ea6', '#8a5f6d'];

export function categoryColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return CATEGORY_COLORS[h % CATEGORY_COLORS.length];
}

export function ownerLabel(owner: Task['owner'], settings: { nameA: string; nameB: string }): string {
  if (owner === 'ela') return settings.nameB;
  if (owner === 'nos') return 'Nós dois';
  return settings.nameA;
}

export function TaskRow({
  task, onToggle, onEdit, onSnooze, showDate = false,
}: {
  task: Task;
  onToggle: () => void;
  onEdit: () => void;
  onSnooze?: () => void;
  showDate?: boolean;
}) {
  const { settings } = useStore();
  return (
    <div className="card" style={{ marginBottom: 8 }}>
      <div className="row">
        <button type="button" className={`check${task.done ? ' on' : ''}`} onClick={onToggle} aria-label={task.done ? 'Desmarcar' : 'Marcar como feita'}>
          {task.done ? '✓' : ''}
        </button>
        <div className="grow" onClick={onEdit} style={{ cursor: 'pointer' }}>
          <div className={`task-title${task.done ? ' done' : ''}`}>
            {task.important && !task.done ? <span className="star">★ </span> : ''}
            {task.title}
          </div>
          <div className="muted">
            {showDate ? `${fmtDate(task.date)} · ` : ''}
            {task.minuteOfDay >= 0 ? fmtTime(task.minuteOfDay) : 'Sem hora'}
            {task.isEvent ? ' · compromisso' : ''}
            {task.category ? ` · ${task.category}` : ''}
            {task.location ? ` · ${task.location}` : ''}
          </div>
          <div style={{ marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="owner-badge">{ownerLabel(task.owner, settings)}</span>
            {task.shared && <span className="owner-badge">compartilhada</span>}
            {task.repeat && <span className="owner-badge">repete</span>}
          </div>
        </div>
        {onSnooze && !task.done && (
          <button type="button" className="btn-ghost" onClick={onSnooze} title="Adiar">
            +{settings.snoozeMinutes} min
          </button>
        )}
      </div>
    </div>
  );
}
