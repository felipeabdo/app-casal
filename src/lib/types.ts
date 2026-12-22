/** Modelos de dados do app-casal. Datas são strings ISO locais "YYYY-MM-DD"
 *  e horas são minutos desde a meia-noite (-1 = sem hora). IDs são UUIDs
 *  (o app original usava milissegundos, que colidem entre dois aparelhos). */

export type Owner = 'eu' | 'ela' | 'nos';
export type RepeatRule = '' | 'D' | 'U' | 'W' | 'M'; // '' nunca · D todo dia · U dias úteis · W toda semana · M todo mês

/** Pessoa do casal: 'a' = primeira pessoa (nameA, "eu"), 'b' = segunda
 *  pessoa (nameB, "ela"). Cada aparelho declara de quem ele é (Ajustes);
 *  é isso que diz para quem o push toca, porque os dois aparelhos usam o
 *  mesmo login (mesmo auth.uid) e o user_id não distingue as pessoas. */
export type DevicePerson = 'a' | 'b';

/** Dono da tarefa → pessoa do casal. 'nos' é das duas. */
export function ownerPerson(owner: Owner): DevicePerson | 'nos' {
  return owner === 'nos' ? 'nos' : owner === 'eu' ? 'a' : 'b';
}

/** A tarefa deve avisar neste aparelho? Sim se for "nós dois" ou da
 *  pessoa dona deste aparelho. */
export function isTaskForDevice(owner: Owner, devicePerson: DevicePerson): boolean {
  return owner === 'nos' || ownerPerson(owner) === devicePerson;
}

export interface Task {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  minuteOfDay: number; // -1 = sem hora
  isEvent: boolean; // true = compromisso com hora marcada
  done: boolean;
  doneAt: string | null; // ISO datetime
  remind: boolean;
  location: string;
  important: boolean;
  category: string;
  owner: Owner;
  shared: boolean; // visível para a outra pessoa quando a sincronização estiver ligada
  notes: string;
  repeat: RepeatRule;
  seriesId: string | null; // agrupa as ocorrências de uma repetição
  snoozes: number;
  updatedAt: string; // ISO datetime — base do conflito "última escrita vence" no sync
  deletedAt: string | null;
}

export interface Routine {
  id: string;
  name: string;
  category: string;
  startMin: number; // início da janela
  endMin: number; // fim da janela
  stepMin: number; // 0 = uma vez só; senão, intervalo em minutos
  every: number; // a cada N…
  unit: 'D' | 'M' | 'A'; // …dias / meses / anos
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  active: boolean;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ListItem {
  id: string;
  text: string;
  qty: string;
  group: string;
  done: boolean;
}

export interface CheckList {
  id: string;
  kind: 'C' | 'V'; // C = compras · V = viagem
  name: string;
  destination: string;
  date: string | null; // data de ida (viagem)
  shared: boolean;
  items: ListItem[];
  updatedAt: string;
  deletedAt: string | null;
}

export interface Settings {
  theme: 'light' | 'dark';
  accent: 'sage' | 'terracotta';
  nameA: string; // "eu" — ex.: Felipe
  nameB: string; // "ela" — ex.: Jéssica
  devicePerson: DevicePerson; // de quem é este aparelho — decide para quem o push/lembrete toca
  leadMinutes: number; // avisar N minutos antes da hora marcada
  snoozeMinutes: number; // "me dê mais tempo" padrão
  geminiKey: string;
  geminiModel: string;
  supabaseEnabled: boolean;
  supabaseEmail: string;
}

export interface AppData {
  version: 1;
  tasks: Task[];
  routines: Routine[];
  lists: CheckList[];
  categories: string[];
  routineCounts: Record<string, number>; // "rotinaId:YYYY-MM-DD" -> vezes feito no dia
  reasons: Record<string, string>; // taskId -> motivo de não ter feito
}

export const DEFAULT_CATEGORIES = ['Casa', 'Trabalho', 'Pessoal', 'Saúde', 'Finanças'];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  accent: 'sage',
  nameA: 'Eu',
  nameB: 'Ela',
  devicePerson: 'a',
  leadMinutes: 10,
  snoozeMinutes: 10,
  geminiKey: '',
  geminiModel: 'gemini-flash-latest',
  supabaseEnabled: false,
  supabaseEmail: '',
};

export function emptyData(): AppData {
  return {
    version: 1,
    tasks: [],
    routines: [],
    lists: [],
    categories: [...DEFAULT_CATEGORIES],
    routineCounts: {},
    reasons: {},
  };
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
