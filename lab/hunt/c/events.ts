// The events of each kind of generation and of each change of a message, in the real Lumiverse and in the make-believe
// host (tests/engine/fake-spindle.ts), side by side.   scripts/bun.sh lab/hunt/c/events.ts
import './guard.ts';
import { connectLab } from '../../api.ts';
import { FakeLumiverse } from '../../../tests/engine/fake-spindle.ts';
const HEARD = ['CHAT_CHANGED', 'CHAT_DELETED', 'CHAT_FORKED', 'MESSAGE_SENT', 'MESSAGE_EDITED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED'];
const line = (event: string, p: any) => [event, p.action, p.message && `${p.message.is_user ? 'user' : 'reply'}[${p.message.swipe_id}/${p.message.swipes.length}]${p.message.content ? '' : ' empty'}${p.message.extra?.hidden ? ' hidden' : ''}`,
  event.startsWith('GENERATION') && Object.keys(p).filter(key => ['generationType', 'targetMessageId', 'messageId', 'backgroundSwipe', 'error', 'characterId'].includes(key) && p[key] !== undefined && p[key] !== false).map(key => key === 'generationType' ? `type=${p[key]}` : key).sort().join(',')].filter(Boolean).join(' ');
const lab = await connectLab(), real: Record<string, string[]> = {}, fake: Record<string, string[]> = {};
const chat = await lab.newChat('Events');
const text = 'She nods and looks at the river for a while.';
async function see(name: string, act: () => Promise<unknown>) { const from = lab.events.length; await act(); await lab.settle(500); real[name] = lab.events.slice(from).filter(e => HEARD.includes(e.event)).map(e => line(e.event, e.payload)); }
const replies = async () => (await lab.messages(chat)).filter(row => !row.is_user);
const slow = { text, delayMs: 60, chunkSize: 6 };
const stopping = async (type: 'generate' | 'swipe' | 'regenerate' | 'continue', ms: number) => { const turn = await lab[type]({ chatId: chat, wait: false }); await Bun.sleep(ms); await lab.stop(turn.generationId, chat); };
await see('send', async () => { await lab.script([text]); await lab.send('One.', { chatId: chat }); });
await see('swipe', async () => { await lab.script([text]); await lab.swipe({ chatId: chat }); });
await see('regenerate', async () => { await lab.script([text]); await lab.regenerate({ chatId: chat }); });
await see('continue', async () => { await lab.script([text]); await lab.continue({ chatId: chat }); });
await see('background swipe', async () => { await lab.script([text]); await lab.swipe({ chatId: chat, body: { background_swipe: true } }); });
await see('navigate', async () => { await lab.swipeTo((await replies()).at(-1)!.id, 'left', chat); });
await see('delete swipe', async () => { await lab.deleteSwipe((await replies()).at(-1)!.id, 0, chat); });
await see('edit', async () => { await lab.edit((await replies()).at(-1)!.id, 'Edited.', chat); });
await see('hide', async () => { await lab.request('POST', `/chats/${chat}/messages/bulk-hide`, { message_ids: [(await replies()).at(-1)!.id], hidden: true }); });
await see('unhide', async () => { await lab.request('POST', `/chats/${chat}/messages/bulk-hide`, { message_ids: [(await replies()).at(-1)!.id], hidden: false }); });
await see('stop before the prompt', async () => { await lab.script([slow]); await lab.addUserMessage('Two.', chat); await stopping('generate', 0); });
await see('stop in the middle', async () => { await lab.script([slow]); await stopping('generate', 260); });
await see('swipe, stopped before the prompt', async () => { await lab.script([slow]); await stopping('swipe', 0); });
await see('swipe, stopped in the middle', async () => { await lab.script([slow]); await stopping('swipe', 260); });
await see('continue, stopped in the middle', async () => { await lab.script([slow]); await stopping('continue', 260); });
await see('send, fails with nothing', async () => { await lab.script([{ status: 500 }]); await lab.send('Three.', { chatId: chat }); });
await see('send, cut by the token limit', async () => { await lab.script([{ text, cut: { at: 10 } }]); await lab.generate({ chatId: chat }); });
await see('swipe, fails with nothing', async () => { await lab.script([{ status: 500 }]); await lab.swipe({ chatId: chat }); });
await see('replaced by another send', async () => { await lab.script([slow, text]); await lab.addUserMessage('Four.', chat); await lab.generate({ chatId: chat, wait: false }); await Bun.sleep(260); await lab.send('Five.', { chatId: chat }); });
await see('delete', async () => { await lab.deleteMessage((await replies()).at(-1)!.id, chat); });
let copy = '';
await see('branch', async () => { copy = (await lab.branch((await replies()).at(-1)!.id, chat)).id; });
await see('edit and send, in a branch', async () => {
  const user = (await lab.messages(chat)).findLast(row => row.is_user)! as any; await lab.script([text]);
  const answer = await lab.request('POST', `/chats/${chat}/edit-and-send`, { messageId: user.id, content: 'Five, but louder.', expectedVersion: user.revision ?? 1, requestId: crypto.randomUUID(), branchChatOnEditAndSend: true }).catch(error => String(error.message)); if (typeof answer === 'string') console.log(answer); await Bun.sleep(800); });
await see('edit and send, in place', async () => {
  const user = (await lab.messages(chat)).findLast(row => row.is_user)! as any; await lab.script([text]);
  const answer = await lab.request('POST', `/chats/${chat}/edit-and-send`, { messageId: user.id, content: 'Five, but softer.', expectedVersion: user.revision ?? 1, requestId: crypto.randomUUID(), branchChatOnEditAndSend: false }).catch(error => String(error.message)); if (typeof answer === 'string') console.log(answer); await Bun.sleep(800); });
await see('delete the branch', async () => { await lab.deleteChat(copy); });

const host = new FakeLumiverse(), id = host.newChat(); let heard: string[] = [];
host.page('u1', id).ctx.events; for (const event of HEARD) host.spindle.on(event as any, (p: any) => { heard.push(line(event, p)); });
await host.settle(); heard = [];
async function play(name: string, act: () => unknown) { heard = []; await act(); await host.settle(); fake[name] = heard; }
const last = () => host.messages(id).findLast(row => !row.is_user)!.id, gen = (type: string, options = {}) => host.generate(id, type, { text, ...options });
await play('send', () => { host.say(id, 'One.'); return gen('normal'); });
await play('swipe', () => gen('swipe')); await play('regenerate', () => gen('regenerate')); await play('continue', () => gen('continue')); await play('background swipe', () => gen('swipe', { background: true }));
await play('navigate', () => host.swipeTo(last(), host.row(last()).swipe_id - 1)); await play('delete swipe', () => host.deleteSwipe(last(), 0)); await play('edit', () => host.edit(last(), 'Edited.'));
await play('hide', () => host.hide(last(), true)); await play('unhide', () => host.hide(last(), false));
await play('stop before the prompt', () => { host.say(id, 'Two.'); return gen('normal', { stopAfter: 0 }); }); await play('stop in the middle', () => gen('normal', { stopAfter: 10 }));
await play('swipe, stopped before the prompt', () => gen('swipe', { stopAfter: 0 })); await play('swipe, stopped in the middle', () => gen('swipe', { stopAfter: 10 })); await play('continue, stopped in the middle', () => gen('continue', { stopAfter: 10 }));
await play('send, fails with nothing', () => { host.say(id, 'Three.'); return gen('normal', { fail: true, text: '' }); }); await play('send, cut by the token limit', () => gen('normal', { fail: true })); await play('swipe, fails with nothing', () => gen('swipe', { fail: true, text: '' }));
await play('replaced by another send', async () => { host.say(id, 'Four.'); const one = gen('normal', { meanwhile: () => new Promise(resolve => setTimeout(resolve, 60)) }); await host.settle(); host.say(id, 'Five.'); await gen('normal'); await one; });
await play('delete', () => host.remove(last())); let branch = ''; await play('branch', () => { branch = host.branch(id, last()); }); await play('delete the branch', () => host.deleteChat(branch));
for (const name of Object.keys(real)) { const a = real[name]!, b = fake[name]; console.log(`\n## ${name}: ${b ? JSON.stringify(a) === JSON.stringify(b) ? 'the same' : 'DIFFERENT' : 'not in the make-believe host'}`); console.log(`  real: ${a.join('\n        ')}`); if (b && JSON.stringify(a) !== JSON.stringify(b)) console.log(`  fake: ${b.join('\n        ')}`); }
lab.close(); process.exit();
