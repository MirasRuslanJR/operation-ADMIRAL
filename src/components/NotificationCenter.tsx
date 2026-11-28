import { useEffect } from 'react';
import { useStore } from '../store/useStore';
import { useMinute } from '../hooks';
import { notify } from '../lib/notify';
import { addDaysKey, weekEndKey, weekStartKey } from '../lib/time';
import { isOpen } from '../lib/stats';
import { EVENT_META } from '../lib/meta';
import { useSync } from '../sync/status';

/** Минутный планировщик локальных напоминаний. Каждое напоминание показывается один раз. */
export function NotificationCenter() {
  const now = useMinute();
  const hydrated = useStore((s) => s.hydrated);
  const ready = useSync((s) => s.ready);

  // Шаблоны задач, которые пользователь сам включил — создаются только на текущий день
  // и только после загрузки данных из облака (чтобы не создать дубликаты)
  useEffect(() => {
    if (!hydrated || !ready) return;
    useStore.getState().runTemplates(now.date);
  }, [hydrated, ready, now.date]);

  useEffect(() => {
    if (!hydrated) return;
    const s = useStore.getState();
    const prefs = s.settings.notifications;
    if (!prefs.enabled) return;
    const once = (key: string, fn: () => void) => {
      if (useStore.getState().notified[key]) return;
      useStore.getState().markNotified(key);
      fn();
    };
    const minutesUntil = (date: string, time: string) => {
      const a = new Date(`${date}T${time}:00`).getTime();
      const b = new Date(`${now.date}T${now.time}:00`).getTime();
      return Math.round((a - b) / 60000);
    };

    if (prefs.deadlines) {
      for (const t of s.tasks) {
        if (!t.deadline || !isOpen(t)) continue;
        const [d, tm = '23:59'] = t.deadline.split('T');
        const m = minutesUntil(d, tm);
        if (m >= 0 && m <= 120) once(`dl2:${t.id}:${t.deadline}`, () => notify('Дедлайн через ' + (m < 60 ? `${m} мин` : '≤ 2 ч'), t.title, 'warning'));
        else if (m > 120 && m <= 24 * 60) once(`dl24:${t.id}:${t.deadline}`, () => notify('Дедлайн в ближайшие 24 часа', t.title, 'info'));
      }
    }

    if (prefs.sessions) {
      for (const t of s.tasks) {
        if (!t.time || t.date !== now.date || !isOpen(t)) continue;
        const m = minutesUntil(t.date, t.time);
        if (m >= 0 && m <= 10) once(`ses:${t.id}:${t.date}:${t.time}`, () => notify(`Начало в ${t.time}`, t.title, 'info'));
      }
      for (const h of s.habits) {
        if (h.paused || !h.reminderTime || h.log[now.date]) continue;
        const m = minutesUntil(now.date, h.reminderTime);
        if (m <= 0 && m >= -15) once(`hab:${h.id}:${now.date}`, () => notify('Привычка', h.name, 'info'));
      }
    }

    if (prefs.unfinished && now.hour >= 19) {
      const left = s.tasks.filter((t) => t.date === now.date && t.kind === 'REQUIRED' && isOpen(t)).length;
      if (left > 0) once(`unf:${now.date}`, () => notify('Незавершённые обязательные задачи', `Осталось: ${left}. Завершите или перенесите с новой датой.`, 'warning'));
    }

    if (prefs.weeklyReview) {
      const ws = weekStartKey(now.date, s.settings.weekStartsOn);
      const we = weekEndKey(now.date, s.settings.weekStartsOn);
      const hasPlan = s.tasks.some((t) => t.date >= ws && t.date <= we);
      if (now.date === we && now.hour >= 17 && hasPlan && !s.weeklyReviews.some((r) => r.weekStart === ws)) {
        once(`wr:${ws}`, () => notify('Время еженедельного анализа', 'Заполните обзор недели в разделе REVIEW.', 'info'));
      }
    }

    if (prefs.events) {
      for (const e of s.events) {
        if (e.done) continue;
        if (e.date === now.date && e.time) {
          const m = minutesUntil(e.date, e.time);
          if (m >= 0 && m <= 60) once(`ev1h:${e.id}`, () => notify(`${EVENT_META[e.type].ru} скоро начнётся`, `${e.title} — ${e.time}`, 'warning'));
        }
        if (e.date === addDaysKey(now.date, 1) && now.hour >= 18 && e.type !== 'EVENT') {
          once(`evtm:${e.id}`, () => notify(`Завтра: ${EVENT_META[e.type].ru}`, e.title, 'info'));
        }
      }
    }
  }, [hydrated, now.dateTime, now.date, now.time, now.hour]);

  return null;
}
