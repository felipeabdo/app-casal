import { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './lib/store';
import { dueTasks, notifyTask } from './lib/notifications';
import { todayStr } from './lib/dates';
import type { Task } from './lib/types';
import { HojeScreen } from './screens/Hoje';
import { CalendarioScreen } from './screens/Calendario';
import { LembretesScreen } from './screens/Lembretes';
import { ListasScreen } from './screens/Listas';
import { EstatisticasScreen } from './screens/Estatisticas';
import { AjustesScreen } from './screens/Ajustes';
import { ComandoScreen } from './screens/Comando';
import { TaskForm } from './components/TaskForm';
import './theme.css';

type Tab = 'hoje' | 'calendario' | 'lembretes' | 'listas' | 'numeros' | 'ajustes';

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'hoje', label: 'Hoje', icon: '☀' },
  { id: 'calendario', label: 'Calendário', icon: '▦' },
  { id: 'lembretes', label: 'Lembretes', icon: '◷' },
  { id: 'listas', label: 'Listas', icon: '☰' },
  { id: 'numeros', label: 'Números', icon: '▮' },
  { id: 'ajustes', label: 'Ajustes', icon: '⚙' },
];

function Shell() {
  const store = useStore();
  const [tab, setTab] = useState<Tab>('hoje');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [formDate, setFormDate] = useState(todayStr());
  const [commandOpen, setCommandOpen] = useState(false);

  // Tema (claro/escuro + destaque) aplicado no <html>.
  useEffect(() => {
    document.documentElement.dataset.theme = store.settings.theme;
    document.documentElement.dataset.accent = store.settings.accent;
  }, [store.settings.theme, store.settings.accent]);

  // Ações vindas da notificação push (service worker): ?task=<id>&action=done|snooze
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const taskId = params.get('task');
    const action = params.get('action');
    if (taskId && (action === 'done' || action === 'snooze')) {
      const t = store.data.tasks.find((x) => x.id === taskId);
      if (t) {
        if (action === 'done' && !t.done) store.toggleTask(taskId);
        if (action === 'snooze') store.snoozeTask(taskId, store.settings.snoozeMinutes);
      }
      window.history.replaceState({}, '', window.location.pathname);
      setTab('hoje');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lembretes com o app aberto: verifica a cada 30 s o que está vencendo.
  useEffect(() => {
    if (!store.loaded) return;
    const check = () => {
      for (const t of dueTasks(store.data.tasks, store.settings.leadMinutes, store.settings.devicePerson)) notifyTask(t);
    };
    check();
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [store.loaded, store.data.tasks, store.settings.leadMinutes, store.settings.devicePerson]);

  function openNew(date?: string) {
    setEditing(null);
    setFormDate(date ?? todayStr());
    setFormOpen(true);
  }
  function openEdit(t: Task) {
    setEditing(t);
    setFormDate(t.date);
    setFormOpen(true);
  }

  return (
    <div className="app">
      <header style={{ padding: '14px 16px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 17 }}>Nossa Agenda</strong>
        <button type="button" className="btn-ghost" onClick={() => setCommandOpen(true)}>🎤 Comando</button>
      </header>
      <main className="main">
        {tab === 'hoje' && <HojeScreen onEdit={openEdit} onNew={() => openNew()} />}
        {tab === 'calendario' && <CalendarioScreen onEdit={openEdit} onNew={(d) => openNew(d)} />}
        {tab === 'lembretes' && <LembretesScreen />}
        {tab === 'listas' && <ListasScreen />}
        {tab === 'numeros' && <EstatisticasScreen onOpenCommand={() => setCommandOpen(true)} />}
        {tab === 'ajustes' && <AjustesScreen />}
      </main>

      <nav className="tabs" aria-label="Navegação principal">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`tab${tab === t.id ? ' on' : ''}`} onClick={() => setTab(t.id)}>
            <span className="ico">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>

      {formOpen && <TaskForm task={editing} initialDate={formDate} onClose={() => { setFormOpen(false); setEditing(null); }} />}

      {commandOpen && (
        <div className="modal-backdrop" onClick={() => setCommandOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: 'right' }}>
              <button type="button" className="btn-ghost" onClick={() => setCommandOpen(false)}>Fechar ✕</button>
            </div>
            <ComandoScreen />
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
