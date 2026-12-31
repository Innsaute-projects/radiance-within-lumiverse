// "Edit and send" on an earlier message of the player, in place (Lumiverse's setting "branch on edit and send" off) and in a
// branch: what does the instruction know of the replies that come after that message?   scripts/bun.sh lab/hunt/c/editsend.ts
import { start, world, told, until } from '../c-kit.ts';
const { lab, page } = await start('Edit and send');
for (const branch of [false, true]) for (const kind of ['a reply follows it', 'another message of the player follows it'] as const) {
  const chatId = await lab.newChat(`Edit ${kind}`); page.open(chatId); await until('open', () => page.client.core?.snapshot.context.chatId === chatId);
  const say = async (text: string, mood: string, place: string) => { await lab.script([`She nods.${world(`Loc: ${place}, Harrow\nMira.Mood: ${mood}`)}`]); return lab.send(text, { chatId }); };
  await say('One.', 'calm', 'The mill');
  if (kind.startsWith('another')) await lab.addUserMessage('Two.', chatId);
  await say('Three.', 'furious', 'The harbour');
  await say('Four.', 'broken', 'The gallows');
  const user = (await lab.messages(chatId)).find(row => row.is_user && row.content === (kind.startsWith('another') ? 'Two.' : 'Three.'))! as any, from = lab.events.length;
  await lab.script(['Still.']);
  await lab.request('POST', `/chats/${chatId}/edit-and-send`, { messageId: user.id, content: 'Changed.', expectedVersion: user.revision, requestId: crypto.randomUUID(), branchChatOnEditAndSend: branch });
  const { payload } = await lab.waitForEvent('GENERATION_ENDED', from), type = lab.events.slice(from).find(e => e.event === 'GENERATION_STARTED')!.payload.generationType;
  const request = await lab.lastRequest(), history = request.body.messages.filter(row => row.role !== 'system').map(row => row.content).join('|'), text = told(request);
  console.log(`${branch ? 'in a branch' : 'in place'}, ${kind}: asked as ${type}; history ends with ${JSON.stringify(history.slice(-20))}, holds later replies: ${/Four/.test(history)}; the instruction knows: ${['calm', 'furious', 'broken', 'The mill', 'The harbour', 'The gallows'].filter(word => text.includes(word)).join(', ')}${payload.error ? ` (${payload.error})` : ''}`);
}
page.close(); lab.close(); process.exit();
