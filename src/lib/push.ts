/**
 * Web Push (Push API + service worker) — o canal que faz o lembrete chegar
 * com o app fechado, inclusive no iPhone quando os 3 requisitos estão
 * cumpridos: iOS 16.4+, PWA instalado na Tela de Início e permissão de
 * notificações concedida. No Android funciona bem; no iOS, sem esses 3
 * requisitos, o push não chega — ver README e o cartão "Notificações no
 * iPhone" em Ajustes.
 *
 * A chave pública VAPID vem de VITE_VAPID_PUBLIC_KEY (não é segredo — a
 * privada fica só no servidor, em VAPID_PRIVATE_KEY, e nunca entra no repo).
 * A inscrição é guardada na tabela push_subscriptions do Supabase, ligada
 * ao usuário e à casa (household), para a função `remind` saber para quem
 * enviar. Sem Supabase configurado ou sem login, a inscrição fica só local
 * e o push do servidor não funciona — o app continua lembrando com o app
 * aberto (ver lib/notifications.ts).
 */
import { getSupabase, supabaseConfigured } from './supabase';
import type { DevicePerson } from './types';

/** De quem é este aparelho (Ajustes → "Este aparelho é de"). Lido do
 *  localStorage, mesma chave que o store usa — com padrão 'a' quando ainda
 *  não foi escolhido. */
const SETTINGS_KEY = 'app-casal:settings:v1';

export function readDevicePerson(): DevicePerson {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { devicePerson?: string };
      if (parsed.devicePerson === 'a' || parsed.devicePerson === 'b') return parsed.devicePerson;
    }
  } catch {
    // padrão abaixo
  }
  return 'a';
}

export type PushState = 'unsupported' | 'not-subscribed' | 'subscribed' | 'denied' | 'no-config';

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function vapidPublicKey(): string {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '';
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (!vapidPublicKey()) return 'no-config';
  const reg = await getRegistration();
  if (!reg) return 'not-subscribed';
  const sub = await reg.pushManager.getSubscription();
  return sub ? 'subscribed' : 'not-subscribed';
}

export interface PushSubscribeResult {
  ok: boolean;
  message: string;
}

/** Pede permissão, cria a inscrição de push e a guarda no Supabase. */
export async function subscribePush(): Promise<PushSubscribeResult> {
  if (!pushSupported()) {
    return { ok: false, message: 'Este navegador não suporta Web Push.' };
  }
  const vapid = vapidPublicKey();
  if (!vapid) {
    return { ok: false, message: 'Falta a chave VAPID pública (VITE_VAPID_PUBLIC_KEY). Veja o README.' };
  }
  if (Notification.permission === 'denied') {
    return {
      ok: false,
      message: 'As notificações foram negadas. Libere nas configurações do navegador/sistema e tente de novo.',
    };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, message: 'Permissão de notificações não concedida.' };
  }
  const reg = await getRegistration();
  if (!reg) return { ok: false, message: 'Service worker não está ativo. Recarregue o app e tente de novo.' };
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapid) });
  } catch (e) {
    return { ok: false, message: `Não consegui criar a inscrição de push: ${e instanceof Error ? e.message : 'erro desconhecido'}` };
  }

  const sb = getSupabase();
  if (!sb || !supabaseConfigured) {
    return {
      ok: true,
      message: 'Inscrição criada neste aparelho, mas o Supabase não está configurado — o push do servidor só funciona com sincronização ligada.',
    };
  }
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) {
    return {
      ok: true,
      message: 'Inscrição criada neste aparelho. Faça login em Ajustes para o servidor saber para quem enviar.',
    };
  }
  const json = sub.toJSON();
  const { error } = await sb.from('push_subscriptions').upsert(
    {
      user_id: auth.user.id,
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
      person: readDevicePerson(),
      user_agent: navigator.userAgent.slice(0, 255),
    },
    { onConflict: 'endpoint' },
  );
  if (error) return { ok: false, message: `Inscrição criada, mas não consegui guardá-la no servidor: ${error.message}` };
  return { ok: true, message: 'Push ativado. Os lembretes chegam mesmo com o app fechado.' };
}

/** Atualiza a pessoa da inscrição de push já existente (quando o usuário
 *  muda "Este aparelho é de" em Ajustes com o push já ativado). Sem
 *  inscrição ou sem Supabase, não faz nada. */
export async function updatePushPerson(person: DevicePerson): Promise<void> {
  const sb = getSupabase();
  if (!sb || !supabaseConfigured) return;
  const reg = await getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await sb.from('push_subscriptions').update({ person }).eq('endpoint', sub.endpoint);
}

export async function unsubscribePush(): Promise<PushSubscribeResult> {
  const reg = await getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return { ok: true, message: 'Não havia inscrição ativa.' };
  const endpoint = sub.endpoint;
  try {
    await sub.unsubscribe();
  } catch {
    // segue para remover do servidor mesmo assim
  }
  const sb = getSupabase();
  if (sb) await sb.from('push_subscriptions').delete().eq('endpoint', endpoint);
  return { ok: true, message: 'Push desativado neste aparelho.' };
}

/** Envia uma notificação de teste pelo service worker (só local, não usa
 *  o servidor). Serve para confirmar que a permissão e o app instalado
 *  estão funcionando — o botão "Testar notificação" em Ajustes usa isto. */
export async function testNotification(): Promise<PushSubscribeResult> {
  if (!('Notification' in window)) return { ok: false, message: 'Este navegador não suporta notificações.' };
  if (Notification.permission === 'denied') {
    return { ok: false, message: 'As notificações foram negadas neste aparelho.' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, message: 'Permissão não concedida.' };
  const reg = await getRegistration();
  try {
    if (reg) {
      await reg.showNotification('Nossa Agenda — teste', {
        body: 'Se você viu isto, as notificações estão funcionando neste aparelho.',
        icon: '/icon-192.png',
        tag: 'teste-nossa-agenda',
      });
    } else {
      new Notification('Nossa Agenda — teste', { body: 'Se você viu isto, as notificações estão funcionando.' });
    }
    return { ok: true, message: 'Notificação de teste enviada. Ela deve aparecer em alguns segundos.' };
  } catch (e) {
    return { ok: false, message: `Não consegui mostrar a notificação: ${e instanceof Error ? e.message : 'erro desconhecido'}` };
  }
}
