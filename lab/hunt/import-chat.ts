// Puts an exported chat (GET /api/v1/chats/<id>/export) into a lab, with a character and a persona of the names the
// chat has, and selects our preset. After `lab.ts up`, `seed` and `install`.
//   scripts/bun.sh lab/hunt/import-chat.ts <export.json> [how many messages, from the start]
// Prints the ids only. The chat is somebody's own: nothing of its text goes to the console, into this repository or off this machine.
import { connectLab } from '../api';
import { openPage } from '../page';

const [file, count] = process.argv.slice(2);
if (!file) throw new Error('import-chat.ts <export.json> [messages]');
const { chat, messages } = await Bun.file(file).json() as { chat: any; messages: any[] };
const lab = await connectLab(), told = messages.slice(0, count ? Number(count) : undefined);
const nameOf = (user: boolean): string => { const names = told.filter(row => row.is_user === user).map(row => row.name); return names.at(-1) || (user ? 'Kai' : 'Mira'); };
const character = await lab.request('POST', '/characters', { name: nameOf(false), description: 'The one who tells the story.', first_mes: '...' });
const persona = await lab.request('POST', '/personas', { name: nameOf(true), description: 'The player.' });
await lab.request('PUT', '/settings/activePersonaId', { value: persona.id });
// What its metadata names (books, persona, counters) belongs to the server it came from.
const { chat_id: chatId, message_count } = await lab.request('POST', '/chats/import', { character_id: character.id, chat: { name: `Hunt ${Date.now()}`, metadata: {} },
  messages: told.map(row => ({ ...row, extra: { ...row.extra, ...(row.extra?.persona_id ? { persona_id: persona.id } : {}), ...(row.extra?.character_id ? { character_id: character.id } : {}) } })) });

const page = await openPage(lab, chatId), { client } = page;
const until = async (what: string, ready: () => unknown) => { for (let n = 0; !ready(); n++) { if (n === 150) throw new Error(`${what}: not in 15 seconds`); await Bun.sleep(100); } };
await until('the chat opens', () => client.core?.snapshot.context.chatId === chatId);
const { presetId, state } = await client.call('useRelease', {});
if (!presetId) throw new Error(`The preset is not there: ${state}`);
await lab.request('PUT', '/settings/activeLoomPresetId', { value: presetId });
await until('the preset is on', () => client.core?.snapshot.context.presetActive);
page.close(); lab.close();
console.log(JSON.stringify({ chatId, characterId: character.id, personaId: persona.id, connectionId: lab.seed.connectionId, presetId, messages: message_count, of: messages.length, was: chat.id === chatId ? 'the same id' : 'another id' }));
process.exit();
