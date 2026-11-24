import { addDays, differenceInCalendarDays, format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, addMonths } from 'date-fns';
import { ru } from 'date-fns/locale';
import type { DateKey, DateTimeKey } from './types';

export const DEFAULT_TZ = 'Asia/Aqtobe';

let activeTz = DEFAULT_TZ;
export function setActiveTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    activeTz = tz;
  } catch {
    activeTz = DEFAULT_TZ;
  }
}
export function getActiveTimezone() {
  return activeTz;
}

export interface NowParts {
  date: DateKey;
  time: string; // HH:mm
  seconds: number;
  dateTime: DateTimeKey;
  weekday: number; // 0 = вс
  hour: number;
  minute: number;
  epoch: number;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** Wall-clock parts of an instant in the configured zone */
export function nowParts(at: number = Date.now(), tz: string = activeTz): NowParts {
  const parts = partsFormatter(tz).formatToParts(new Date(at));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  const hh = get('hour') === '24' ? '00' : get('hour');
  const mm = get('minute');
  const ss = get('second');
  const date = `${y}-${m}-${d}`;
  const time = `${hh}:${mm}`;
  return {
    date,
    time,
    seconds: Number(ss),
    dateTime: `${date}T${time}`,
    weekday: parseKey(date).getDay(),
    hour: Number(hh),
    minute: Number(mm),
    epoch: at,
  };
}

export function todayKey(): DateKey {
  return nowParts().date;
}

export function nowKey(): DateTimeKey {
  return nowParts().dateTime;
}

/** Parse "yyyy-MM-dd" to a local Date at midnight (for calendar arithmetic only) */
export function parseKey(key: DateKey): Date {
  const [y, m, d] = key.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toKey(d: Date): DateKey {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysKey(key: DateKey, n: number): DateKey {
  return toKey(addDays(parseKey(key), n));
}

export function addMonthsKey(key: DateKey, n: number): DateKey {
  return toKey(addMonths(parseKey(key), n));
}

export function diffDays(a: DateKey, b: DateKey): number {
  return differenceInCalendarDays(parseKey(a), parseKey(b));
}

export function weekStartKey(key: DateKey, weekStartsOn: 0 | 1 = 1): DateKey {
  return toKey(startOfWeek(parseKey(key), { weekStartsOn }));
}

export function weekEndKey(key: DateKey, weekStartsOn: 0 | 1 = 1): DateKey {
  return toKey(endOfWeek(parseKey(key), { weekStartsOn }));
}

export function monthStartKey(key: DateKey): DateKey {
  return toKey(startOfMonth(parseKey(key)));
}

export function monthEndKey(key: DateKey): DateKey {
  return toKey(endOfMonth(parseKey(key)));
}

export function rangeKeys(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  let cur = from;
  let guard = 0;
  while (cur <= to && guard < 2000) {
    out.push(cur);
    cur = addDaysKey(cur, 1);
    guard++;
  }
  return out;
}

export function fmtDate(key: DateKey | undefined, pattern = 'd MMMM yyyy'): string {
  if (!key) return '—';
  return format(parseKey(key), pattern, { locale: ru });
}

export function fmtWeekday(key: DateKey): string {
  const s = format(parseKey(key), 'EEEE', { locale: ru });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fmtShort(key: DateKey): string {
  return format(parseKey(key), 'd MMM', { locale: ru }).replace('.', '');
}

export function fmtDeadline(dt: DateTimeKey | undefined, timeFormat: '24h' | '12h' = '24h'): string {
  if (!dt) return '—';
  const [d, t] = dt.split('T');
  return `${fmtShort(d)}${t ? ', ' + fmtTime(t, timeFormat) : ''}`;
}

export function fmtTime(t: string, timeFormat: '24h' | '12h' = '24h'): string {
  if (timeFormat === '24h') return t;
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function fmtMinutes(min: number | undefined | null): string {
  if (min == null || !isFinite(min)) return '—';
  const m = Math.round(min);
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} ч ${r} мин` : `${h} ч`;
}

export function fmtDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Склонение: plural(5, ['задача','задачи','задач']) */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export function isoNow(): string {
  return new Date().toISOString();
}

/** ISO timestamp → wall-clock "d MMM, HH:mm" in configured zone */
export function fmtIso(iso: string | undefined, withTime = true): string {
  if (!iso) return '—';
  const p = nowParts(new Date(iso).getTime());
  return withTime ? `${fmtShort(p.date)}, ${p.time}` : fmtShort(p.date);
}

export function isoToDateKey(iso: string): DateKey {
  return nowParts(new Date(iso).getTime()).date;
}
