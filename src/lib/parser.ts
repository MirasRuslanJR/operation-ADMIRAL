import type { DateKey, TaskCategory, TaskPriority } from './types';
import { parseKey, toKey } from './time';

// ─────────────────────────────────────────────────────────────
// Парсер планов из ChatGPT.
//
// ПЛАН НА ДЕНЬ: 2026-11-25
//
// ОБЯЗАТЕЛЬНЫЕ:
// - [ ] (Школа) Подготовить биологию — 30 минут
//
// ДОПОЛНИТЕЛЬНЫЕ:
// - [ ] Повторить английские слова
//
// ПРИМЕЧАНИЕ:
// Подготовиться к завтрашней контрольной.
//
// Несколько блоков «ПЛАН НА ДЕНЬ» в одном тексте = план на несколько дней.
// ─────────────────────────────────────────────────────────────

export interface ParsedTask {
  title: string;
  category: TaskCategory;
  categoryExplicit: boolean;
  estimatedMinutes?: number;
  priority: TaskPriority;
  kind: 'REQUIRED' | 'OPTIONAL';
  checked: boolean;
  time?: string;
  line: number;
}

export interface ParsedDay {
  date: DateKey;
  required: ParsedTask[];
  optional: ParsedTask[];
  explicitNoRequired: boolean;
  explicitNoOptional: boolean;
  note?: string;
}

export interface ParseResult {
  ok: boolean;
  days: ParsedDay[];
  errors: string[];
  warnings: string[];
}

const MONTHS: Record<string, number> = {
  январ: 1, феврал: 2, март: 3, апрел: 4, ма: 5, июн: 6, июл: 7, август: 8, сентябр: 9, октябр: 10, ноябр: 11, декабр: 12,
};

function validDate(y: number, m: number, d: number): DateKey | null {
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return toKey(dt);
}

/** Год для даты без года: ближайший к опорной дате */
function inferYear(m: number, d: number, ref: DateKey): number {
  const refDate = parseKey(ref);
  const y = refDate.getFullYear();
  const candidates = [y - 1, y, y + 1];
  let best = y;
  let bestDiff = Infinity;
  for (const cy of candidates) {
    const diff = Math.abs(new Date(cy, m - 1, d).getTime() - refDate.getTime());
    if (diff < bestDiff) {
      bestDiff = diff;
      best = cy;
    }
  }
  return best;
}

export function parseDateText(raw: string, ref: DateKey): DateKey | null {
  const s = raw.trim().toLowerCase();
  let m = s.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) return validDate(+m[3], +m[2], +m[1]);
  m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2})\b/);
  if (m) return validDate(2000 + +m[3], +m[2], +m[1]);
  m = s.match(/(\d{1,2})\s+([а-яё]+)(?:\s+(\d{4}))?/);
  if (m) {
    const word = m[2];
    const key = Object.keys(MONTHS)
      .sort((a, b) => b.length - a.length)
      .find((k) => word.startsWith(k));
    if (key) {
      const month = MONTHS[key];
      const year = m[3] ? +m[3] : inferYear(month, +m[1], ref);
      return validDate(year, month, +m[1]);
    }
  }
  m = s.match(/^(\d{1,2})[./](\d{1,2})\b/);
  if (m) return validDate(inferYear(+m[2], +m[1], ref), +m[2], +m[1]);
  return null;
}

const CATEGORY_WORDS: [TaskCategory, RegExp][] = [
  ['SCHOOL', /(школ|урок|учёб|учеб|биолог|хими|физик|алгебр|геометр|математ|истори|казах|русск|литерат|географ|информатик|сор\b|соч\b|контрольн|домашн|дз\b|мэск|ент\b|экзамен)/i],
  ['PROGRAMMING', /(программ|c\+\+|с\+\+|cpp|codeforces|кодфорс|олимпиад|алгоритм|acm|leetcode|atcoder|задач[иу]?\s+на\s+код|competitive|cp\b)/i],
  ['ENGLISH', /(англ|english|ielts|sat\b|toefl|слова|vocab|грамматик)/i],
  ['PROJECTS', /(проект|project|хакатон|hackathon|портфолио|разработ|сайт|приложени|github)/i],
  ['HEALTH', /(здоров|спорт|трениров|зарядк|прогулк|бег\b|сон\b|сна\b|врач|health|физкульт|растяжк)/i],
  ['PERSONAL', /(личн|развити|самооцен|уверен|дисциплин|рефлекс|чтени|книг|дневник|медитац|personal)/i],
];

export function inferCategory(text: string): TaskCategory {
  for (const [cat, re] of CATEGORY_WORDS) if (re.test(text)) return cat;
  return 'OTHER';
}

const EXPLICIT_CATEGORY: [TaskCategory, RegExp][] = [
  ['SCHOOL', /^(школа|учёба|учеба|school|урок)/i],
  ['PROGRAMMING', /^(программирование|прог|cp|c\+\+|с\+\+|codeforces|олимпиад|competitive|programming|алгоритм)/i],
  ['ENGLISH', /^(английский|англ|english|ielts|sat)/i],
  ['PROJECTS', /^(проект|projects?|хакатон|разработка)/i],
  ['HEALTH', /^(здоровье|спорт|health|сон|физ)/i],
  ['PERSONAL', /^(личное|личн|развитие|personal|саморазвитие|уверенность)/i],
  ['OTHER', /^(другое|прочее|other)/i],
];

function explicitCategory(label: string): TaskCategory | null {
  const l = label.trim();
  for (const [cat, re] of EXPLICIT_CATEGORY) if (re.test(l)) return cat;
  return null;
}

/** "30 минут", "1 час", "1,5 ч", "1 ч 30 мин", "90m", "2h" → минуты */
export function parseDuration(raw: string): number | null {
  const s = raw.toLowerCase().replace(',', '.').trim();
  let total = 0;
  let matched = false;
  const h = s.match(/(\d+(?:\.\d+)?)\s*(?:часа|часов|час|ч\.?|h|hr|hrs|hours?)(?![a-zа-я])/);
  if (h) {
    total += parseFloat(h[1]) * 60;
    matched = true;
  }
  const m = s.match(/(\d+)\s*(?:минуты|минут|минута|мин\.?|m|min|mins|minutes?)(?![a-zа-я])/);
  if (m) {
    total += parseInt(m[1], 10);
    matched = true;
  }
  if (!matched) return null;
  const v = Math.round(total);
  return v > 0 && v <= 24 * 60 ? v : null;
}

const DURATION_TAIL = /\s*(?:[—–-]|:|,)\s*(?:~|≈|около\s+)?(\d+(?:[.,]\d+)?\s*(?:часа|часов|час|ч\.?|h|минуты|минут|минута|мин\.?|min)(?:\s*\d+\s*(?:минуты|минут|минута|мин\.?|min))?)\s*\.?$/i;
const DURATION_PARENS = /\s*\((?:~|≈)?\s*(\d+(?:[.,]\d+)?\s*(?:часа|часов|час|ч\.?|h|минуты|минут|минута|мин\.?|min)(?:\s*\d+\s*(?:минуты|минут|минута|мин\.?|min))?)\s*\)\s*\.?$/i;

function parseTaskText(text: string, kind: 'REQUIRED' | 'OPTIONAL', line: number, checked: boolean): ParsedTask | null {
  let t = text.trim();
  let category: TaskCategory | null = null;
  let priority: TaskPriority = kind === 'REQUIRED' ? 'HIGH' : 'NORMAL';
  let estimatedMinutes: number | undefined;
  let time: string | undefined;

  // Приоритет: [!!!] / [!!] / [!] или слова
  const prio = t.match(/\[(!{1,3}|critical|high|low|критично|важно|низкий)\]\s*/i);
  if (prio) {
    const p = prio[1].toLowerCase();
    if (p === '!!!' || p === 'critical' || p === 'критично') priority = 'CRITICAL';
    else if (p === '!!' || p === '!' || p === 'high' || p === 'важно') priority = 'HIGH';
    else if (p === 'low' || p === 'низкий') priority = 'LOW';
    t = t.replace(prio[0], '').trim();
  }

  // Время в начале: "18:00 — ..." или "18:00 ..."
  const tm = t.match(/^([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:[—–-]\s*)?/);
  if (tm) {
    time = `${tm[1].padStart(2, '0')}:${tm[2]}`;
    t = t.slice(tm[0].length).trim();
  } else {
    const at = t.match(/\s+в\s+([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (at) {
      time = `${at[1].padStart(2, '0')}:${at[2]}`;
      t = t.replace(at[0], '').trim();
    }
  }

  // Категория в скобках в начале: (Школа) ...
  const cat = t.match(/^[([]([^)\]]{1,40})[)\]]\s*[:\-—–]?\s*/);
  if (cat) {
    const c = explicitCategory(cat[1]);
    if (c) {
      category = c;
      t = t.slice(cat[0].length).trim();
    }
  }
  // Формат "Школа: задача"
  if (!category) {
    const colon = t.match(/^([А-Яа-яЁёA-Za-z+ ]{2,20}):\s+/);
    if (colon) {
      const c = explicitCategory(colon[1]);
      if (c) {
        category = c;
        t = t.slice(colon[0].length).trim();
      }
    }
  }

  // Длительность в конце
  const dm = t.match(DURATION_TAIL) || t.match(DURATION_PARENS);
  if (dm) {
    const d = parseDuration(dm[1]);
    if (d) {
      estimatedMinutes = d;
      t = t.slice(0, t.length - dm[0].length).trim();
    }
  }

  t = t.replace(/\s*[—–-]\s*$/, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;

  return {
    title: t,
    category: category ?? inferCategory(t),
    categoryExplicit: !!category,
    estimatedMinutes,
    priority,
    kind,
    checked,
    time,
    line,
  };
}

function cleanLine(raw: string): string {
  return raw
    .replace(/ /g, ' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/^#{1,6}\s*/, '')
    .replace(/^>\s*/, '')
    .trimEnd();
}

const HEADER_RE = /^\s*(?:план\s+на\s+(?:день|дату)|план|день|дата)\s*[:\-—–]\s*(.+)$/i;
const DATE_ONLY_RE = /^\s*(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\.\d{1,2}\.\d{2,4})\s*(?:\([^)]*\))?\s*[:\-—–]?\s*(?:[а-яё]+)?\s*:?\s*$/i;
const SECTION_RE = /^\s*(обязательные|обязательно|обязательные\s+задачи|дополнительные|дополнительно|дополнительные\s+задачи|опционально|примечание|примечания|заметка|заметки|комментарий)\s*(?:задачи)?\s*:?\s*(.*)$/i;
const TASK_RE = /^\s*(?:[-*•–—]|\d+[.)])?\s*(?:\[\s*([xхXХ✓✔]?)\s*\])?\s*(.*)$/;
const NONE_RE = /^(нет|отсутствуют|none|—|-|не\s+запланировано)\.?$/i;

export function parsePlan(input: string, ref: DateKey, fallbackDate?: DateKey): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const days: ParsedDay[] = [];
  const text = (input || '').replace(/\r\n?/g, '\n');

  if (!text.trim()) {
    return { ok: false, days, errors: ['Текст плана пуст. Вставьте план из ChatGPT.'], warnings };
  }

  let current: ParsedDay | null = null;
  let section: 'REQUIRED' | 'OPTIONAL' | 'NOTE' | null = null;
  let sawSection = false;
  const noteLines: Map<ParsedDay, string[]> = new Map();
  let orphanLines = 0;

  const startDay = (date: DateKey) => {
    const existing = days.find((d) => d.date === date);
    if (existing) {
      warnings.push(`Дата ${date} указана в тексте несколько раз — задачи объединены.`);
      current = existing;
    } else {
      current = { date, required: [], optional: [], explicitNoRequired: false, explicitNoOptional: false };
      days.push(current);
      noteLines.set(current, []);
    }
    section = null;
  };

  const lines = text.split('\n');
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const line = cleanLine(rawLine);
    if (!line.trim()) return;
    if (/^\s*[-=_*]{3,}\s*$/.test(line)) return; // разделители

    const header = line.match(HEADER_RE);
    if (header) {
      const date = parseDateText(header[1], ref);
      if (date) {
        startDay(date);
        return;
      }
      if (/план/i.test(line)) {
        errors.push(`Строка ${lineNo}: не удалось распознать дату «${header[1].trim()}». Используйте формат ГГГГ-ММ-ДД, например 2026-11-25.`);
        current = null;
        section = null;
        return;
      }
    }
    const dateOnly = line.match(DATE_ONLY_RE);
    if (dateOnly) {
      const date = parseDateText(dateOnly[1], ref);
      if (date) {
        startDay(date);
        return;
      }
    }

    const sec = line.match(SECTION_RE);
    if (sec) {
      sawSection = true;
      const name = sec[1].toLowerCase();
      const rest = sec[2].trim();
      if (!current) {
        if (fallbackDate) startDay(fallbackDate);
        else {
          if (!errors.some((e) => e.startsWith('Не найдена дата'))) {
            errors.push('Не найдена дата плана. Первая строка должна быть вида «ПЛАН НА ДЕНЬ: 2026-11-25» — или выберите дату вручную.');
          }
          return;
        }
      }
      const day = current as unknown as ParsedDay;
      if (name.startsWith('обязател')) {
        section = 'REQUIRED';
        if (rest && NONE_RE.test(rest)) {
          day.explicitNoRequired = true;
          section = null;
        } else if (rest) {
          const t = parseTaskText(rest, 'REQUIRED', lineNo, false);
          if (t) day.required.push(t);
        }
      } else if (name.startsWith('дополнит') || name.startsWith('опцион')) {
        section = 'OPTIONAL';
        if (rest && NONE_RE.test(rest)) {
          day.explicitNoOptional = true;
          section = null;
        } else if (rest) {
          const t = parseTaskText(rest, 'OPTIONAL', lineNo, false);
          if (t) day.optional.push(t);
        }
      } else {
        section = 'NOTE';
        if (rest) noteLines.get(day)!.push(rest);
      }
      return;
    }

    if (!current || !section) {
      orphanLines++;
      return;
    }

    const day = current as ParsedDay;
    if (section === 'NOTE') {
      noteLines.get(day)!.push(line.trim().replace(/^[-*•]\s*/, ''));
      return;
    }

    const tm = line.match(TASK_RE);
    if (!tm) return;
    const body = tm[2].trim();
    if (!body) return;
    if (NONE_RE.test(body)) {
      if (section === 'REQUIRED' && day.required.length === 0) day.explicitNoRequired = true;
      if (section === 'OPTIONAL' && day.optional.length === 0) day.explicitNoOptional = true;
      return;
    }
    const checked = !!tm[1];
    const task = parseTaskText(body, section, lineNo, checked);
    if (!task) return;
    if (section === 'REQUIRED') day.required.push(task);
    else day.optional.push(task);
  });

  for (const d of days) {
    const notes = noteLines.get(d) ?? [];
    if (notes.length) d.note = notes.join('\n').trim();
    if (d.explicitNoRequired && d.required.length > 0) {
      warnings.push(`${d.date}: указано «ОБЯЗАТЕЛЬНЫЕ: НЕТ», но найдены обязательные задачи — они будут импортированы.`);
      d.explicitNoRequired = false;
    }
    // Дубликаты внутри одного плана
    const seen = new Set<string>();
    for (const list of [d.required, d.optional]) {
      const kept = list.filter((t) => {
        const key = normalizeTitle(t.title);
        if (seen.has(key)) {
          warnings.push(`${d.date}: задача «${t.title}» повторяется в плане — дубликат пропущен.`);
          return false;
        }
        seen.add(key);
        return true;
      });
      list.splice(0, list.length, ...kept);
    }
  }

  if (!days.length && !errors.length) {
    if (!sawSection) {
      errors.push('Формат не распознан. Ожидаются строки «ПЛАН НА ДЕНЬ: ГГГГ-ММ-ДД», «ОБЯЗАТЕЛЬНЫЕ:» и «ДОПОЛНИТЕЛЬНЫЕ:».');
    } else {
      errors.push('Не найдена дата плана.');
    }
  }
  for (const d of days) {
    if (!d.required.length && !d.optional.length && !d.explicitNoRequired && !d.note) {
      warnings.push(`${d.date}: в плане нет задач.`);
    }
  }
  if (orphanLines > 0 && days.length) {
    warnings.push(`${orphanLines} ${orphanLines === 1 ? 'строка вне разделов пропущена' : 'строк вне разделов пропущено'}.`);
  }

  return { ok: errors.length === 0 && days.length > 0, days, errors, warnings };
}

export function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
}

export const CHATGPT_PROMPT = `Составь мой план строго в этом формате, без лишнего текста до и после:

ПЛАН НА ДЕНЬ: ГГГГ-ММ-ДД

ОБЯЗАТЕЛЬНЫЕ:
- [ ] (Категория) Задача — N минут

ДОПОЛНИТЕЛЬНЫЕ:
- [ ] (Категория) Задача — N минут

ПРИМЕЧАНИЕ:
Короткое примечание.

Правила:
• Категории: Школа, Программирование, Английский, Проекты, Здоровье, Личное, Другое.
• Если обязательных задач нет — напиши «ОБЯЗАТЕЛЬНЫЕ: НЕТ».
• Для плана на несколько дней повтори блок «ПЛАН НА ДЕНЬ» для каждой даты.
• Приоритет можно отметить в начале задачи: [!!!] критический, [!] высокий.`;
