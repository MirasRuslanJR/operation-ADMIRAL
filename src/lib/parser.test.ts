import { describe, expect, it } from 'vitest';
import { parseDuration, parsePlan } from './parser';

const REF = '2026-11-24';

describe('parsePlan', () => {
  it('parses the reference format', () => {
    const r = parsePlan(
      `ПЛАН НА ДЕНЬ: 2026-11-25

ОБЯЗАТЕЛЬНЫЕ:
- [ ] (Школа) Подготовить биологию — 30 минут
- [ ] (Школа) Повторить казахский — 20 минут
- [ ] (Программирование) Решить две задачи C++

ДОПОЛНИТЕЛЬНЫЕ:
- [ ] Повторить английские слова

ПРИМЕЧАНИЕ:
Подготовиться к завтрашней контрольной.`,
      REF,
    );
    expect(r.ok).toBe(true);
    expect(r.days).toHaveLength(1);
    const d = r.days[0];
    expect(d.date).toBe('2026-11-25');
    expect(d.required.map((t) => t.title)).toEqual(['Подготовить биологию', 'Повторить казахский', 'Решить две задачи C++']);
    expect(d.required[0].category).toBe('SCHOOL');
    expect(d.required[0].estimatedMinutes).toBe(30);
    expect(d.required[2].category).toBe('PROGRAMMING');
    expect(d.required[2].estimatedMinutes).toBeUndefined();
    expect(d.optional).toHaveLength(1);
    expect(d.optional[0].category).toBe('ENGLISH');
    expect(d.note).toBe('Подготовиться к завтрашней контрольной.');
  });

  it('handles ОБЯЗАТЕЛЬНЫЕ: НЕТ', () => {
    const r = parsePlan(
      `ПЛАН НА ДЕНЬ: 2026-11-25

ОБЯЗАТЕЛЬНЫЕ: НЕТ

ДОПОЛНИТЕЛЬНЫЕ:
- [ ] Поработать над проектом`,
      REF,
    );
    expect(r.ok).toBe(true);
    expect(r.days[0].explicitNoRequired).toBe(true);
    expect(r.days[0].required).toHaveLength(0);
    expect(r.days[0].optional[0].category).toBe('PROJECTS');
  });

  it('supports markdown, several days and other date formats', () => {
    const r = parsePlan(
      `**ПЛАН НА ДЕНЬ: 25.11.2026**
**ОБЯЗАТЕЛЬНЫЕ:**
1. [x] (English) Vocabulary — 1 час 15 мин
2. [!!!] (Школа) СОР по алгебре

### ПЛАН НА ДЕНЬ: 26 ноября
ОБЯЗАТЕЛЬНЫЕ:
- 18:00 — (Здоровье) Прогулка (40 мин)`,
      REF,
    );
    expect(r.ok).toBe(true);
    expect(r.days.map((d) => d.date)).toEqual(['2026-11-25', '2026-11-26']);
    const [a, b] = r.days[0].required;
    expect(a.checked).toBe(true);
    expect(a.estimatedMinutes).toBe(75);
    expect(a.category).toBe('ENGLISH');
    expect(b.priority).toBe('CRITICAL');
    const w = r.days[1].required[0];
    expect(w.time).toBe('18:00');
    expect(w.estimatedMinutes).toBe(40);
    expect(w.category).toBe('HEALTH');
    expect(w.title).toBe('Прогулка');
  });

  it('reports missing date and bad format', () => {
    expect(parsePlan('ОБЯЗАТЕЛЬНЫЕ:\n- [ ] Задача', REF).ok).toBe(false);
    expect(parsePlan('ОБЯЗАТЕЛЬНЫЕ:\n- [ ] Задача', REF, '2026-11-30').days[0].date).toBe('2026-11-30');
    expect(parsePlan('просто какой-то текст', REF).ok).toBe(false);
    expect(parsePlan('ПЛАН НА ДЕНЬ: 2026-13-45\nОБЯЗАТЕЛЬНЫЕ:\n- x', REF).ok).toBe(false);
    expect(parsePlan('', REF).ok).toBe(false);
  });

  it('removes duplicates inside a plan', () => {
    const r = parsePlan('ПЛАН НА ДЕНЬ: 2026-11-25\nОБЯЗАТЕЛЬНЫЕ:\n- [ ] Биология\n- [ ] биология', REF);
    expect(r.days[0].required).toHaveLength(1);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});

describe('parseDuration', () => {
  it('parses durations', () => {
    expect(parseDuration('30 минут')).toBe(30);
    expect(parseDuration('1,5 часа')).toBe(90);
    expect(parseDuration('2 ч')).toBe(120);
    expect(parseDuration('1 ч 30 мин')).toBe(90);
    expect(parseDuration('просто')).toBeNull();
  });
});
