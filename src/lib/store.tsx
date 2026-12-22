import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppData, CheckList, ListItem, Routine, Settings, Task } from './types';
import { DEFAULT_SETTINGS, emptyData, newId, nowIso } from './types';
import { addDaysStr, nextRepeatDate, todayStr } from './dates';
import { TRAVEL_TEMPLATE } from './travel';
import { syncRoutinesAndLists, syncTasks } from './supabase';

const DATA_KEY = 'app-casal:v1';
const BACKUP_KEY = 'app-casal:v1:backup';
const SETTINGS_KEY = 'app-casal:settings:v1';

/** Carrega com rede de segurança: se o JSON principal estiver corrompido,
 *  tenta a cópia anterior em vez de começar vazio (o app original perdia
 *  tudo nesse caso). */
function loadData(): AppData {
  for (const key of [DATA_KEY, BACKUP_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.tasks)) {
        return {
          ...emptyData(),
          ...parsed,
          categories: parsed.categories?.length ? parsed.categories : [...emptyData().categories],
        };
      }
    } catch {
      // tenta a próxima fonte
    }
  }
  return emptyData();
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Settings) };
  } catch {
    // usa o padrão
  }
  return { ...DEFAULT_SETTINGS };
}

export interface StoreApi {
  data: AppData;
  settings: Settings;
  loaded: boolean;
  saveSettings: (patch: Partial<Settings>) => void;
  addTask: (t: Omit<Task, 'id' | 'updatedAt' | 'deletedAt' | 'snoozes'>) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  removeTask: (id: string) => void;
  toggleTask: (id: string) => void;
  snoozeTask: (id: string, minutes: number) => void;
  stopRepeat: (task: Task, deleteThis: boolean) => void;
  completeTaskByTitle: (snippet: string) => Task | null;
  addCategory: (name: string) => void;
  removeCategory: (name: string) => void;
  addRoutine: (r: Omit<Routine, 'id' | 'updatedAt' | 'deletedAt'>) => Routine;
  updateRoutine: (id: string, patch: Partial<Routine>) => void;
  removeRoutine: (id: string) => void;
  markRoutineDone: (id: string) => void;
  routineCountToday: (id: string) => number;
  routineTimesToday: (r: Routine) => number[];
  addList: (kind: 'C' | 'V', name: string, destination?: string, date?: string | null, withTemplate?: boolean) => CheckList;
  updateList: (id: string, patch: Partial<CheckList>) => void;
  removeList: (id: string) => void;
  addListItem: (listId: string, text: string, qty?: string, group?: string) => void;
  toggleListItem: (listId: string, itemId: string) => void;
  removeListItem: (listId: string, itemId: string) => void;
  clearDoneListItems: (listId: string) => void;
  uncheckAllListItems: (listId: string) => void;
  addToShoppingList: (listName: string, items: string[]) => string;
  setReason: (taskId: string, reason: string) => void;
  exportJson: () => string;
  importJson: (raw: string) => { ok: boolean; message: string };
  syncNow: () => Promise<{ ok: boolean; message: string }>;
}

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadData());
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [loaded, setLoaded] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Materializa as próximas 2 semanas das repetições ao abrir (como no original).
  useEffect(() => {
    setData((prev) => {
      const today = todayStr();
      const limit = addDaysStr(today, 14);
      const series = new Map<string, { rule: Task['repeat']; last: string; model: Task }>();
      for (const t of prev.tasks) {
        if (t.repeat && t.seriesId) {
          const cur = series.get(t.seriesId);
          if (!cur || t.date > cur.last) series.set(t.seriesId, { rule: t.repeat, last: t.date, model: t });
        }
      }
      if (series.size === 0) return prev;
      const existing = new Set(prev.tasks.map((t) => `${t.seriesId}:${t.date}`));
      const extra: Task[] = [];
      for (const [sid, s] of series) {
        let d = s.last;
        let guard = 0;
        while (d < limit && guard < 60) {
          guard += 1;
          d = nextRepeatDate(s.rule, d);
          if (d >= today && !existing.has(`${sid}:${d}`)) {
            existing.add(`${sid}:${d}`);
            extra.push({ ...s.model, id: newId(), date: d, done: false, doneAt: null, snoozes: 0, updatedAt: nowIso() });
          }
        }
      }
      if (extra.length === 0) return prev;
      return { ...prev, tasks: [...prev.tasks, ...extra] };
    });
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persiste com cópia de segurança da versão anterior (anti-corrupção).
  useEffect(() => {
    if (!loaded) return;
    try {
      const prev = localStorage.getItem(DATA_KEY);
      if (prev) localStorage.setItem(BACKUP_KEY, prev);
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
    } catch {
      // armazenamento cheio ou indisponível: os dados seguem em memória
    }
  }, [data, loaded]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignora
    }
  }, [settings]);

  const saveSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  const addTask: StoreApi['addTask'] = useCallback((t) => {
    const seriesId = t.repeat ? newId() : null;
    const task: Task = { ...t, id: newId(), seriesId, snoozes: 0, updatedAt: nowIso(), deletedAt: null };
    setData((prev) => ({ ...prev, tasks: [...prev.tasks, task] }));
    return task;
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<Task>) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: nowIso() } : t)),
    }));
  }, []);

  const removeTask = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, deletedAt: nowIso(), updatedAt: nowIso() } : t)).filter((t) => !t.deletedAt),
    }));
  }, []);

  const toggleTask = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, done: !t.done, doneAt: !t.done ? nowIso() : null, updatedAt: nowIso() } : t,
      ),
    }));
  }, []);

  const snoozeTask = useCallback((id: string, minutes: number) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const base = t.minuteOfDay >= 0 ? t.minuteOfDay : 9 * 60;
        const now = new Date();
        const nowMin = now.getHours() * 60 + now.getMinutes();
        const next = Math.min(Math.max(base, nowMin) + minutes, 23 * 60 + 59);
        return { ...t, minuteOfDay: next, snoozes: t.snoozes + 1, updatedAt: nowIso() };
      }),
    }));
  }, []);

  const stopRepeat = useCallback((task: Task, deleteThis: boolean) => {
    if (!task.seriesId) return;
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => {
        if (t.seriesId !== task.seriesId) return true;
        if (t.done) return true;
        if (t.id === task.id) return !deleteThis;
        return t.date <= task.date;
      }),
    }));
  }, []);

  const completeTaskByTitle = useCallback((snippet: string): Task | null => {
    const needle = snippet.trim().toLowerCase();
    if (!needle) return null;
    const today = todayStr();
    const target = dataRef.current.tasks
      .filter((t) => !t.done && t.title.toLowerCase().includes(needle))
      .sort((a, b) => Math.abs(new Date(a.date).getTime() - new Date(today).getTime()) - Math.abs(new Date(b.date).getTime() - new Date(today).getTime()))[0];
    if (!target) return null;
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === target.id ? { ...t, done: true, doneAt: nowIso(), updatedAt: nowIso() } : t)),
    }));
    return target;
  }, []);

  const addCategory = useCallback((name: string) => {
    const n = name.trim();
    if (!n) return;
    setData((prev) => (prev.categories.some((c) => c.toLowerCase() === n.toLowerCase()) ? prev : { ...prev, categories: [...prev.categories, n] }));
  }, []);

  const removeCategory = useCallback((name: string) => {
    setData((prev) => ({ ...prev, categories: prev.categories.filter((c) => c !== name) }));
  }, []);

  const addRoutine: StoreApi['addRoutine'] = useCallback((r) => {
    const routine: Routine = { ...r, id: newId(), updatedAt: nowIso(), deletedAt: null };
    setData((prev) => ({ ...prev, routines: [...prev.routines, routine] }));
    return routine;
  }, []);

  const updateRoutine = useCallback((id: string, patch: Partial<Routine>) => {
    setData((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: nowIso() } : r)),
    }));
  }, []);

  const removeRoutine = useCallback((id: string) => {
    setData((prev) => ({ ...prev, routines: prev.routines.filter((r) => r.id !== id) }));
  }, []);

  const markRoutineDone = useCallback((id: string) => {
    setData((prev) => {
      const key = `${id}:${todayStr()}`;
      return { ...prev, routineCounts: { ...prev.routineCounts, [key]: (prev.routineCounts[key] ?? 0) + 1 } };
    });
  }, []);

  const routineCountToday = useCallback((id: string) => data.routineCounts[`${id}:${todayStr()}`] ?? 0, [data.routineCounts]);

  const routineTimesToday = useCallback((r: Routine): number[] => {
    if (r.stepMin <= 0 || r.endMin <= r.startMin) return [r.startMin];
    const out: number[] = [];
    for (let m = r.startMin; m <= r.endMin; m += r.stepMin) out.push(m);
    return out;
  }, []);

  const addList: StoreApi['addList'] = useCallback((kind, name, destination = '', date = null, withTemplate = false) => {
    const id = newId();
    const items: ListItem[] =
      kind === 'V' && withTemplate
        ? TRAVEL_TEMPLATE.map((t) => ({ id: newId(), text: t.text, qty: '', group: t.group, done: false }))
        : [];
    const list: CheckList = { id, kind, name: name.trim(), destination: destination.trim(), date, shared: true, items, updatedAt: nowIso(), deletedAt: null };
    setData((prev) => ({ ...prev, lists: [...prev.lists, list] }));
    return list;
  }, []);

  const updateList = useCallback((id: string, patch: Partial<CheckList>) => {
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) => (l.id === id ? { ...l, ...patch, updatedAt: nowIso() } : l)),
    }));
  }, []);

  const removeList = useCallback((id: string) => {
    setData((prev) => ({ ...prev, lists: prev.lists.filter((l) => l.id !== id) }));
  }, []);

  const addListItem = useCallback((listId: string, text: string, qty = '', group = '') => {
    const t = text.trim();
    if (!t) return;
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) =>
        l.id === listId ? { ...l, items: [...l.items, { id: newId(), text: t, qty: qty.trim(), group, done: false }], updatedAt: nowIso() } : l,
      ),
    }));
  }, []);

  const toggleListItem = useCallback((listId: string, itemId: string) => {
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) =>
        l.id === listId
          ? { ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)), updatedAt: nowIso() }
          : l,
      ),
    }));
  }, []);

  const removeListItem = useCallback((listId: string, itemId: string) => {
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) => (l.id === listId ? { ...l, items: l.items.filter((i) => i.id !== itemId), updatedAt: nowIso() } : l)),
    }));
  }, []);

  const clearDoneListItems = useCallback((listId: string) => {
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) => (l.id === listId ? { ...l, items: l.items.filter((i) => !i.done), updatedAt: nowIso() } : l)),
    }));
  }, []);

  const uncheckAllListItems = useCallback((listId: string) => {
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) => (l.id === listId ? { ...l, items: l.items.map((i) => ({ ...i, done: false })), updatedAt: nowIso() } : l)),
    }));
  }, []);

  const addToShoppingList = useCallback((listName: string, items: string[]): string => {
    const name = listName.trim();
    let target = dataRef.current.lists.find((l) => l.kind === 'C' && name && l.name.toLowerCase() === name.toLowerCase());
    if (!target) target = dataRef.current.lists.find((l) => l.kind === 'C');
    if (!target) {
      const list: CheckList = {
        id: newId(), kind: 'C', name: name || 'Compras', destination: '', date: null, shared: true,
        items: items.map((text) => ({ id: newId(), text, qty: '', group: '', done: false })),
        updatedAt: nowIso(), deletedAt: null,
      };
      setData((prev) => ({ ...prev, lists: [...prev.lists, list] }));
      return `Na lista "${list.name}": ${items.join(', ')}`;
    }
    const id = target.id;
    const listNameShown = target.name;
    setData((prev) => ({
      ...prev,
      lists: prev.lists.map((l) =>
        l.id === id
          ? { ...l, items: [...l.items, ...items.map((text) => ({ id: newId(), text, qty: '', group: '', done: false }))], updatedAt: nowIso() }
          : l,
      ),
    }));
    return `Na lista "${listNameShown}": ${items.join(', ')}`;
  }, []);

  const setReason = useCallback((taskId: string, reason: string) => {
    setData((prev) => ({ ...prev, reasons: { ...prev.reasons, [taskId]: reason } }));
  }, []);

  const exportJson = useCallback(() => JSON.stringify(dataRef.current, null, 2), []);

  const importJson = useCallback((raw: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(raw) as Partial<AppData>;
      if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.lists) || !Array.isArray(parsed.routines)) {
        return { ok: false, message: 'Arquivo inválido: não parece um backup da Nossa Agenda.' };
      }
      const merged = { ...emptyData(), ...parsed };
      setData(merged);
      return { ok: true, message: `Backup importado: ${merged.tasks.length} tarefas, ${merged.lists.length} listas, ${merged.routines.length} lembretes.` };
    } catch {
      return { ok: false, message: 'Não consegui ler esse arquivo JSON.' };
    }
  }, []);

  const syncNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!settings.supabaseEnabled) return { ok: false, message: 'A sincronização está desligada em Ajustes.' };
    const r1 = await syncTasks(dataRef.current.tasks.filter((t) => !t.deletedAt));
    if (!r1.result.ok) return r1.result;
    const r2 = await syncRoutinesAndLists(dataRef.current);
    if (!r2.result.ok) return r2.result;
    setData((prev) => ({ ...prev, tasks: r1.tasks, routines: r2.routines, lists: r2.lists }));
    return { ok: true, message: `${r1.result.message} ${r2.result.message}` };
  }, [settings.supabaseEnabled]);

  const api = useMemo<StoreApi>(
    () => ({
      data, settings, loaded, saveSettings, addTask, updateTask, removeTask, toggleTask, snoozeTask,
      stopRepeat, completeTaskByTitle, addCategory, removeCategory, addRoutine, updateRoutine,
      removeRoutine, markRoutineDone, routineCountToday, routineTimesToday, addList, updateList,
      removeList, addListItem, toggleListItem, removeListItem, clearDoneListItems, uncheckAllListItems,
      addToShoppingList, setReason, exportJson, importJson, syncNow,
    }),
    [data, settings, loaded, saveSettings, addTask, updateTask, removeTask, toggleTask, snoozeTask, stopRepeat,
      completeTaskByTitle, addCategory, removeCategory, addRoutine, updateRoutine, removeRoutine,
      markRoutineDone, routineCountToday, routineTimesToday, addList, updateList, removeList, addListItem,
      toggleListItem, removeListItem, clearDoneListItems, uncheckAllListItems, addToShoppingList, setReason,
      exportJson, importJson, syncNow],
  );

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreApi {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore fora do StoreProvider');
  return ctx;
}
