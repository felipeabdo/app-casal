/**
 * Comando por voz ou texto, em português.
 *
 * Primeiro tenta o Gemini (só se a pessoa digitou a própria chave em
 * Ajustes — opcional, nunca obrigatória). Se não houver chave, ou se a IA
 * falhar, cai no interpretador simples offline, que cobre o básico:
 * criar tarefa, concluir, adicionar à lista de compras e criar lembrete.
 * Nada é excluído por comando, e nada é inventado.
 */
import type { AppData, CheckList, Owner, RepeatRule, Routine, Task } from './types';
import { newId, nowIso } from './types';
import { addDaysStr, parseDate, todayStr, WEEKDAY_NAMES } from './dates';

export interface CommandResult {
  reply: string;
  done: string[]; // descrições do que foi feito
}

export interface CommandDeps {
  data: AppData;
  geminiKey: string;
  geminiModel: string;
  addTask: (t: Omit<Task, 'id' | 'updatedAt' | 'deletedAt' | 'snoozes'>) => Task;
  completeTaskByTitle: (snippet: string) => Task | null;
  addToShoppingList: (listName: string, items: string[]) => string;
  addRoutine: (r: Omit<Routine, 'id' | 'updatedAt' | 'deletedAt'>) => void;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseTime(text: string): number {
  const m = text.match(/(\d{1,2})\s*(?:[:h])\s*(\d{2})?/);
  if (!m) return -1;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

function parseDateFrom(text: string): string {
  const t = norm(text);
  const today = todayStr();
  if (t.includes('depois de amanha')) return addDaysStr(today, 2);
  if (t.includes('amanha')) return addDaysStr(today, 1);
  if (t.includes('hoje')) return today;
  const wd = WEEKDAY_NAMES.findIndex((w) => t.includes(w));
  if (wd >= 0) {
    const now = new Date();
    let diff = (wd - now.getDay() + 7) % 7;
    if (diff === 0) diff = 7; // "sexta" sem ser hoje = próxima sexta
    return addDaysStr(today, diff);
  }
  const dm = text.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (dm) {
    const y = dm[3] ? Number(dm[3]) : new Date().getFullYear();
    const fullY = y < 100 ? 2000 + y : y;
    const d = new Date(fullY, Number(dm[2]) - 1, Number(dm[1]));
    if (!isNaN(d.getTime())) return `${fullY}-${String(Number(dm[2])).padStart(2, '0')}-${String(Number(dm[1])).padStart(2, '0')}`;
  }
  return today;
}

function cleanTitle(raw: string): string {
  let s = raw
    .replace(/^(por favor\s+)?(criar|cria|anotar|anota|lembrar( de)?|adicionar|colocar|agendar)\s+/i, '')
    .replace(/\s+(amanhã|amanha|hoje|depois de amanhã)\s*/gi, ' ')
    .replace(/\s+às?\s+\d{1,2}([:h]\d{2})?/gi, ' ')
    .replace(/\s+para (mim|ela|nós|nos)\b/gi, ' ')
    .replace(/\s+(importante|urgente)\b/gi, ' ')
    .replace(/\s+todo dia\b/gi, ' ')
    .replace(/\s+toda semana\b/gi, ' ')
    .replace(/\s+todo mês\b/gi, ' ')
    .replace(/\s+em\s+\S+$/i, ' ')
    .trim();
  s = s.replace(/^[a-zà-ú]+\s+(de|do|da)\s+/i, '').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function detectOwner(text: string): Owner {
  const t = norm(text);
  if (t.includes('para ela') || t.includes('pra ela') || t.includes('dela')) return 'ela';
  if (t.includes('para nos') || t.includes('pra nos') || t.includes('nos dois') || t.includes('nossa')) return 'nos';
  return 'eu';
}

function detectRepeat(text: string): RepeatRule {
  const t = norm(text);
  if (t.includes('todo dia') || t.includes('todos os dias')) return 'D';
  if (t.includes('dias uteis')) return 'U';
  if (t.includes('toda semana')) return 'W';
  if (t.includes('todo mes')) return 'M';
  return '';
}

function offlineParse(text: string, deps: CommandDeps): CommandResult {
  const trimmed = text.trim();
  const t = norm(trimmed);

  // "o que tenho hoje?" — só responde, não cria nada.
  if (/o que (tenho|temos)|o que tem (hoje|amanha)|minha agenda/.test(t)) {
    const date = parseDateFrom(trimmed);
    const list = deps.data.tasks
      .filter((x) => x.date === date && !x.done)
      .sort((a, b) => a.minuteOfDay - b.minuteOfDay);
    if (list.length === 0) return { reply: 'Nada pendente nesse dia. Dia livre!', done: [] };
    const lines = list.map(
      (x) => `• ${x.title}${x.minuteOfDay >= 0 ? ` às ${String(Math.floor(x.minuteOfDay / 60)).padStart(2, '0')}:${String(x.minuteOfDay % 60).padStart(2, '0')}` : ''}`,
    );
    return { reply: `Você tem ${list.length} ${list.length === 1 ? 'coisa' : 'coisas'}:\n${lines.join('\n')}`, done: [] };
  }

  // Concluir: "já fiz X" / "concluí X" / "terminei X".
  const doneMatch = trimmed.match(/^(?:já fiz|fiz|conclu[ií]|terminei|marcar como feit[oa])\s+(.+)$/i);
  if (doneMatch) {
    const found = deps.completeTaskByTitle(doneMatch[1]);
    if (found) return { reply: `Concluído: ${found.title}`, done: [`Concluído: ${found.title}`] };
    return { reply: `Não encontrei uma tarefa com "${doneMatch[1]}".`, done: [] };
  }

  // Adicionar à lista de compras: "adicionar leite e pão na lista".
  const listMatch = trimmed.match(/^(?:adicionar|colocar|põe|por|incluir)\s+(.+?)\s+na lista(?:\s+(?:de\s+)?(.+))?$/i);
  if (listMatch) {
    const items = listMatch[1]
      .split(/,|\s+e\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const where = deps.addToShoppingList(listMatch[2]?.trim() ?? '', items);
    return { reply: where, done: [where] };
  }

  // Lembrete periódico: "lembrar de beber água a cada 90 minutos".
  const remMatch = trimmed.match(/lembr(ar|e)\s+(?:de\s+)?(.+?)\s+a cada\s+(\d+)\s*(min|minutos|h|horas?)/i);
  if (remMatch) {
    const step = remMatch[4].startsWith('h') ? Number(remMatch[3]) * 60 : Number(remMatch[3]);
    deps.addRoutine({
      name: cleanTitle(remMatch[2]),
      category: '',
      startMin: 8 * 60,
      endMin: 20 * 60,
      stepMin: step,
      every: 1,
      unit: 'D',
      startDate: todayStr(),
      endDate: null,
      active: true,
    });
    return { reply: `Lembrete criado: ${cleanTitle(remMatch[2])}, a cada ${step} minutos.`, done: [`Lembrete: ${cleanTitle(remMatch[2])}`] };
  }

  // Criar tarefa (padrão): extrai data, hora, dono, repetição e importância.
  const title = cleanTitle(trimmed);
  if (!title) return { reply: 'Não entendi. Tente algo como "Comprar pão amanhã às 9h".', done: [] };
  const minute = parseTime(trimmed);
  const task = deps.addTask({
    title,
    date: parseDateFrom(trimmed),
    minuteOfDay: minute,
    isEvent: minute >= 0 && /consulta|reunião|reuniao|médico|medico|dentista|festa|jantar|almoço/.test(t),
    done: false,
    doneAt: null,
    remind: true,
    location: '',
    important: /importante|urgente/.test(t),
    category: '',
    owner: detectOwner(trimmed),
    shared: true,
    notes: '',
    repeat: detectRepeat(trimmed),
    seriesId: null,
  });
  const when =
    task.date === todayStr()
      ? 'hoje'
      : task.date === addDaysStr(todayStr(), 1)
        ? 'amanhã'
        : parseDate(task.date).toLocaleDateString('pt-BR');
  return {
    reply: `Criado: ${task.title} — ${when}${minute >= 0 ? ` às ${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}` : ''}`,
    done: [`Criado: ${task.title}`],
  };
}

const GEMINI_SYSTEM = [
  'Você controla o app de tarefas "Nossa Agenda" a pedido do usuário. O texto vem de voz (pt-BR) e pode ter erros de transcrição.',
  'Responda APENAS com JSON válido: {"resposta":"frase curta e simpática","acoes":[...]}.',
  'Tipos de ação: {"tipo":"criar","titulo":"","data":"YYYY-MM-DD","hora":"HH:mm ou vazio","importante":false,"categoria":"","evento":false,"repete":"" ou D/U/W/M,"dono":"eu|ela|nos"};',
  '{"tipo":"concluir","titulo":"trecho do título"};',
  '{"tipo":"lista_adicionar","lista":"nome da lista de compras","itens":["leite","pão"]};',
  '{"tipo":"lembrete_periodico","nome":"","hora_ini":"HH:mm","hora_fim":"HH:mm","passo_min":90}.',
  'Use "evento" true para compromissos com hora marcada (consulta, reunião, festa) e false para tarefas.',
  'Resolva datas relativas ("amanhã", "sexta") a partir da data de hoje informada.',
  'Se o usuário só perguntar ("o que tenho hoje?"), responda em "resposta" usando o contexto e deixe "acoes" vazio.',
  'Nunca exclua nada. Não invente tarefas que não foram pedidas.',
].join(' ');

async function geminiParse(text: string, deps: CommandDeps): Promise<CommandResult | null> {
  const today = todayStr();
  const context = [
    `Hoje é ${today}. Agora: ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`,
    `Categorias: ${deps.data.categories.join(', ')}.`,
    'Itens dos próximos 7 dias:',
    ...deps.data.tasks
      .filter((x) => x.date >= today && x.date <= addDaysStr(today, 7))
      .sort((a, b) => (a.date + a.minuteOfDay).localeCompare(b.date + b.minuteOfDay))
      .map((x) => `- ${x.date} ${x.title}${x.done ? ' (feito)' : ''}`),
    ...deps.data.lists.map((l: CheckList) => `Lista "${l.name}": ${l.items.map((i) => i.text).join(', ')}`),
  ].join('\n');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(deps.geminiModel)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': deps.geminiKey },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: GEMINI_SYSTEM }] },
      contents: [{ parts: [{ text: `${context}\n\nPedido do usuário: ${text}` }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1024, responseMimeType: 'application/json' },
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  const cleaned = raw.trim().replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();
  let parsed: { resposta?: string; acoes?: Array<Record<string, unknown>> };
  try {
    parsed = JSON.parse(cleaned) as typeof parsed;
  } catch {
    return null;
  }
  const done: string[] = [];
  for (const a of parsed.acoes ?? []) {
    if (a.tipo === 'criar' && typeof a.titulo === 'string' && a.titulo.trim()) {
      const date = typeof a.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.data) ? a.data : today;
      const hourStr = typeof a.hora === 'string' ? a.hora : '';
      const hm = hourStr.match(/(\d{1,2}):(\d{2})/);
      const minute = hm ? Number(hm[1]) * 60 + Number(hm[2]) : -1;
      const rep = typeof a.repete === 'string' && ['D', 'U', 'W', 'M'].includes(a.repete) ? (a.repete as RepeatRule) : '';
      const owner: Owner = a.dono === 'ela' ? 'ela' : a.dono === 'nos' ? 'nos' : 'eu';
      const task = deps.addTask({
        title: a.titulo.trim(),
        date,
        minuteOfDay: minute,
        isEvent: a.evento === true,
        done: false,
        doneAt: null,
        remind: true,
        location: '',
        important: a.importante === true,
        category: typeof a.categoria === 'string' ? a.categoria : '',
        owner,
        shared: true,
        notes: '',
        repeat: rep,
        seriesId: null,
      });
      done.push(`Criado: ${task.title}`);
    } else if (a.tipo === 'concluir' && typeof a.titulo === 'string') {
      const f = deps.completeTaskByTitle(a.titulo);
      if (f) done.push(`Concluído: ${f.title}`);
    } else if (a.tipo === 'lista_adicionar' && Array.isArray(a.itens)) {
      const items = (a.itens as unknown[]).filter((x): x is string => typeof x === 'string');
      done.push(deps.addToShoppingList(typeof a.lista === 'string' ? a.lista : '', items));
    } else if (a.tipo === 'lembrete_periodico' && typeof a.nome === 'string') {
      const ini = typeof a.hora_ini === 'string' ? a.hora_ini : '08:00';
      const fim = typeof a.hora_fim === 'string' ? a.hora_fim : '20:00';
      const toMin = (s: string) => {
        const m = s.match(/(\d{1,2}):(\d{2})/);
        return m ? Number(m[1]) * 60 + Number(m[2]) : 8 * 60;
      };
      deps.addRoutine({
        name: a.nome.trim(),
        category: '',
        startMin: toMin(ini),
        endMin: toMin(fim),
        stepMin: typeof a.passo_min === 'number' ? a.passo_min : 90,
        every: 1,
        unit: 'D',
        startDate: today,
        endDate: null,
        active: true,
      });
      done.push(`Lembrete: ${a.nome.trim()}`);
    }
  }
  return { reply: parsed.resposta ?? 'Pronto!', done };
}

export async function processCommand(text: string, deps: CommandDeps): Promise<CommandResult> {
  if (deps.geminiKey.trim()) {
    try {
      const viaIa = await geminiParse(text, deps);
      if (viaIa) return viaIa;
    } catch {
      // cai para o modo simples abaixo
    }
    const simple = offlineParse(text, deps);
    return { reply: `${simple.reply} (IA indisponível, usei o modo simples)`, done: simple.done };
  }
  return offlineParse(text, deps);
}

export { newId, nowIso };
