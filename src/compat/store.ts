// localStorage as the upstream code knows it, in memory, with a revision per key.
import type { StoreEntry, SyncStore } from '../shared/contract';

export interface StoreWrite { key: string; value: string | null; before: string | null }

export interface MemoryStore extends SyncStore {
  entries(): StoreEntry[];
  /** Takes over what was decided elsewhere, without telling onWrite. */
  adopt(key: string, value: string | null, rev: number): void;
}

/** onWrite hears every write made through this object, and may refuse it by throwing. */
export function createStore(entries: readonly StoreEntry[] = [], onWrite: (write: StoreWrite) => void = () => {}): MemoryStore {
  const values = new Map<string, string>(), revs = new Map<string, number>();
  for (const { key, value, rev } of entries) { values.set(key, value); revs.set(key, rev); }
  const get = (key: string) => values.get(key) ?? null;
  const put = (key: string, value: string | null) => { if (value === null) values.delete(key); else values.set(key, value); };
  function write(key: string, value: string | null) {
    const before = get(key);
    if (before === value) return;
    put(key, value);
    try { onWrite({ key, value, before }); } catch (error) { put(key, before); throw error; }
  }
  return {
    getItem: key => get(String(key)),
    setItem: (key, value) => write(String(key), String(value)),
    removeItem: key => write(String(key), null),
    key: index => [...values.keys()][index] ?? null,
    get length() { return values.size; },
    // A removed key keeps its revision, so a write that never saw the removal is still found out.
    revOf: key => revs.get(key) ?? 0,
    entries: () => [...values].map(([key, value]) => ({ key, value, rev: revs.get(key) ?? 0 })),
    adopt(key, value, rev) { put(key, value); revs.set(key, rev); },
  };
}
