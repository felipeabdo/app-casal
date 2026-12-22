import { useState } from 'react';
import type { Owner, RepeatRule, Task } from '../lib/types';
import { useStore } from '../lib/store';
import { fmtTime, todayStr } from '../lib/dates';
import { downloadIcs, googleCalendarUrl } from '../lib/calendar';
import { Modal } from './ui';

const TIME_OPTIONS = [-1, 480, 540, 720, 780, 840, 900, 1080, 1260];

export function TaskForm({
  task, initialDate, onClose,
}: {
  task: Task | null;
  initialDate: string;
  onClose: () => void;
}) {
  const store = useStore();
  const [title, setTitle] = useState(task?.title ?? '');
  const [date, setDate] = useState(task?.date ?? initialDate);
  const [minute, setMinute] = useState<number>(task?.minuteOfDay ?? -1);
  const [customTime, setCustomTime] = useState('');
  const [isEvent, setIsEvent] = useState(task?.isEvent ?? false);
  const [important, setImportant] = useState(task?.important ?? false);
  const [category, setCategory] = useState(task?.category ?? '');
  const [newCategory, setNewCategory] = useState('');
  const [owner, setOwner] = useState<Owner>(task?.owner ?? 'eu');
  const [shared, setShared] = useState(task?.shared ?? true);
  const [remind, setRemind] = useState(task?.remind ?? true);
  const [location, setLocation] = useState(task?.location ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [repeat, setRepeat] = useState<RepeatRule>(task?.repeat ?? '');
  const [saved, setSaved] = useState<Task | null>(null);

  const effectiveMinute = customTime ? (() => {
    const m = customTime.match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : minute;
  })() : minute;

  function save() {
    if (!title.trim()) return;
    const cat = newCategory.trim() || category;
    if (newCategory.trim()) store.addCategory(newCategory.trim());
    const base = {
      title: title.trim(), date, minuteOfDay: effectiveMinute, isEvent, done: task?.done ?? false,
      doneAt: task?.doneAt ?? null, remind, location: location.trim(), important, category: cat,
      owner, shared, notes: notes.trim(), repeat, seriesId: task?.seriesId ?? null,
    };
    if (task) {
      store.updateTask(task.id, base);
      setSaved({ ...task, ...base });
    } else {
      const created = store.addTask(base);
      setSaved(created);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>{task ? 'Editar tarefa' : 'Nova tarefa'}</h2>
      <label className="lbl" htmlFor="tf-title">Título</label>
      <input id="tf-title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Comprar pão" autoFocus />

      <div className="row">
        <div className="grow">
          <label className="lbl" htmlFor="tf-date">Data</label>
          <input id="tf-date" className="field" type="date" value={date} onChange={(e) => setDate(e.target.value || todayStr())} />
        </div>
        <div className="grow">
          <label className="lbl" htmlFor="tf-time">Hora</label>
          <select id="tf-time" className="field" value={minute} onChange={(e) => { setMinute(Number(e.target.value)); setCustomTime(''); }}>
            {TIME_OPTIONS.map((m) => (
              <option key={m} value={m}>{m < 0 ? 'Sem hora' : fmtTime(m)}</option>
            ))}
          </select>
        </div>
      </div>
      <label className="lbl" htmlFor="tf-custom-time">Outra hora (opcional, ex.: 14:30)</label>
      <input id="tf-custom-time" className="field" value={customTime} onChange={(e) => setCustomTime(e.target.value)} placeholder="14:30" inputMode="numeric" />

      <label className="lbl">Tipo</label>
      <div className="chips" style={{ margin: '4px 0 12px' }}>
        <button type="button" className={`chip${!isEvent ? ' on' : ''}`} onClick={() => setIsEvent(false)}>Tarefa</button>
        <button type="button" className={`chip${isEvent ? ' on' : ''}`} onClick={() => setIsEvent(true)}>Compromisso</button>
        <button type="button" className={`chip${important ? ' on' : ''}`} onClick={() => setImportant(!important)}>★ Importante</button>
      </div>

      <label className="lbl" htmlFor="tf-cat">Categoria</label>
      <select id="tf-cat" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">Sem categoria</option>
        {store.data.categories.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <input className="field" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="Nova categoria (opcional)" />

      <label className="lbl">De quem é?</label>
      <div className="chips" style={{ margin: '4px 0 12px' }}>
        <button type="button" className={`chip${owner === 'eu' ? ' on' : ''}`} onClick={() => setOwner('eu')}>{store.settings.nameA}</button>
        <button type="button" className={`chip${owner === 'ela' ? ' on' : ''}`} onClick={() => setOwner('ela')}>{store.settings.nameB}</button>
        <button type="button" className={`chip${owner === 'nos' ? ' on' : ''}`} onClick={() => setOwner('nos')}>Nós dois</button>
      </div>

      <label className="lbl">Repetir</label>
      <div className="chips" style={{ margin: '4px 0 12px' }}>
        {([['', 'Não'], ['D', 'Todo dia'], ['U', 'Dias úteis'], ['W', 'Toda semana'], ['M', 'Todo mês']] as Array<[RepeatRule, string]>).map(([v, l]) => (
          <button key={v} type="button" className={`chip${repeat === v ? ' on' : ''}`} onClick={() => setRepeat(v)}>{l}</button>
        ))}
      </div>

      <label className="lbl" htmlFor="tf-loc">Local (opcional)</label>
      <input id="tf-loc" className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Ex.: Mercado do bairro" />
      <label className="lbl" htmlFor="tf-notes">Observações (opcional)</label>
      <textarea id="tf-notes" className="field" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Detalhes, links, o que for útil" />

      <div className="chips" style={{ marginBottom: 16 }}>
        <button type="button" className={`chip${remind ? ' on' : ''}`} onClick={() => setRemind(!remind)}>Lembrar</button>
        <button type="button" className={`chip${shared ? ' on' : ''}`} onClick={() => setShared(!shared)}>Compartilhada</button>
      </div>

      <button type="button" className="btn" style={{ width: '100%' }} disabled={!title.trim()} onClick={save}>
        Salvar
      </button>

      {saved && (
        <div className="banner" style={{ marginTop: 12 }}>
          <strong>Salvo.</strong>
          <p className="sub" style={{ margin: '6px 0 10px' }}>
            Quer garantir o lembrete no iPhone? Adicione ao calendário — o alerta do calendário do iPhone é confiável e toca na tela bloqueada.
          </p>
          <div className="chips">
            <button type="button" className="btn-ghost" onClick={() => downloadIcs(saved)}>Baixar .ics (Apple)</button>
            <a className="btn-ghost" href={googleCalendarUrl(saved)} target="_blank" rel="noreferrer">Google Agenda</a>
          </div>
        </div>
      )}

      {task && (
        <div style={{ marginTop: 12, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn-danger" onClick={() => { store.removeTask(task.id); onClose(); }}>Excluir</button>
          {task.seriesId && (
            <button type="button" className="btn-danger" onClick={() => { store.stopRepeat(task, true); onClose(); }}>
              Parar de repetir
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        </div>
      )}
      {!task && (
        <div style={{ marginTop: 12 }}>
          <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        </div>
      )}
    </Modal>
  );
}
