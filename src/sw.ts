/// <reference lib="webworker" />
/**
 * Service worker do app-casal (vite-plugin-pwa, estratégia injectManifest).
 *
 * Faz três coisas:
 * 1. Cache offline do app (Workbox precache) — o app abre sem internet.
 * 2. Web Push: recebe o push enviado pela função Supabase `remind` e mostra
 *    a notificação, com ações "Feito" e "Soneca 10 min".
 * 3. Ao tocar numa ação, abre o app com ?task=<id>&action=done|snooze — o
 *    App.tsx lê esses parâmetros e aplica a ação. O service worker não toca
 *    nos dados; só o app, com o store, faz isso.
 *
 * Limite honesto: no iOS, o push só chega se o PWA estiver instalado na Tela
 * de Início, no iOS 16.4+ e com a permissão concedida. Com o app fechado no
 * iOS, é o push (item 1) que chega — notificações locais agendadas não são
 * confiáveis no iOS. Ver README, seção "Notificações no iPhone".
 */
import { precacheAndRoute } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);

interface PushPayload {
  title?: string;
  body?: string;
  taskId?: string;
  url?: string;
}

self.addEventListener('push', (event: PushEvent) => {
  let data: PushPayload = {};
  try {
    data = event.data ? (event.data.json() as PushPayload) : {};
  } catch {
    data = { body: event.data?.text() ?? '' };
  }
  const title = data.title ?? 'Nossa Agenda';
  const body = data.body ?? 'Você tem uma tarefa vencida.';
  const taskId = data.taskId ?? '';
  // `actions` existe na Notification API, mas não no tipo NotificationOptions
  // da lib DOM do TypeScript — por isso o cast.
  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: taskId ? `task-${taskId}` : 'nossa-agenda',
    data: { taskId, url: data.url ?? '/' },
    actions: taskId
      ? [
          { action: 'done', title: 'Feito ✓' },
          { action: 'snooze', title: 'Soneca 10 min' },
        ]
      : [],
  } as unknown as NotificationOptions;
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const taskId = (event.notification.data as { taskId?: string } | undefined)?.taskId ?? '';
  let url = '/';
  if (event.action === 'done' && taskId) url = `/?task=${encodeURIComponent(taskId)}&action=done`;
  else if (event.action === 'snooze' && taskId) url = `/?task=${encodeURIComponent(taskId)}&action=snooze`;
  else if (taskId) url = `/?task=${encodeURIComponent(taskId)}`;
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = clients.find((c) => 'focus' in c);
      if (existing) {
        await (existing as WindowClient).navigate(url);
        return existing.focus();
      }
      return self.clients.openWindow(url);
    })(),
  );
});
