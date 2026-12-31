// "Edit and send" in place on an earlier message that another message of the player follows: the model reads the story up to
// the edited message, and an instruction that knows everything up to the end of the chat.
//   LAB_NAME=hunt-c LAB_PORT=7892 LAB_FAKE_PORT=7893 scripts/bun.sh tasks/hunt/repro/C-H2.ts
import { start, world, told } from '../../../lab/hunt/c-kit.ts';
const { lab, chatId, page } = await start('Edit and send'), say = async (text: string, place: string) => { await lab.script([`She nods.${world(`Loc: ${place}, Harrow`)}`]); return lab.send(text, { chatId }); };
await say('One.', 'The mill');
// Two messages in a row: the first got no reply, as when the provider failed.
await lab.addUserMessage('Two.', chatId); await say('Three.', 'The harbour'); await say('Four.', 'The gallows');
const user = (await lab.messages(chatId)).find(row => row.content === 'Two.') as any, from = lab.events.length;
await lab.script(['Still.']);
await lab.request('POST', `/chats/${chatId}/edit-and-send`, { messageId: user.id, content: 'Two, again.', expectedVersion: user.revision, requestId: crypto.randomUUID(), branchChatOnEditAndSend: false });
await lab.waitForEvent('GENERATION_ENDED', from);
const request = await lab.lastRequest(), history = request.body.messages.filter(row => row.role !== 'system').map(row => String(row.content)).join('\n'), later = told(request).includes('The gallows');
console.log(`The history ends with the edited message: ${history.trimEnd().endsWith('Two, again.')}; the instruction says the story is at: ${['The mill', 'The harbour', 'The gallows'].filter(place => told(request).includes(place)).join(', ')}`);
page.close(); lab.close(); process.exit(later ? 1 : 0);
