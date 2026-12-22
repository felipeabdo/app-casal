/**
 * Notificações locais no PWA — com honestidade sobre os limites.
 *
 * O que funciona:
 * - Android (Chrome, app instalado): a Notification API funciona bem e o
 *   service worker pode mostrar notificações mesmo com o app fechado, desde
 *   que a permissão tenha sido concedida.
 * - Desktop: igual ao Android.
 *
 * O que NÃO funciona (limite da plataforma, não do app):
 * - iOS (Safari/PWA): não há push em background confiável nem agendamento de
 *   notificações com o app fechado. As notificações só aparecem de forma
 *   confiável com o app aberto. O iOS também não tem alarme em tela cheia
 *   nem som em loop — o "alarme insistente" do app Android original não tem
 *   equivalente aqui. Por isso o app-casal usa lembretes com soneca
 *   ("me dê mais N minutos") em vez de cobrança insistente.
 *
 * Implementação: o App verifica a cada 30 s (com o app aberto) quais tarefas
 * com lembrete estão vencendo dentro da antecedência configurada e mostra
 * uma notificação local, uma vez por tarefa. A soneca apenas adia a hora da
 * tarefa — simples, previsível e igual nos dois sistemas.
 */
import type { DevicePerson, Task } from './types';
import { isTaskForDevice } from './types';
import { todayStr } from './dates';

export type NotificationPermission = 'default' | 'granted' | 'denied';

export function notificationSupport(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notificationPermission(): NotificationPermission {
  if (!notificationSupport()) return 'denied';
  return Notification.permission as NotificationPermission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!notificationSupport()) return 'denied';
  try {
    const r = await Notification.requestPermission();
    return r as NotificationPermission;
  } catch {
    return 'denied';
  }
}

const shown = new Set<string>();

export function notifyTask(task: Task): void {
  if (!notificationSupport() || Notification.permission !== 'granted') return;
  const key = `${task.id}@${task.date}:${task.minuteOfDay}`;
  if (shown.has(key)) return;
  shown.add(key);
  try {
    const n = new Notification(task.important ? `★ ${task.title}` : task.title, {
      body: task.location ? `Hoje · ${task.location}` : 'Lembrete da Nossa Agenda',
      tag: task.id,
      silent: false,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Alguns navegadores só permitem notificação via service worker; o
    // lembrete em tela (banner "Agora") continua funcionando.
  }
}

/** Tarefas que devem avisar agora: com lembrete, não feitas, de hoje, com
 *  hora marcada, dentro da janela de antecedência — e só as deste aparelho:
 *  tarefas "nós dois" ou da pessoa dona deste aparelho. A tarefa da outra
 *  pessoa não apita aqui (o push dela chega no aparelho dela). */
export function dueTasks(tasks: Task[], leadMinutes: number, devicePerson: DevicePerson): Task[] {
  const now = new Date();
  const today = todayStr();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return tasks.filter((t) => {
    if (!t.remind || t.done || t.date !== today || t.minuteOfDay < 0) return false;
    if (!isTaskForDevice(t.owner, devicePerson)) return false;
    const diff = t.minuteOfDay - nowMin;
    return diff <= leadMinutes && diff >= -120;
  });
}
