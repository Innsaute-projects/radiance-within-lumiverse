// The lore a chat is reading, for Abilities and story currencies: upstream's native-active-lore.js over
// Lumiverse's world books. Same sources in the same order, same rule for what applies now, same limits.
import type { SpindleAPI, WorldBookEntryDTO } from 'lumiverse-spindle-types';
import type { ChatContext, StMessage } from '../shared/contract';
import { pickEntries } from '#up/native-active-lore.js';

const LIMITS = { entries: 200, recent: 12, page: 200, scanned: 5000 };

export async function readActiveLore(spindle: SpindleAPI, userId: string, context: ChatContext, chat: readonly StMessage[]): Promise<{ books: unknown[] }> {
  const books = new Map<string, string>();
  const add = (id: unknown, scope: string) => { if (typeof id === 'string' && id && !books.has(id)) books.set(id, scope); };
  // A source that cannot be read, such as one without its permission, is left out.
  const from = async (read: () => Promise<void>) => { try { await read(); } catch { /* The other sources still count. */ } };
  await from(async () => { if (context.personaId) add((await spindle.personas.get(context.personaId, userId))?.attached_world_book_id, 'persona'); });
  await from(async () => {
    const ids = context.chatId ? (await spindle.chats.get(context.chatId, userId))?.metadata.chat_world_book_ids : null;
    if (Array.isArray(ids)) for (const id of ids) add(id, 'chat');
  });
  // In a group no card is the open one, so upstream adds none of their books.
  const own = context.groupId === null ? context.characterId : null;
  if (own) await from(async () => { for (const book of (await spindle.characters.get(own, userId))?.world_book_ids ?? []) add(book, 'character'); });
  await from(async () => { for (const id of await spindle.world_books.getGlobal(userId)) add(id, 'global'); });

  // Upstream knows a pattern by its slashes, and does not try to match one.
  const keys = (entry: WorldBookEntryDTO, list: string[]) => entry.use_regex ? list.map(key => /^\/.*\/[a-z]*$/i.test(key) ? key : `/${key}/`) : list;
  const recent = chat.slice(-LIMITS.recent).map(message => message.mes).join('\n');
  const result: unknown[] = [];
  let left = LIMITS.entries;
  for (const [id, scope] of books) {
    if (left <= 0) break;
    await from(async () => {
      const book = await spindle.world_books.get(id, userId);
      if (!book) return;
      const entries: WorldBookEntryDTO[] = [];
      while (entries.length < LIMITS.scanned) {
        const { data, total } = await spindle.world_books.entries.list(id, { limit: LIMITS.page, offset: entries.length, userId });
        entries.push(...data);
        if (!data.length || entries.length >= total) break;
      }
      const picked = pickEntries(book.name, entries.map(entry => ({ ...entry, disable: entry.disabled, key: keys(entry, entry.key), keysecondary: keys(entry, entry.keysecondary) })), recent, { scope, limit: left });
      left -= picked.length;
      if (picked.length) result.push({ id: `lv-${scope}-${id}`.slice(0, 100), name: `${book.name} (Lumiverse, ${scope})`, scope, mode: 'included', active: true, entries: picked });
    });
  }
  return { books: result };
}
