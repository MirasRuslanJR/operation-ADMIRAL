import { createStore, get, set, del } from 'idb-keyval';
import type { StateStorage } from 'zustand/middleware';

// IndexedDB storage for zustand persist. Falls back to localStorage if
// IndexedDB is unavailable (e.g. some private browsing modes).

const idb = typeof indexedDB !== 'undefined' ? createStore('admiral-command-center', 'state') : null;

let idbWorks = !!idb;

export const idbStorage: StateStorage = {
  async getItem(name) {
    if (idbWorks && idb) {
      try {
        const v = await get<string>(name, idb);
        if (v != null) return v;
        // миграция из localStorage, если там что-то было
        const ls = safeLs()?.getItem(name);
        return ls ?? null;
      } catch {
        idbWorks = false;
      }
    }
    return safeLs()?.getItem(name) ?? null;
  },
  async setItem(name, value) {
    if (idbWorks && idb) {
      try {
        await set(name, value, idb);
        return;
      } catch {
        idbWorks = false;
      }
    }
    try {
      safeLs()?.setItem(name, value);
    } catch {
      /* storage full or blocked */
    }
  },
  async removeItem(name) {
    if (idb) {
      try {
        await del(name, idb);
      } catch {
        /* ignore */
      }
    }
    try {
      safeLs()?.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

function safeLs(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function storageBackend(): 'IndexedDB' | 'localStorage' {
  return idbWorks ? 'IndexedDB' : 'localStorage';
}

/** Просим браузер не удалять данные при нехватке места */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* ignore */
  }
  return false;
}
