import { beforeEach, describe, expect, it } from 'vitest';
import { useStore, snapshotData } from './useStore';
import { parsePlan } from '../lib/parser';
import { buildBackup, emptyData, parseBackup } from '../lib/data';

const PLAN = `ПЛАН НА ДЕНЬ: 2026-11-25
ОБЯЗАТЕЛЬНЫЕ:
- [ ] (Школа) Биология — 30 минут
- [ ] (Программирование) Две задачи C++
ДОПОЛНИТЕЛЬНЫЕ:
- [ ] Английские слова`;

describe('store import', () => {
  beforeEach(() => {
    useStore.setState({ ...emptyData() });
  });

  it('imports, skips duplicates, never auto-creates tasks', () => {
    const s = useStore.getState();
    expect(s.tasks).toHaveLength(0);
    const days = parsePlan(PLAN, '2026-11-24').days;
    const a = s.applyImport(days, 'MERGE', PLAN);
    expect(a.created).toBe(3);
    const b = useStore.getState().applyImport(days, 'MERGE', PLAN);
    expect(b.created).toBe(0);
    expect(b.skipped).toBe(3);
    const t = useStore.getState().tasks;
    expect(t.filter((x) => x.required)).toHaveLength(2);
    expect(t.every((x) => x.source === 'CHATGPT_IMPORT')).toBe(true);
  });

  it('replace keeps completed tasks and undo restores', () => {
    const days = parsePlan(PLAN, '2026-11-24').days;
    useStore.getState().applyImport(days, 'MERGE', PLAN);
    const bio = useStore.getState().tasks.find((t) => t.title === 'Биология')!;
    useStore.getState().setStatus(bio.id, 'COMPLETED');
    const next = parsePlan('ПЛАН НА ДЕНЬ: 2026-11-25\nОБЯЗАТЕЛЬНЫЕ:\n- [ ] История Казахстана', '2026-11-24').days;
    const out = useStore.getState().applyImport(next, 'REPLACE', '');
    expect(out.replaced).toBe(2);
    let titles = useStore.getState().tasks.map((t) => t.title).sort();
    expect(titles).toEqual(['Биология', 'История Казахстана']);
    expect(useStore.getState().undoImport(out.record.id)).toBe(true);
    titles = useStore.getState().tasks.map((t) => t.title).sort();
    expect(titles).toEqual(['Английские слова', 'Биология', 'Две задачи C++']);
  });

  it('postpone records history and count', () => {
    const t = useStore.getState().addTask({ title: 'X', date: '2026-11-24', kind: 'REQUIRED' });
    useStore.getState().postponeTask(t.id, '2026-11-26', 'не успел');
    const u = useStore.getState().tasks[0];
    expect(u.date).toBe('2026-11-26');
    expect(u.status).toBe('POSTPONED');
    expect(u.postponeCount).toBe(1);
    expect(u.history.some((h) => h.type === 'DATE' && h.from === '2026-11-24' && h.to === '2026-11-26' && h.comment === 'не успел')).toBe(true);
  });

  it('backup round-trips', () => {
    useStore.getState().addTask({ title: 'Backup me', date: '2026-11-24' });
    const json = JSON.stringify(buildBackup(snapshotData()));
    const restored = parseBackup(json);
    expect(restored.tasks[0].title).toBe('Backup me');
    expect(() => parseBackup('{"foo":1}')).toThrow();
    expect(() => parseBackup('not json')).toThrow();
  });
});
