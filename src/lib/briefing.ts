import type { AppSettings } from './types';
import { diffDays, nowParts } from './time';

const LOCATION: Record<string, string> = {
  'Asia/Aqtobe': 'Актобе, Казахстан',
  'Asia/Almaty': 'Алматы, Казахстан',
  'Asia/Oral': 'Уральск, Казахстан',
  'Asia/Qyzylorda': 'Кызылорда, Казахстан',
  'Asia/Tashkent': 'Ташкент, Узбекистан',
  'Europe/Moscow': 'Москва',
  'Europe/London': 'Лондон',
  UTC: 'UTC',
};

export function dayNumber(s: AppSettings, date = nowParts().date) {
  return Math.max(1, diffDays(date, s.operationStart) + 1);
}

/** Строки брифинга в духе интро миссии: день и время, позывной, подразделение, место */
export function briefingLines(s: AppSettings): string[] {
  const n = nowParts();
  const sec = String(n.seconds).padStart(2, '0');
  return [
    `День ${String(dayNumber(s)).padStart(3, '0')}, ${n.time}:${sec}`,
    `«${(s.callsign || 'Адмирал').trim()}»`,
    s.projectName,
    LOCATION[s.timezone] ?? s.timezone,
  ];
}
