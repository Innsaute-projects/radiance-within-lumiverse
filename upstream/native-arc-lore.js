// The arc timetables in the lorebooks this chat reads (ui/arc-events.js), for Planted Seeds. A book is read once
// and kept until SillyTavern says that it was changed. Nothing is changed or saved.
import { activeBookNames } from './native-active-lore.js';
import { arcTables } from './ui/arc-events.js';

const BOOKS = 24;
export function createArcReader(getContext, importWorldInfo) {
  const books = new Map(), { eventSource, eventTypes, event_types } = getContext(), types = eventTypes ?? event_types ?? {};
  const forget = name => { if (typeof name === 'string' && books.has(name)) books.delete(name); else books.clear(); };
  const heard = [types.WORLDINFO_UPDATED, types.WORLDINFO_SETTINGS_UPDATED].filter(Boolean);
  for (const type of heard) eventSource.on(type, forget);
  async function tablesOf(ctx, name) {
    const data = await ctx.loadWorldInfo(name), entries = Object.values(data?.entries && typeof data.entries === 'object' ? data.entries : {});
    return arcTables(entries.map(entry => entry && typeof entry === 'object' ? { comment: entry.comment, key: entry.key, content: entry.content, constant: entry.constant, disable: entry.disable, book: name } : null));
  }
  return {
    async read() {
      const ctx = getContext();
      if (typeof ctx.loadWorldInfo !== 'function') return [];
      const found = [];
      try {
        for (const name of [...(await activeBookNames(getContext, importWorldInfo)).keys()].slice(0, BOOKS)) {
          if (!books.has(name)) books.set(name, tablesOf(ctx, name).catch(() => { books.delete(name); return []; }));
          found.push(...await books.get(name));
        }
      } catch { /* Without its lorebooks the story still has its seeds. */ }
      return found;
    },
    dispose() { for (const type of heard) (eventSource.removeListener ?? eventSource.off).call(eventSource, type, forget); books.clear(); },
  };
}
