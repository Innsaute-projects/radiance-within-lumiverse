// After `lab.ts up`, `seed` and `install`: the connection "Echo", the preset, and a chat with the scene set and Character
// thoughts on. `new` as an argument makes one more chat; otherwise the one from before stays.
import { freshChatState } from '#up/ui/workspace-state.js';
import { connectLab } from '../api';
import { account, FAKE_URL, URL_BASE } from '../config';
import { openPage } from '../page';

const NAME = 'Tracker test', lab = await connectLab();
const all = async (path: string): Promise<any[]> => { const found = await lab.request('GET', path); return Array.isArray(found) ? found : found.data; };

const echo = (await all('/connections?limit=100')).find(one => one.name === 'Echo')
  ?? await lab.request('POST', '/connections', { name: 'Echo', provider: 'custom', api_url: `${FAKE_URL}/v1`, model: 'echo', is_default: true });
await lab.request('PUT', '/settings/activeProfileId', { value: echo.id });

let chat: string | undefined = process.argv[2] === 'new' ? undefined : (await all('/chats?limit=100')).find(one => one.name === NAME)?.id;
const made = !chat;
chat ??= await lab.newChat(NAME);
const page = await openPage(lab, chat), { client } = page;
const until = async (what: string, ready: () => unknown) => { for (let n = 0; !ready(); n++) { if (n === 150) throw new Error(`${what}: not in 15 seconds`); await Bun.sleep(100); } };
await until('the chat opens', () => client.core?.snapshot.context.chatId === chat);
if (made) {
  // Lumiverse's page selects a preset by this setting.
  const { presetId, state } = await client.call('useRelease', {});
  if (!presetId) throw new Error(`The preset is not there: ${state}`);
  await lab.request('PUT', '/settings/activeLoomPresetId', { value: presetId });
  await until('the preset is on', () => client.core?.snapshot.context.presetActive);
  // As "Character thoughts" on the Blocks page adds it.
  const core = client.core!, key = core.currentScope()!, saved = JSON.parse(core.storage.getItem(key) ?? JSON.stringify(freshChatState()));
  if (!saved.values['blockStack.order'].includes('chatter')) saved.values['blockStack.order'].push('chatter');
  core.storage.setItem(key, JSON.stringify(saved));
  await until('the settings are saved', () => !client.waiting());
  const { error } = await lab.send('!start', { chatId: chat, body: { connection_id: echo.id } });
  if (error) throw new Error(String(error));
}
page.close(); lab.close();
const { username, password } = account();
console.log(`\nOpen     ${URL_BASE}/chat/${chat}\nSign in  ${username} / ${password}\nWrite    !help for the commands, or anything to have it repeated (lab/try/README.md)\nStop     scripts/try.sh down`);
process.exit();
