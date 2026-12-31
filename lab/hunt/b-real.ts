// The user's own chat in this lab (import-chat.ts put it there), then made-up wounds, spells, rivals and the rest after it. It is private:
// numbers, kinds and places are printed, never a word of it.
//   HUNT_QUIET=1 scripts/bun.sh lab/hunt/b-real.ts <what import-chat.ts printed>
import { strip } from '../../src/backend/prompt';
import { customBlockTags } from '#up/ui/reply-panels.js';
import { done, expected, hide, last, look, ok, start, textOf } from './b-lib';
if (!process.env.HUNT_QUIET) throw new Error('HUNT_QUIET=1 is missing');
const ids = JSON.parse(process.argv[2]!), hunt = await start(), { lab } = hunt, chat: string = ids.chatId;
await hunt.open(chat);
await hunt.until('the preset', () => hunt.client.core!.snapshot.context.presetActive);
const { userName, characters } = hunt.client.core!.snapshot.context, names = { user: userName, char: characters[0]!.name }, options = { chatId: chat, body: { persona_id: ids.personaId } };
const SECRETS = ['the ferryman sold the lantern oil', 'a courier with a sealed writ'];
const settle = async () => { const messages = await lab.messages(chat); await hunt.until('up to date', () => { const have = hunt.client.core!.snapshot.messages; return !hunt.client.core!.snapshot.generating && have.length === messages.length && have.every((row: any, at: number) => row.mes === messages[at]!.content); }); return messages; };
const squeeze = (text: string) => text.replaceAll('{{user}}', names.user).replaceAll('{{char}}', names.char).replace(/<\/?font[^>]*>/gi, '').replace(/["“”'‘’*_\s]+/g, '');
/** Every message of the history is there once, in order, as upstream's filter leaves it. */
async function history(what: string, texts: string[], stored: any[]) {
  const tags = customBlockTags(hunt.client.core!.values()), want = stored.map(row => row.is_user ? row.content : strip(row.content, tags)), have = texts.map(squeeze);
  let from = 0; const missing: number[] = [];
  for (const [at, text] of want.entries()) { if (!text.trim()) continue; const found = have.indexOf(squeeze(text), from); if (found < 0) missing.push(at); else from = found + 1; }
  ok(!missing.length, `${what}: the history as upstream's filter leaves it`, `not found: messages ${missing.join(', ')} of ${stored.length}`);
}
async function kinds(what: string) {
  let stored = await settle();
  await lab.script(['He waits.']); await lab.addUserMessage('I wait a while.', chat); stored = await settle();
  let told = await expected(hunt, 'normal', stored.length, { unseen: true }); await lab.generate(options);
  let seen = await look(hunt, `${what}, normal`, await last(lab), { told, after: 'I wait a while.', secrets: SECRETS, ...names }); await history(`${what}, normal`, seen.texts, stored); stored = await settle();
  told = await expected(hunt, 'swipe', stored.length); await lab.script(['He goes.']); await lab.swipe(options);
  seen = await look(hunt, `${what}, swipe`, await last(lab), { told, after: 'I wait a while.', secrets: SECRETS, ...names }); await history(`${what}, swipe`, seen.texts, stored.slice(0, -1)); stored = await settle();
  told = await expected(hunt, 'continue', stored.length); await lab.script([' And on.']); await lab.continue(options);
  await look(hunt, `${what}, continue`, await last(lab), { told, after: 'I wait a while.', continued: 'He goes.', secrets: SECRETS, ...names }); stored = await settle();
  await lab.script(['I look.']); await lab.generate({ chatId: chat, body: { persona_id: ids.personaId, generation_type: 'impersonate', impersonate_draft: true } });
  seen = await look(hunt, `${what}, impersonate`, await last(lab), { told: '', preset: false, secrets: SECRETS, ...names }); await history(`${what}, impersonate`, seen.texts, stored);
  told = await expected(hunt, 'normal', stored.length); const { messages } = await hunt.dryRun(chat, { persona_id: ids.personaId });
  await look(hunt, `${what}, preview`, { body: { messages } }, { told, secrets: SECRETS, ...names });
  await lab.deleteMessage(stored.at(-1)!.id, chat); await lab.deleteMessage(stored.at(-2)!.id, chat); await settle();
}
// Blocks of an earlier script come along as settings of new chats.
if (hunt.client.core!.values()?.['blockStack.custom']?.length) await hunt.values(values => { values['blockStack.custom'] = []; values['blockStack.order'] = ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter']; });
await kinds('the chat as it is');
const N = (await settle()).length;
// Other swipes of the replies that have several.
let turned = 0;
for (const row of (await settle()).filter(row => !row.is_user && row.swipes.length > 1).slice(0, 11)) {
  const back = row.swipe_id > 0 ? 'left' : 'right'; await lab.swipeTo(row.id, back, chat); const stored = await settle(); turned++;
  const told = await expected(hunt, 'normal', stored.length), { messages } = await hunt.dryRun(chat, { persona_id: ids.personaId });
  const seen = await look(hunt, `message ${row.index_in_chat} on another swipe`, { body: { messages } }, { told, ...names }); await history(`message ${row.index_in_chat} on another swipe`, seen.texts, stored);
  await lab.swipeTo(row.id, back === 'left' ? 'right' : 'left', chat); await settle();
}
console.log(`${turned} replies turned to another swipe and back`);
const play = async (says: string, blocks: Record<string, string>) => {
  await lab.addUserMessage(says, chat); const stored = await settle(), told = await expected(hunt, 'normal', stored.length, { unseen: true });
  await lab.script([`She answers.${hide(blocks)}`]); await lab.generate(options); await look(hunt, `played: ${says}`, await last(lab), { told, after: says, secrets: SECRETS, ...names }); await settle();
};
const now = () => expected(hunt, 'normal', hunt.client.core!.snapshot.messages.length);
await play('I am cut.', { Body_Update: 'Left arm: severe | bleeding | a deep cut\nBlood: 4300/5000 mL | it runs down the arm' }); ok(/severe|Severely/i.test(await now()), 'the wound is told');
await play('I learn a spell.', { Abilities_Update: 'Learned: Marsh Light | Type: Spell | Does: a cold flame | Cost: 10 mana | Known to: Corin Vale' }); ok(/Marsh Light/.test(await now()), 'the spell is told');
await play('A rival comes.', { Rivals_Update: 'Corin Vale.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time." | Wants: to prove himself', Relations_Update: 'new: Corin Vale & Holt Brann | brothers | tone: cold' }); ok(/Corin Vale/.test(await now()), 'the rival is told');
await play('A bounty is offered.', { Quests_Update: 'Offered: The marsh wolf | Type: Bounty | From: Holt Brann | Goal: Wolf slain 0/1 | Reward: 40 silver', Fame_Update: 'Low Marsh: +3 (drove the wolf off)' }); ok(/marsh wolf/i.test(await now()), 'the bounty is told');
await play('Something is hidden.', { Notebook_Update: `Truth+: T9 ${SECRETS[0]}.\nHidden from: ${names.user}`, Seeds_Update: `Seed+: ${SECRETS[1]}\nKind: arrival\nWhat: ${SECRETS[1]}\nWhen: in three days` });
console.log('  told of the truth and the seed:', (await now()).includes(SECRETS[0]!), (await now()).includes(SECRETS[1]!));
await hunt.values(values => { values['blockStack.custom'] = [...(values['blockStack.custom'] ?? []), { id: 'blk_h', label: 'Fuel', tag: 'Fuel_Log', kind: 'fields', desc: 'What burns', content: 'Fuel: 90/100', visibility: 'open' }]; values['blockStack.order'] = [...values['blockStack.order'], 'blk_h']; });
await play('I light the lamp.', { Fuel_Log: 'Fuel: 80/100', Body_Update: 'Left arm: severe | bandaged | wrapped' }); ok(/80\/100/.test(await now()), 'the custom block is told'); ok(!/severe.{0,30}bleeding, a deep/i.test(await now()), 'the wound is bandaged');
await kinds('with all that');
// Branches at every fourth message.
const stored = await settle();
for (let at = 3; at < stored.length; at += 4) {
  await hunt.open(chat); const branch = await lab.branch(stored[at]!.id, chat); await hunt.open(branch.id); await Bun.sleep(300);
  const rows = await lab.messages(branch.id), told = await expected(hunt, 'normal', rows.length), { messages } = await hunt.dryRun(branch.id, { persona_id: ids.personaId });
  const seen = await look(hunt, `a branch at message ${at}`, { body: { messages } }, { told, secrets: SECRETS, ...names }); await history(`a branch at message ${at}`, seen.texts, rows);
  await lab.deleteChat(branch.id);
}
console.log(`${N} messages of the user's, ${stored.length} in the end`);
done(lab);
