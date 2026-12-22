/**
 * Edge Function `remind` — cobrança por repetição no servidor.
 *
 * Por que existe: no iPhone não há alarme insistente nem notificação local
 * agendada confiável com o app fechado. A saída é o servidor reenviar o
 * Web Push a cada 10 minutos enquanto a tarefa vencida não for confirmada,
 * até o fim do dia. No Android isso soma ao lembrete local; no iPhone é o
 * que faz o lembrete chegar com o app fechado.
 *
 * Como funciona (rode a cada 10 min — ver README, seção "Cobrança"):
 * 1. Busca tarefas de hoje com remind=true, done=false, não apagadas, cuja
 *    hora já passou, e cujo último push de cobrança foi há 10+ min (ou nunca).
 * 2. Para cada uma, busca as inscrições de push dos membros da casa
 *    (tabela push_subscriptions) e envia a notificação via Web Push.
 * 3. Atualiza last_nag_at / nag_count. À meia-noite o ciclo acaba sozinho
 *    porque só tarefas de hoje são consideradas.
 * 4. Inscrições inválidas/expiradas (410/404 do push service) são removidas.
 *
 * Deploy (Supabase CLI):
 *   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:voce@exemplo.com
 *   supabase functions deploy remind
 *   Agende a cada 10 min (Dashboard > Edge Functions > remind > Cron, ou pg_cron chamando a URL).
 *
 * Segredos (nunca no repo): SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já
 * existem como segredos padrão da função; VAPID_* você gera com:
 *   npx web-push generate-vapid-keys
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const NAG_INTERVAL_MIN = 10;

Deno.serve(async (req: Request) => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
    const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:voce@exemplo.com';
    if (!vapidPublic || !vapidPrivate) {
      return json({ ok: false, error: 'Faltam os segredos VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.' }, 500);
    }
    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    const sb = createClient(supabaseUrl, serviceKey);

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
    const nagBefore = new Date(now.getTime() - NAG_INTERVAL_MIN * 60_000).toISOString();

    // Tarefas vencidas de hoje, ainda não confirmadas, sem cobrança recente.
    // (A comparação de hora usa UTC; para casais num só fuso, o erro é
    // aceitável e a cobrança do app aberto cobre o resto. Ajuste o fuso
    // aqui se a casa estiver em outro fuso que não UTC-3.)
    const { data: tasks, error } = await sb
      .from('tasks')
      .select('id, household_id, title, minute_of_day, important, location, last_nag_at, nag_count')
      .eq('date', today)
      .eq('done', false)
      .eq('remind', true)
      .is('deleted_at', null)
      .or(`last_nag_at.is.null,last_nag_at.lt.${nagBefore}`);
    if (error) return json({ ok: false, error: error.message }, 500);

    let sent = 0;
    let skipped = 0;
    const due = (tasks ?? []).filter((t) => {
      // Sem hora = 9h por convenção do app.
      const at = (t.minute_of_day as number) >= 0 ? (t.minute_of_day as number) : 9 * 60;
      return at <= nowMin;
    });
    for (const task of due) {
      const { data: subs } = await sb
        .from('push_subscriptions')
        .select('endpoint, p256dh, auth')
        .eq('household_id', task.household_id as string);
      if (!subs || subs.length === 0) {
        skipped += 1;
        continue;
      }
      const payload = JSON.stringify({
        title: (task.important as boolean) ? `★ ${task.title as string}` : (task.title as string),
        body: `Tarefa vencida — confirme quando fizer.${task.location ? ` · ${task.location as string}` : ''}`,
        taskId: task.id as string,
        url: `/?task=${task.id as string}`,
      });
      for (const s of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint as string, keys: { p256dh: s.p256dh as string, auth: s.auth as string } },
            payload,
          );
          sent += 1;
        } catch (e) {
          // Inscrição expirada ou inválida: remove para não tentar de novo.
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint as string);
          }
        }
      }
      await sb
        .from('tasks')
        .update({ last_nag_at: now.toISOString(), nag_count: ((task.nag_count as number) ?? 0) + 1 })
        .eq('id', task.id as string);
    }
    return json({ ok: true, checked: (tasks ?? []).length, due: due.length, sent, skippedWithoutSubscription: skipped });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : 'erro desconhecido' }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
