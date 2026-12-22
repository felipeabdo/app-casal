/**
 * Sincronização com Supabase — OPCIONAL e DESLIGADA por padrão.
 *
 * Sem configurar nada, o app funciona 100% local (localStorage). Para
 * sincronizar entre os dois celulares, crie um projeto gratuito no Supabase,
 * rode `supabase/schema.sql`, configure as variáveis de ambiente
 * (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY) e ligue a sincronização em
 * Ajustes, fazendo login com e-mail nos dois aparelhos (link mágico).
 *
 * Regras: cada linha tem owner_id (quem criou), household_id (o casal),
 * updated_at e deleted_at. Conflito resolve por "última escrita vence".
 * Nada é enviado ao Supabase enquanto a sincronização estiver desligada.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppData, CheckList, Routine, Task } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigured || !url || !anonKey) return null;
  if (!client) client = createClient(url, anonKey);
  return client;
}

export interface SyncResult {
  ok: boolean;
  message: string;
}

async function currentUserId(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.auth.getUser();
  return data.user?.id ?? null;
}

async function ensureHousehold(sb: SupabaseClient, userId: string): Promise<string | null> {
  // Reaproveita o household do usuário, ou cria um novo ("Nossa casa").
  const { data: member } = await sb
    .from('household_members')
    .select('household_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  if (member) return member.household_id as string;
  const { data: hh, error } = await sb.from('households').insert({ name: 'Nossa casa' }).select('id').single();
  if (error || !hh) return null;
  await sb.from('household_members').insert({ household_id: hh.id, user_id: userId, role: 'owner' });
  return hh.id as string;
}

function toTaskRow(t: Task, householdId: string, ownerId: string) {
  return {
    id: t.id,
    household_id: householdId,
    owner_id: ownerId,
    title: t.title,
    date: t.date,
    minute_of_day: t.minuteOfDay,
    is_event: t.isEvent,
    done: t.done,
    done_at: t.doneAt,
    remind: t.remind,
    location: t.location,
    important: t.important,
    category: t.category,
    owner_label: t.owner,
    shared: t.shared,
    notes: t.notes,
    repeat_rule: t.repeat,
    series_id: t.seriesId,
    updated_at: t.updatedAt,
    deleted_at: t.deletedAt,
  };
}

function fromTaskRow(r: Record<string, unknown>): Task {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    date: String(r.date ?? ''),
    minuteOfDay: Number(r.minute_of_day ?? -1),
    isEvent: Boolean(r.is_event),
    done: Boolean(r.done),
    doneAt: (r.done_at as string | null) ?? null,
    remind: Boolean(r.remind ?? true),
    location: String(r.location ?? ''),
    important: Boolean(r.important),
    category: String(r.category ?? ''),
    owner: (r.owner_label as Task['owner']) ?? 'eu',
    shared: Boolean(r.shared ?? true),
    notes: String(r.notes ?? ''),
    repeat: (r.repeat_rule as Task['repeat']) ?? '',
    seriesId: (r.series_id as string | null) ?? null,
    snoozes: 0,
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
    deletedAt: (r.deleted_at as string | null) ?? null,
  };
}

/** Sincroniza tarefas (push local -> nuvem, pull nuvem -> local).
 *  Rotinas e listas usam o mesmo padrão nas funções abaixo. */
export async function syncTasks(local: Task[]): Promise<{ tasks: Task[]; result: SyncResult }> {
  const sb = getSupabase();
  if (!sb) return { tasks: local, result: { ok: false, message: 'Supabase não configurado (falta VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).' } };
  const userId = await currentUserId(sb);
  if (!userId) return { tasks: local, result: { ok: false, message: 'Faça login com e-mail em Ajustes para sincronizar.' } };
  const householdId = await ensureHousehold(sb, userId);
  if (!householdId) return { tasks: local, result: { ok: false, message: 'Não consegui criar ou encontrar a casa (household).' } };

  const visible = local.filter((t) => t.shared);
  const { error: upErr } = await sb.from('tasks').upsert(visible.map((t) => toTaskRow(t, householdId, userId)));
  if (upErr) return { tasks: local, result: { ok: false, message: `Falha ao enviar: ${upErr.message}` } };

  const { data, error: pullErr } = await sb.from('tasks').select('*').eq('household_id', householdId);
  if (pullErr || !data) return { tasks: local, result: { ok: false, message: `Falha ao receber: ${pullErr?.message ?? 'sem dados'}` } };

  const remote = (data as Record<string, unknown>[]).map(fromTaskRow);
  const merged = new Map<string, Task>();
  for (const t of local) merged.set(t.id, t);
  for (const r of remote) {
    const cur = merged.get(r.id);
    if (!cur || r.updatedAt >= cur.updatedAt) merged.set(r.id, r);
  }
  const tasks = [...merged.values()].filter((t) => !t.deletedAt);
  return { tasks, result: { ok: true, message: `Sincronizado: ${remote.length} tarefas na nuvem, ${tasks.length} no aparelho.` } };
}

export async function syncRoutinesAndLists(data: AppData): Promise<{ routines: Routine[]; lists: CheckList[]; result: SyncResult }> {
  const sb = getSupabase();
  if (!sb) return { routines: data.routines, lists: data.lists, result: { ok: false, message: 'Supabase não configurado.' } };
  const userId = await currentUserId(sb);
  if (!userId) return { routines: data.routines, lists: data.lists, result: { ok: false, message: 'Faça login com e-mail em Ajustes para sincronizar.' } };
  const householdId = await ensureHousehold(sb, userId);
  if (!householdId) return { routines: data.routines, lists: data.lists, result: { ok: false, message: 'Não consegui encontrar a casa (household).' } };

  const { error: rErr } = await sb.from('routines').upsert(
    data.routines.map((r) => ({
      id: r.id, household_id: householdId, owner_id: userId, name: r.name, category: r.category,
      start_min: r.startMin, end_min: r.endMin, step_min: r.stepMin, every_n: r.every, unit: r.unit,
      start_date: r.startDate, end_date: r.endDate, active: r.active, updated_at: r.updatedAt, deleted_at: r.deletedAt,
    })),
  );
  if (rErr) return { routines: data.routines, lists: data.lists, result: { ok: false, message: `Falha ao enviar rotinas: ${rErr.message}` } };

  const { error: lErr } = await sb.from('lists').upsert(
    data.lists.filter((l) => l.shared).map((l) => ({
      id: l.id, household_id: householdId, owner_id: userId, kind: l.kind, name: l.name,
      destination: l.destination, date: l.date, shared: l.shared, updated_at: l.updatedAt, deleted_at: l.deletedAt,
    })),
  );
  if (lErr) return { routines: data.routines, lists: data.lists, result: { ok: false, message: `Falha ao enviar listas: ${lErr.message}` } };

  // Itens das listas: recria os itens das listas compartilhadas (simples e
  // suficiente para duas pessoas; o updated_at da lista ordena o conflito).
  for (const l of data.lists.filter((x) => x.shared)) {
    await sb.from('list_items').delete().eq('list_id', l.id);
    if (l.items.length > 0) {
      await sb.from('list_items').insert(
        l.items.map((i) => ({ id: i.id, list_id: l.id, text: i.text, qty: i.qty, group_name: i.group, done: i.done })),
      );
    }
  }

  const { data: rData } = await sb.from('routines').select('*').eq('household_id', householdId);
  const routines: Routine[] = ((rData as Record<string, unknown>[] | null) ?? []).map((r) => ({
    id: String(r.id), name: String(r.name ?? ''), category: String(r.category ?? ''),
    startMin: Number(r.start_min ?? 480), endMin: Number(r.end_min ?? 1200), stepMin: Number(r.step_min ?? 0),
    every: Number(r.every_n ?? 1), unit: (r.unit as Routine['unit']) ?? 'D', startDate: String(r.start_date ?? ''),
    endDate: (r.end_date as string | null) ?? null, active: Boolean(r.active ?? true),
    updatedAt: String(r.updated_at ?? ''), deletedAt: (r.deleted_at as string | null) ?? null,
  }));
  const { data: lData } = await sb.from('lists').select('*').eq('household_id', householdId);
  const lists: CheckList[] = [];
  for (const r of (lData as Record<string, unknown>[] | null) ?? []) {
    const { data: items } = await sb.from('list_items').select('*').eq('list_id', String(r.id));
    lists.push({
      id: String(r.id), kind: (r.kind as CheckList['kind']) ?? 'C', name: String(r.name ?? ''),
      destination: String(r.destination ?? ''), date: (r.date as string | null) ?? null,
      shared: Boolean(r.shared ?? true),
      items: ((items as Record<string, unknown>[] | null) ?? []).map((i) => ({
        id: String(i.id), text: String(i.text ?? ''), qty: String(i.qty ?? ''), group: String(i.group_name ?? ''), done: Boolean(i.done),
      })),
      updatedAt: String(r.updated_at ?? ''), deletedAt: (r.deleted_at as string | null) ?? null,
    });
  }
  const mergedRoutines = new Map<string, Routine>();
  for (const r of data.routines) mergedRoutines.set(r.id, r);
  for (const r of routines) {
    const cur = mergedRoutines.get(r.id);
    if (!cur || r.updatedAt >= cur.updatedAt) mergedRoutines.set(r.id, r);
  }
  const mergedLists = new Map<string, CheckList>();
  for (const l of data.lists) mergedLists.set(l.id, l);
  for (const l of lists) {
    const cur = mergedLists.get(l.id);
    if (!cur || l.updatedAt >= cur.updatedAt) mergedLists.set(l.id, l);
  }
  return {
    routines: [...mergedRoutines.values()].filter((r) => !r.deletedAt),
    lists: [...mergedLists.values()].filter((l) => !l.deletedAt),
    result: { ok: true, message: 'Rotinas e listas sincronizadas.' },
  };
}

export async function sendMagicLink(email: string): Promise<SyncResult> {
  const sb = getSupabase();
  if (!sb) return { ok: false, message: 'Supabase não configurado. Veja o README (seção Sincronização).' };
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
  return error ? { ok: false, message: error.message } : { ok: true, message: 'Link enviado para o e-mail. Abra o link neste aparelho.' };
}

export async function signOut(): Promise<void> {
  await getSupabase()?.auth.signOut();
}
