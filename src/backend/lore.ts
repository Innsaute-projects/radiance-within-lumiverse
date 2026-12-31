// The lore a chat is reading, for Abilities, story currencies and Planted Seeds: upstream's native-active-lore.js
// over Lumiverse's world books. Same sources in the same order, same rule for what applies now, same limits.
import type { SpindleAPI, WorldBookEntryDTO } from 'lumiverse-spindle-types';
import type { ChatContext, StMessage } from '../shared/contract';
import type { ChatLore } from '../compat/context';
import { pickEntries } from '#up/native-active-lore.js';

const LIMITS = { entries: 200, recent: 12, page: 200, scanned: 5000 };

/** The books a chat reads, by id, with where each comes from. `characterId`: whose card's books count. */
async function booksOf(spindle: SpindleAPI, userId: string, context: ChatContext, characterId: string | null): Promise<Map<string, string>> {
  const books = new Map<string, string>();
  const add = (id: unknown, scope: string) => { if (typeof id === 'string' && id && !books.has(id)) books.set(id, scope); };
  await from(async () => { if (context.personaId) add((await spindle.personas.get(context.personaId, userId))?.attached_world_book_id, 'persona'); });
  await from(async () => {
    const ids = context.chatId ? (await spindle.chats.get(context.chatId, userId))?.metadata.chat_world_book_ids : null;
    if (Array.isArray(ids)) for (const id of ids) add(id, 'chat');
  });
  if (characterId) await from(async () => { for (const book of (await spindle.characters.get(characterId, userId))?.world_book_ids ?? []) add(book, 'character'); });
  await from(async () => { for (const id of await spindle.world_books.getGlobal(userId)) add(id, 'global'); });
  return books;
}
// A source that cannot be read, such as one without its permission, is left out.
const from = async (read: () => Promise<void>) => { try { await read(); } catch { /* The other sources still count. */ } };

/** A book's entries, by SillyTavern's names. */
async function entriesOf(spindle: SpindleAPI, userId: string, id: string): Promise<Record<string, unknown>[]> {
  // Upstream knows a pattern by its slashes. In Lumiverse the entry says whether capitals count.
  const keys = (entry: WorldBookEntryDTO, list: string[]) => entry.use_regex ? list.map(key => /^\/.*\/[a-z]*$/i.test(key) ? key : `/${key}/${entry.case_sensitive ? '' : 'i'}`) : list;
  const entries: WorldBookEntryDTO[] = [];
  while (entries.length < LIMITS.scanned) {
    const { data, total } = await spindle.world_books.entries.list(id, { limit: LIMITS.page, offset: entries.length, userId });
    entries.push(...data);
    if (!data.length || entries.length >= total) break;
  }
  return entries.map(entry => ({ ...entry, disable: entry.disabled, key: keys(entry, entry.key), keysecondary: keys(entry, entry.keysecondary) }));
}

/** For the trackers' instruction (upstream's native-arc-lore.js and native-group-lore.js). In a group the card of whoever speaks is the open one meanwhile. */
export const chatLore = (spindle: SpindleAPI, userId: string, context: () => ChatContext): ChatLore => ({
  books: async () => [...(await booksOf(spindle, userId, context(), context().characterId)).keys()],
  entries: id => entriesOf(spindle, userId, id),
});

export async function readActiveLore(spindle: SpindleAPI, userId: string, context: ChatContext, chat: readonly StMessage[]): Promise<{ books: unknown[] }> {
  // In a group no card is the open one, so upstream adds none of their books.
  const books = await booksOf(spindle, userId, context, context.groupId === null ? context.characterId : null);
  const recent = chat.slice(-LIMITS.recent).map(message => message.mes).join('\n');
  const result: unknown[] = [];
  let left = LIMITS.entries;
  for (const [id, scope] of books) {
    if (left <= 0) break;
    await from(async () => {
      const book = await spindle.world_books.get(id, userId);
      if (!book) return;
      const picked = pickEntries(book.name, await entriesOf(spindle, userId, id), recent, { scope, limit: left });
      left -= picked.length;
      if (picked.length) result.push({ id: `lv-${scope}-${id}`.slice(0, 100), name: `${book.name} (Lumiverse, ${scope})`, scope, mode: 'included', active: true, entries: picked });
    });
  }
  return { books: result };
}
