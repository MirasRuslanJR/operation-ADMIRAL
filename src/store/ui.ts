import { create } from 'zustand';
import type { CalendarEvent, Task } from '../lib/types';
import { uid } from '../lib/uid';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone: ToastTone;
  action?: { label: string; run: () => void };
  duration: number;
}

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Требовать ввести слово для подтверждения */
  typeToConfirm?: string;
}

interface ConfirmState extends ConfirmOptions {
  resolve: (v: boolean) => void;
}

interface EditorState {
  task?: Task;
  defaults?: Partial<Task>;
}

interface UIStore {
  toasts: Toast[];
  pushToast: (t: Omit<Toast, 'id' | 'duration' | 'tone'> & { tone?: ToastTone; duration?: number }) => string;
  dismissToast: (id: string) => void;

  confirm: ConfirmState | null;
  askConfirm: (o: ConfirmOptions) => Promise<boolean>;
  closeConfirm: (v: boolean) => void;

  taskDetailId: string | null;
  openTask: (id: string) => void;
  closeTask: () => void;

  editor: EditorState | null;
  openEditor: (e?: EditorState) => void;
  closeEditor: () => void;

  eventEditor: { event?: CalendarEvent; date?: string } | null;
  openEventEditor: (e?: { event?: CalendarEvent; date?: string }) => void;
  closeEventEditor: () => void;

  focusOpen: boolean;
  focusPreset: { taskId?: string } | null;
  openFocus: (preset?: { taskId?: string }) => void;
  closeFocus: () => void;

  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
}

export const useUI = create<UIStore>()((set, get) => ({
  toasts: [],
  pushToast: (t) => {
    const id = uid();
    const toast: Toast = { tone: 'info', duration: t.action ? 8000 : 4500, ...t, id };
    set((s) => ({ toasts: [...s.toasts.slice(-3), toast] }));
    window.setTimeout(() => get().dismissToast(id), toast.duration);
    return id;
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  confirm: null,
  askConfirm: (o) =>
    new Promise<boolean>((resolve) => {
      set({ confirm: { ...o, resolve } });
    }),
  closeConfirm: (v) => {
    const c = get().confirm;
    if (c) c.resolve(v);
    set({ confirm: null });
  },

  taskDetailId: null,
  openTask: (id) => set({ taskDetailId: id }),
  closeTask: () => set({ taskDetailId: null }),

  editor: null,
  openEditor: (e) => set({ editor: e ?? {} }),
  closeEditor: () => set({ editor: null }),

  eventEditor: null,
  openEventEditor: (e) => set({ eventEditor: e ?? {} }),
  closeEventEditor: () => set({ eventEditor: null }),

  focusOpen: false,
  focusPreset: null,
  openFocus: (preset) => set({ focusOpen: true, focusPreset: preset ?? null }),
  closeFocus: () => set({ focusOpen: false, focusPreset: null }),

  searchOpen: false,
  setSearchOpen: (v) => set({ searchOpen: v }),
}));

export const toast = (t: Parameters<UIStore['pushToast']>[0]) => useUI.getState().pushToast(t);
export const confirmAction = (o: ConfirmOptions) => useUI.getState().askConfirm(o);

// ───────── Заставки событий (интро / дебрифинг) ─────────
export type Cinematic =
  | {
      kind: 'mission';
      id: string;
      kicker: string;
      code?: string;
      title: string;
      subtitle?: string;
      lines: string[];
      objectives?: string[];
      holdMs?: number;
    }
  | {
      kind: 'debrief';
      id: string;
      kicker: string;
      title: string;
      subtitle?: string;
      tone?: 'ok' | 'warn';
      stats: [string, string][];
      objectives?: { text: string; done: boolean }[];
      holdMs?: number;
    };

export type CinematicInput = Cinematic extends infer T ? (T extends Cinematic ? Omit<T, 'id'> & { id?: string } : never) : never;

interface CinemaStore {
  queue: Cinematic[];
  play: (c: CinematicInput) => void;
  next: () => void;
}

export const useCinema = create<CinemaStore>()((set) => ({
  queue: [],
  play: (c) => set((s) => ({ queue: [...s.queue, { ...c, id: c.id ?? uid() } as Cinematic].slice(-3) })),
  next: () => set((s) => ({ queue: s.queue.slice(1) })),
}));

export const playCinematic = (c: Parameters<CinemaStore['play']>[0]) => useCinema.getState().play(c);
