import { useStore } from '../store/useStore';
import { toast, type ToastTone } from '../store/ui';

/** Внутреннее уведомление + системное (если разрешено пользователем) */
export function notify(title: string, body?: string, tone: ToastTone = 'info') {
  toast({ title, body, tone, duration: 7000 });
  const prefs = useStore.getState().settings.notifications;
  if (!prefs.enabled || !prefs.browser) return;
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      new Notification(title, { body, icon: './favicon.svg', tag: title });
    }
  } catch {
    /* ignore */
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}
