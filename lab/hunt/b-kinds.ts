// Every kind of request over a made-up story with most systems on: what the model is sent.
import { done, expected, hide, last, look, ok, outline, start, textOf } from './b-lib';
const hunt = await start(process.argv[2]), { lab } = hunt;
const SECRETS = ['the steward poisoned the well', 'a rider with a sealed writ'];
const one = `Mira bolts the gate behind you.${hide({
  World_Update: 'Loc: Gatehouse, Low Marsh\nClock: 18:10\nWx: Fog\nMira.Mood: Tense\nOffscreen: Tomas = mill, counting coins', Inventory_Update: 'Item+: brass key (in the pocket)\nWealth: 12 silver',
  Notebook_Update: 'Truth+: T1 the steward poisoned the well.\nHidden from: Kai', Bonds_Update: 'Mira.Known: Affection 30, Trust 40 (old friends)', Body_Update: 'Left arm: injured | bleeding | a deep cut',
  Abilities_Update: 'Learned: Marsh Light | Type: Spell | Does: a cold flame that floats | Cost: 10 mana | Known to: Mira',
  Quests_Update: 'Accepted: The well | Type: Quest | From: Mira | Goal: Find the poisoner 0/1\nOffered: Bounty on the marsh wolf | From: Holt | Goal: Wolf slain 0/1 | Reward: 40 silver',
  Seeds_Update: 'Seed+: a rider with a sealed writ | Due: Day 3',
  Rivals_Update: 'Corin Vale.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time." | Wants: to prove himself', Travel_Log: 'Miles: 12', NPC_Inner_Chatter: '- Mira: He must not look into the well.',
})}`;
const two = `She lights the lamp.${hide({ World_Update: 'Clock: 18:25\nMira.Mood: Calmer', Body_Update: 'Left arm: injured | bandaged | wrapped in linen', Travel_Log: 'Miles: 13', NPC_Inner_Chatter: '- Mira: Good, he sits.' })}`;
const chat = await lab.newChat('B kinds'); await hunt.open(chat);
await hunt.values(values => { values['blockStack.custom'] = [{ id: 'blk_1', label: 'Travel log', tag: 'Travel_Log', kind: 'fields', desc: 'How far {{user}} came', content: 'Miles: 0', visibility: 'open' }]; values['blockStack.order'] = ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter', 'blk_1']; });
const count = async () => (await lab.messages(chat)).length;
const settle = async () => { const messages = await lab.messages(chat); await hunt.until('the page is up to date', () => { const have = hunt.client.core!.snapshot.messages; return have.length === messages.length && have.every((row: any, at: number) => row.mes === messages[at]!.content); }); };

await settle();
let told = '';
// SillyTavern has not added the player's message when upstream writes, so it is worked out before the message is sent.
const say = async (text: string, reply: string) => {
  await settle(); const n = await count();
  await lab.script([reply]); await lab.addUserMessage(text, chat); await settle();
  told = await expected(hunt, 'normal', n + 1, { unseen: true });
  const turn = await lab.generate({ chatId: chat }); ok(!turn.error, 'no error', turn.error); await settle(); return turn;
};
await say('I follow her in.', one); await look(hunt, 'first reply', await last(lab), { told, after: 'I follow her in.', secrets: SECRETS });
await say('I sit down.', two); await look(hunt, 'normal', await last(lab), { told, after: 'I sit down.', secrets: SECRETS });
ok(told.includes(SECRETS[0]!), 'the story keeps its secret'); ok(/Marsh Light/.test(told), 'spell'); ok(/Corin/.test(told), 'rival'); ok(/marsh wolf/.test(told), 'bounty'); ok(/Miles: 12/.test(told), 'custom block'); ok(told.includes(SECRETS[1]!), 'seed');

await lab.script([two]); told = await expected(hunt, 'swipe', await count()); await lab.swipe({ chatId: chat }); await look(hunt, 'swipe', await last(lab), { told, after: 'I sit down.', secrets: SECRETS }); await settle();
await lab.script([two]); told = await expected(hunt, 'regenerate', await count()); await lab.regenerate({ chatId: chat }); await look(hunt, 'regenerate', await last(lab), { told, after: 'I sit down.', secrets: SECRETS }); await settle();
await lab.script([' And then she sleeps.']); told = await expected(hunt, 'continue', await count()); await lab.continue({ chatId: chat }); await look(hunt, 'continue', await last(lab), { told, after: 'I sit down.', continued: 'She lights the lamp.' }); await settle();
// Lumiverse's own Regenerate button: it deletes the reply and asks for a new one.
await lab.deleteMessage((await lab.messages(chat)).at(-1)!.id, chat); await settle();
await lab.script([two]); told = await expected(hunt, 'normal', await count()); await lab.generate({ chatId: chat }); await look(hunt, 'the Regenerate button', await last(lab), { told, after: 'I sit down.', secrets: SECRETS }); await settle();
// An empty send.
await lab.script(['She sleeps on.']); told = await expected(hunt, 'normal', await count()); await lab.generate({ chatId: chat }); await look(hunt, 'an empty send', await last(lab), { told, after: 'She lights the lamp.', secrets: SECRETS }); await settle();
// Impersonate, with and without a draft.
for (const body of [{ impersonate_draft: true }, { impersonate_draft: true, impersonate_input: 'say something about the lamp' }, {}, { impersonate_draft: true, impersonate_mode: 'oneliner' }]) {
  await lab.script(['I look around.']); await lab.generate({ chatId: chat, body: { generation_type: 'impersonate', ...body } });
  await look(hunt, `impersonate ${JSON.stringify(body)}`, await last(lab), { told: '', secrets: SECRETS, preset: false });
  const messages = await lab.messages(chat); if (messages.at(-1)!.is_user) await lab.deleteMessage(messages.at(-1)!.id, chat); await settle();
}
// A preview.
told = await expected(hunt, 'normal', await count()); const before = (await lab.requests()).length, preview = await hunt.dryRun(chat);
ok((await lab.requests()).length === before, 'a preview asks no model'); await look(hunt, 'a preview', { body: { messages: preview.messages } }, { told, after: 'She sleeps on.', secrets: SECRETS });
// A swipe of a reply that is not the last one, by its id.
const all = await lab.messages(chat), early = all.findIndex(row => row.content.startsWith('She lights the lamp.'));
await lab.script(['She blows the lamp out.']); told = await expected(hunt, 'swipe', early + 1); await lab.swipe({ chatId: chat, body: { message_id: all[early]!.id } });
const swiped = await look(hunt, 'a swipe of an earlier reply', await last(lab), { told, secrets: SECRETS }); console.log('  history and place:', swiped.messages.slice(swiped.at - 4, swiped.at + 1).map(row => `${row.role} ${textOf(row).length}`).join(', ')); await settle();
// A branch.
const branch = await lab.branch(all[early - 2]!.id, chat); await lab.script(['In the branch.']); await hunt.open(branch.id); await Bun.sleep(600);
await lab.addUserMessage('I go another way.', branch.id); await Bun.sleep(400);
told = await expected(hunt, 'normal', early, { unseen: true }); await lab.generate({ chatId: branch.id }); await look(hunt, 'a branch', await last(lab), { told, after: 'I go another way.', secrets: SECRETS });
console.log("    " + outline((await last(lab)).body.messages.slice(8)), (await lab.messages(branch.id)).map(row => row.content.length));
ok(/Marsh Light/.test(told) && !/18:25/.test(told), 'the branch knows what was told by then');
done(lab);
