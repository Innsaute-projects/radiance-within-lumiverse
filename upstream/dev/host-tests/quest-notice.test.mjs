// The notice under a reply in which you accepted, completed or failed a quest, above that of Standing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, tick } from './st-sim.mjs';
import { chatPage } from './st-page.mjs';
import { normalizeState } from '../extension/ui/workspace-state.js';
import { getQuests, normalizeQuests, setQuests } from '../extension/ui/quest-model.js';
import { switchSystem } from '../extension/ui/system-switch.js';

const quest = (...lines) => `<Quests_Update>\n${lines.join('\n')}\n</Quests_Update>`, bond = (...lines) => `<Bonds_Update>\n${lines.join('\n')}\n</Bonds_Update>`;
const THINKS = '<NPC_Inner_Chatter>\nMira: Well then.\n</NPC_Inner_Chatter>';
const hidden = (...blocks) => `\n<!--\n${blocks.join('\n')}\n-->`;
// A story reply with these lines of Quests, and somebody's thought.
const tells = (...lines) => `She looks up.${hidden(...lines.length ? [quest(...lines)] : [], THINKS)}`;
const at = n => new Date(Date.parse('2026-03-01T09:00:00Z') + n * 60000).toISOString();
const said = (mes, n, name = 'Mira') => ({ name, is_user: false, is_system: false, mes, swipe_id: 0, swipes: [mes], swipe_info: [{ send_date: at(n), extra: {} }], send_date: at(n), extra: {} });
const you = (mes, n) => ({ name: 'Ari', is_user: true, is_system: false, mes, send_date: at(n), extra: {} });
const settle = () => tick(25);
// Each item is one story reply; you write between them.
const talk = (...replies) => replies.flatMap((mes, n) => [you('Go on.', n * 2), said(mes, n * 2 + 1)]);

const OFFER = tells('Offered: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3', 'Offered: The lost ring | Type: Task | From: Mira | Goal: Find the ring 0/1');
const TAKE = tells('Accepted: Wolf hunt (you shook on it)'), WON = tells('Completed: Wolf hunt | Reward: received | Why: Holt has the pelts'), LOST = tells('Failed: The lost ring (it is at the bottom of the lake)');
const GOING = tells('Progress: Wolf hunt | Goal: Wolves slain 1/3');
const TOOK = 'accepted: You’ve accepted Wolf hunt', DONE = 'completed: You’ve successfully completed Wolf hunt', FAIL = 'failed: You’ve failed The lost ring', RING = 'accepted: You’ve accepted The lost ring';
const TAKE_RING = tells('Accepted: The lost ring (you promised)');
const MET = `She nods.${hidden(bond('Mira.Known: Affection 38, Standing 23 (old friends)'), THINKS)}`, FAMILIAR = '+ Your standing with Mira has changed to Familiar';

async function open(chat = talk(OFFER, TAKE), values = {}, page = chatPage()) {
  const st = await boot(chat, { page }), bridge = await st.bridge();
  const state = { ...normalizeState(bridge.load() ?? bridge.fresh(), { strict: false, nativeMode: true }), nativeMode: true, host: {} };
  // As in the workspace, whose host is made anew with every change it hears of.
  const fresh = () => { state.host = {}; Object.defineProperty(state.host, 'quests', { get: () => bridge.readQuests() }); Object.defineProperty(state.host, 'bonds', { get: () => bridge.readBonds() }); };
  const save = async patch => { Object.assign(state.values, patch); bridge.save({ schemaVersion: 3, values: state.values, subtabs: {}, activeTab: 'quests' }); fresh(); await settle(); };
  fresh();
  await save({ 'questState.records': [], 'blockStack.order': ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'], ...values });
  // The Quests page: one quest changed by hand, added or (null) removed.
  const hand = async (title, patch = {}) => {
    fresh();
    const records = getQuests(state), was = records.find(item => item.title === title), rest = records.filter(item => item !== was);
    assert.ok(was || patch?.id, `${title} is in the journal`);
    setQuests(state, normalizeQuests(patch ? [{ ...was, title, ...patch }, ...rest] : rest, { strict: true }));
    await save();
  };
  const quests = () => { fresh(); return Object.fromEntries(getQuests(state).map(item => [item.title, item.status])); };
  // The notices of every message, by its place; only those that have any.
  const all = (read = page.questNotices) => Object.fromEntries(page.chat.children.map(row => [row.getAttribute('mesid'), read(row.getAttribute('mesid'))]).filter(([, list]) => list.length));
  const drop = async count => { st.chat.length -= count; await st.emit('MESSAGE_DELETED', st.chat.length); await settle(); };
  const done = () => { assert.deepEqual(st.errors, []); assert.ok(page.chat.children.every(row => row.querySelectorAll('.radiance-notices').length < 2)); st.host.dispose(); };
  return { st, page, bridge, state, save, hand, quests, all, drop, done, says: async (text, options = {}) => { await st.userSays('Go on.'); await st.generate('normal', { text, ...options }); await settle(); } };
}
// What stands in a message, from its text on.
const parts = (page, index) => page.row(index).querySelector('.mes_block').children.map(node => node.classes[0]).slice(1);
const isNew = (page, index) => /is-new/.test(page.row(index).querySelector('.radiance-notices')?.className ?? '');

test('Accepting, completing and failing a quest each have a notice under their reply, and nothing else does', async () => {
  const { page, says, all, quests, done } = await open();
  assert.deepEqual(all(), { 3: [TOOK] });
  assert.deepEqual(parts(page, 3), ['mes_text', 'mes_media_wrapper', 'radiance-notices', 'radiance-cstate']);
  assert.deepEqual(parts(page, 1), ['mes_text', 'mes_media_wrapper', 'radiance-cstate'], 'an offer is no news');
  await says(GOING);
  await says(tells('Progress: Wolf hunt | Goal: Wolves slain 3/3'));
  assert.equal(quests()['Wolf hunt'], 'ready');
  assert.deepEqual(all(), { 3: [TOOK] }, 'progress and every goal met are no news');
  await says(WON);
  assert.deepEqual(all(), { 3: [TOOK], 9: [DONE] });
  await says(TAKE_RING); await says(LOST);
  assert.deepEqual(all(), { 3: [TOOK], 9: [DONE], 11: [RING], 13: [FAIL] });
  // Given up, turned down, and a chore.
  await says(tells('Accepted: Mend the fence | Type: Task | From: Holt | Goal: Fence mended 0/1', 'Offered: Feed the hens | Type: Task | From: Holt | Goal: Hens fed 0/1'));
  await says(tells('Abandoned: Mend the fence (no time)', 'Declined: Feed the hens (no)'));
  await says(tells('Accepted: Wash the dishes | Type: Chore | From: Mira | Goal: Dishes washed 0/1'));
  await says(tells('Completed: Wash the dishes'));
  assert.deepEqual(all(), { 3: [TOOK], 9: [DONE], 11: [RING], 13: [FAIL], 15: ['accepted: You’ve accepted Mend the fence'] });
  done();
  assert.equal(page.chat.querySelectorAll('.radiance-notices').length, 0, 'gone with the extension');
});

test('Several quests in one reply have a notice each, in its order, above those of Standing and the bar', async () => {
  const chat = talk(OFFER, MET, `She nods.${hidden(bond('Mira.Standing: +3 (you kept your word)'), quest('Accepted: The lost ring (you promised)', 'Accepted: Wolf hunt (you shook on it)'), THINKS)}`);
  const { st, page, all, says, done } = await open(chat);
  assert.deepEqual(page.questNotices(5), [RING, TOOK]);
  assert.deepEqual(all(page.notices), { 5: [FAMILIAR] });
  assert.deepEqual(page.row(5).querySelector('.radiance-notices').children.map(node => node.classes[0]), ['radiance-quest-notice', 'radiance-quest-notice', 'radiance-notice']);
  assert.deepEqual(parts(page, 5).slice(-2), ['radiance-notices', 'radiance-cstate']);
  // Nothing but its words: no picture, no tooltip.
  const node = page.row(5).querySelector('.radiance-quest-notice');
  assert.deepEqual([...node.all()].map(item => item.tagName), ['SPAN', 'B']); assert.equal(node.getAttribute('title'), null);
  await says(tells('Completed: Wolf hunt', 'Failed: The lost ring (it is gone)'));
  assert.deepEqual(page.questNotices(7), [DONE, FAIL]);
  // One quest that is taken on and over in the same reply: as the reply left it.
  await st.generate('regenerate', { text: tells('Accepted: Carry the crate | Type: Task | From: Holt | Goal: Crate carried 0/1', 'Completed: Carry the crate') }); await settle();
  assert.deepEqual(page.questNotices(7), ['completed: You’ve successfully completed Carry the crate']);
  done();
});

test('Switched off, taken out of the stack or hidden there is no notice, and each brings them back', async () => {
  const { page, state, save, all, done } = await open(talk(OFFER, TAKE, WON)), both = { 3: [TOOK], 5: [DONE] };
  assert.deepEqual(all(), both);
  await save({ 'questState.tracking': false });
  assert.deepEqual(all(), {}); assert.equal(page.chat.querySelectorAll('.radiance-notices').length, 0);
  assert.equal(page.bars(), '-c-c-O', 'the bars stay');
  await save({ 'questState.tracking': true });
  assert.deepEqual(all(), both);
  // The switch on its page, which takes the replies in first.
  switchSystem(state, 'quests', false); await save();
  assert.deepEqual(all(), {});
  switchSystem(state, 'quests', true); await save();
  assert.deepEqual(all(), both);
  await save({ 'blockStack.overrides.quests.visibility': 'hidden' });
  assert.deepEqual(all(), {});
  await save({ 'blockStack.overrides.quests.visibility': 'open' });
  assert.deepEqual(all(), both);
  await save({ 'blockStack.order': ['world', 'bonds', 'chatter'] });
  assert.deepEqual(all(), {});
  await save({ 'blockStack.order': ['world', 'quests', 'bonds', 'chatter'] });
  assert.deepEqual(all(), both);
  for (const index of [3, 5]) assert.deepEqual(parts(page, index).slice(-2), ['radiance-notices', 'radiance-cstate']);
  done();
});

test('Without Bonds and Character thoughts, and with the bars in the window, the notices stand alone', async () => {
  const { st, page, bridge, save, says, all, done } = await open(talk(OFFER, TAKE), { 'blockStack.order': ['world', 'quests'] });
  assert.equal(page.bars(), '----');
  assert.deepEqual(all(), { 3: [TOOK] });
  await says(WON);
  assert.deepEqual(all(), { 3: [TOOK], 5: [DONE] });
  assert.ok(isNew(page, 5));
  await st.swipeNew({ text: tells() }); await settle();
  assert.deepEqual(all(), { 3: [TOOK] });
  await save({ 'blockStack.order': ['world', 'quests', 'bonds', 'chatter'] });
  await st.swipeTo(0); await settle();
  bridge.setDock({ people: 'window' }); await settle();
  assert.equal(page.bars(), '------');
  assert.deepEqual(all(), { 3: [TOOK], 5: [DONE] });
  await says(TAKE_RING);
  assert.deepEqual(all(), { 3: [TOOK], 5: [DONE], 7: [RING] });
  bridge.setDock({ people: 'reply' }); await settle();
  for (const index of [3, 5, 7]) assert.deepEqual(parts(page, index).slice(-2), ['radiance-notices', 'radiance-cstate']);
  assert.deepEqual(all(), { 3: [TOOK], 5: [DONE], 7: [RING] });
  done();
});

test('While a reply is written it has no notice, and each version of it has its own', async () => {
  const { st, page, says, all, done } = await open(), seen = [], write = st.saveReply;
  st.saveReply = async function (...args) { const result = await write.apply(this, args); if (args[2]) { st.ctx.streamingProcessor.messageId = st.chat.length - 1; page.draw(); await st.emit('MESSAGE_UPDATED', st.chat.length - 1); await settle(); seen.push(all()); } return result; };
  await says(WON);
  assert.deepEqual(seen.splice(0), [{ 3: [TOOK] }]);
  assert.deepEqual(page.questNotices(5), [DONE]); assert.ok(isNew(page, 5));
  await st.swipeNew({ text: tells('Failed: Wolf hunt (they got away)') }); await settle();
  assert.deepEqual(seen.splice(0), [{ 3: [TOOK] }], 'nothing of the version before it while it is written');
  assert.deepEqual(page.questNotices(5), ['failed: You’ve failed Wolf hunt']); assert.ok(isNew(page, 5));
  await st.swipeNew({ text: tells() }); await settle();
  assert.deepEqual(page.questNotices(5), []);
  await st.swipeTo(0); await settle(); assert.deepEqual(page.questNotices(5), [DONE]);
  await st.swipeTo(1); await settle(); assert.deepEqual(page.questNotices(5), ['failed: You’ve failed Wolf hunt']);
  await st.swipeTo(2); await settle(); assert.deepEqual(all(), { 3: [TOOK] });
  // Written again, and continued: what it did already stands, once.
  seen.length = 0;
  await st.generate('regenerate', { text: WON }); await settle();
  assert.deepEqual([seen.splice(0), page.questNotices(5)], [[{ 3: [TOOK] }], [DONE]]);
  await st.generate('continue', { text: ' And more.' }); await settle();
  assert.deepEqual([seen.splice(0), page.questNotices(5)], [[{ 3: [TOOK] }], [DONE]]);
  await st.generate('continue', { text: hidden(quest('Accepted: The lost ring (you promised)')) }); await settle();
  assert.deepEqual(page.questNotices(5), [DONE, RING]);
  // Stopped halfway, and not streamed.
  await says(`${LOST}${' '.repeat(600)}`, { stop: 'mid' });
  assert.deepEqual(page.questNotices(7), [FAIL]);
  await st.generate('regenerate', { text: LOST, streaming: false }); await settle();
  assert.deepEqual(page.questNotices(7), [FAIL]);
  done();
});

test('A notice comes in once, under the reply that was just written', async () => {
  const { st, page, save, says, done } = await open();
  await says(WON);
  assert.ok(isNew(page, 5));
  const node = page.row(5).querySelector('.radiance-notices'), first = node.children[0];
  for (let i = 0; i < 3; i++) { await st.emit('MESSAGE_UPDATED', 5); await save(); page.draw(); await settle(); }
  assert.equal(page.row(5).querySelector('.radiance-notices').children[0], first, 'not drawn again');
  // Gone and back.
  await save({ 'questState.tracking': false }); await save({ 'questState.tracking': true });
  assert.deepEqual([page.questNotices(5), isNew(page, 5)], [[DONE], false]);
  // The next reply does not bring the one before it in again.
  await says(TAKE_RING);
  assert.deepEqual([isNew(page, 5), isNew(page, 7)], [false, true]);
  // SillyTavern draws the chat anew.
  page.chat.replaceChildren(); page.draw(); await settle();
  assert.deepEqual([page.questNotices(3), page.questNotices(5), page.questNotices(7)], [[TOOK], [DONE], [RING]]);
  assert.deepEqual([3, 5, 7].map(index => isNew(page, index)), [false, false, false]);
  done();
});

test('Editing a reply, deleting the last ones and one in the middle, and another chat leave each reply with its own', async () => {
  const { st, page, all, drop, done } = await open(talk(OFFER, TAKE, TAKE_RING, WON, LOST));
  const five = { 3: [TOOK], 5: [RING], 7: [DONE], 9: [FAIL] };
  assert.deepEqual(all(), five);
  // Its words only, then what it says of the quest.
  st.chat[7].mes = WON.replace('She looks up.', 'She smiles.'); await st.emit('MESSAGE_EDITED', 7); await st.emit('MESSAGE_UPDATED', 7); await settle();
  assert.deepEqual(all(), five);
  st.chat[7].mes = tells(); await st.emit('MESSAGE_UPDATED', 7); await settle();
  assert.deepEqual(all(), { 3: [TOOK], 5: [RING], 9: [FAIL] });
  st.chat[7].mes = WON; await st.emit('MESSAGE_UPDATED', 7); await settle();
  assert.deepEqual(all(), five);
  st.chat.splice(4, 2); await st.emit('MESSAGE_DELETED', 8); await settle();
  // Without the reply that took the ring on, it was only offered: what lapses then is not failed by you.
  assert.deepEqual(all(), { 3: [TOOK], 5: [DONE] });
  await drop(1); assert.deepEqual(all(), { 3: [TOOK], 5: [DONE] });
  await drop(4); assert.deepEqual(all(), {});
  st.ctx.chatId = 'chat-2'; st.ctx.chat.splice(0, 9, ...talk(OFFER, TAKE_RING)); await st.emit('CHAT_CHANGED', 'chat-2'); await settle();
  assert.deepEqual(all(), { 3: [RING] });
  done();
});

test('What you set by hand on the Quests page is no notice, and takes none away', async () => {
  const { hand, says, quests, all, done } = await open(talk(OFFER, tells(), TAKE));
  assert.deepEqual(all(), { 5: [TOOK] });
  // Accepted, completed, failed and added by hand, at a reply that did something and at one that did not.
  await hand('The lost ring', { status: 'active' });
  assert.equal(quests()['The lost ring'], 'active');
  assert.deepEqual(all(), { 5: [TOOK] });
  await hand('The lost ring', { status: 'failed' });
  await hand('Wolf hunt', { status: 'completed', objectives: [{ id: 'g1', text: 'Wolves slain', current: 3, target: 3 }] });
  assert.deepEqual(all(), { 5: [TOOK] });
  await hand('Find a room', { id: 'quest_own', kind: 'task', giver: { kind: 'other', name: 'Me' }, status: 'active', objectives: [{ id: 'g1', text: 'A room', current: 0, target: 1 }], reward: { mode: 'none' } });
  assert.deepEqual(all(), { 5: [TOOK] });
  // The story goes on from there.
  await hand('Wolf hunt', { status: 'active', objectives: [{ id: 'g1', text: 'Wolves slain', current: 2, target: 3 }] });
  await says(tells('Completed: Find a room', 'Completed: Wolf hunt'));
  assert.deepEqual(all(), { 5: [TOOK], 7: ['completed: You’ve successfully completed Find a room', DONE] });
  done();
});

test('After the page took the replies in, swiping, writing again, going on and deleting count as before', async () => {
  const { st, page, hand, says, quests, all, drop, done } = await open(talk(OFFER, TAKE, TAKE_RING));
  await says(WON);
  const now = { 3: [TOOK], 5: [RING], 7: [DONE] };
  await hand('The lost ring', { notes: 'It is silver.' });
  assert.deepEqual(all(), now);
  await st.swipeNew({ text: LOST }); await settle();
  assert.deepEqual(all(), { ...now, 7: [FAIL] });
  await st.swipeTo(0); await settle();
  assert.deepEqual(all(), now);
  // Taken in again with the other version, and back.
  await st.swipeTo(1); await settle(); await hand('Wolf hunt', { notes: 'Three of them.' });
  assert.deepEqual(all(), { ...now, 7: [FAIL] });
  await st.swipeTo(0); await settle();
  assert.deepEqual(all(), now); assert.equal(quests()['Wolf hunt'], 'completed');
  await hand('Wolf hunt', { notes: 'Four.' });
  await st.generate('continue', { text: hidden(quest('Failed: The lost ring (it sank)')) }); await settle();
  assert.deepEqual(all(), { ...now, 7: [DONE, FAIL] });
  await st.generate('regenerate', { text: tells() }); await settle();
  assert.deepEqual(all(), { 3: [TOOK], 5: [RING] });
  await st.generate('regenerate', { text: LOST }); await settle();
  assert.deepEqual(all(), { ...now, 7: [FAIL] });
  // The last one, then two more, and others in their place.
  await hand('Wolf hunt', { notes: 'Five.' });
  await drop(2);
  assert.deepEqual(all(), { 3: [TOOK], 5: [RING] });
  await says(WON);
  assert.deepEqual(all(), now);
  await drop(4);
  assert.deepEqual(all(), { 3: [TOOK] });
  await says(GOING); assert.deepEqual(all(), { 3: [TOOK] });
  await says(WON); assert.deepEqual(all(), { 3: [TOOK], 7: [DONE] });
  done();
});

test('A message deleted between replies the page took in moves no notice to another reply', async () => {
  const five = [OFFER, TAKE, TAKE_RING, tells(), WON, LOST], before = { 3: [TOOK], 5: [RING], 9: [DONE], 11: [FAIL] };
  const { st, page, hand, says, all, done } = await open(talk(...five));
  await hand('Wolf hunt', { notes: 'Three of them.' });
  assert.deepEqual(all(), before);
  // One line of yours, then a whole reply with the line before it.
  st.chat.splice(6, 1); await st.emit('MESSAGE_DELETED', 11); await settle();
  assert.deepEqual(all(), { 3: [TOOK], 5: [RING], 8: [DONE], 10: [FAIL] });
  st.chat.splice(4, 2); await st.emit('MESSAGE_DELETED', 9); await settle();
  assert.deepEqual(all(), { 3: [TOOK], 6: [DONE], 8: [FAIL] });
  // Taken in again, with a new reply at a number an entry had before.
  await says(tells('Accepted: Mend the fence | Type: Task | From: Holt | Goal: Fence mended 0/1')); await hand('Wolf hunt', { notes: 'Four.' });
  const now = { 3: [TOOK], 6: [DONE], 8: [FAIL], 10: ['accepted: You’ve accepted Mend the fence'] };
  assert.deepEqual(all(), now);
  assert.deepEqual(parts(page, 6).slice(-2), ['radiance-notices', 'radiance-cstate']);
  // Drawn anew, as after a visit to another chat.
  const kept = [...st.chat]; st.ctx.chat.splice(0, kept.length); page.draw(); await settle(); st.ctx.chat.push(...kept.map(item => structuredClone(item))); await st.emit('CHAT_CHANGED', 'chat-1'); await settle();
  assert.deepEqual(all(), now);
  done();
});

test('Quests a page took in before their entries knew their reply keep their notices', async () => {
  const { state, hand, save, all, done } = await open(talk(OFFER, TAKE, WON));
  await hand('The lost ring', { notes: 'It is silver.' });
  const without = value => JSON.parse(JSON.stringify(value), (key, item) => key === 'reply' ? undefined : item);
  assert.match(JSON.stringify(state.values['questState.records']), /"reply":"q/);
  await save({ 'questState.records': without(state.values['questState.records']), 'questState.before': without(state.values['questState.before']) });
  assert.deepEqual(all(), { 3: [TOOK], 5: [DONE] });
  done();
});

test('Saving the page leaves two quests of one reply in their order', async () => {
  const both = tells('Accepted: The lost ring (you promised)', 'Accepted: Wolf hunt (you shook on it)');
  const { page, hand, says, all, done } = await open(talk(OFFER, both));
  assert.deepEqual(all(), { 3: [RING, TOOK] });
  for (const title of ['The lost ring', 'Wolf hunt', 'The lost ring']) { await hand(title, { notes: `Seen to ${title}.` }); assert.deepEqual(all(), { 3: [RING, TOOK] }); }
  await says(GOING); await hand('The lost ring', { notes: 'Later.' });
  assert.deepEqual(all(), { 3: [RING, TOOK] });
  assert.equal(page.row(3).querySelectorAll('.radiance-quest-notice').length, 2);
  done();
});

test('The other notice of a reply does not come in again when Quests goes off and on', async () => {
  const chat = talk(OFFER, MET);
  const { page, says, save, all, done } = await open(chat);
  await says(`She nods.${hidden(bond('Mira.Standing: +3 (you kept your word)'), quest('Accepted: Wolf hunt (you shook on it)'), THINKS)}`);
  assert.deepEqual([page.questNotices(5), page.notices(5), isNew(page, 5)], [[TOOK], [FAMILIAR], true]);
  await save({ 'questState.tracking': false });
  assert.deepEqual([page.questNotices(5), page.notices(5), isNew(page, 5)], [[], [FAMILIAR], false]);
  await save({ 'questState.tracking': true });
  assert.deepEqual([page.questNotices(5), page.notices(5), isNew(page, 5)], [[TOOK], [FAMILIAR], false]);
  assert.deepEqual(all(), { 5: [TOOK] });
  done();
});

test('A title is text, whoever wrote it, and a notice says the one the quest has now', async () => {
  const { page, hand, all, done } = await open();
  await hand('Wolf hunt', { title: '<img src=x onerror=alert(1)> "Wolves" & <b>co</b>' });
  assert.deepEqual(all(), { 3: ['accepted: You’ve accepted <img src=x onerror=alert(1)> "Wolves" & <b>co</b>'] });
  const node = page.row(3).querySelector('.radiance-quest-notice');
  assert.equal(node.querySelectorAll('img').length, 0); assert.equal(node.querySelectorAll('b').length, 1);
  // Made a chore by hand, it is no news any more; taken out of the journal, neither.
  await hand('<img src=x onerror=alert(1)> "Wolves" & <b>co</b>', { title: 'Wolf hunt', kind: 'chore' });
  assert.deepEqual(all(), {});
  await hand('Wolf hunt', { kind: 'quest' }); assert.deepEqual(all(), { 3: [TOOK] });
  await hand('Wolf hunt', null); assert.deepEqual(all(), {});
  done();
});

test('In a group each reply has the notices of its own quests; one hidden from the AI keeps them, a note has none', async () => {
  const note = { name: 'System', is_user: false, is_system: true, mes: `A note.${hidden(quest('Failed: Wolf hunt (it rained)'))}`, extra: { type: 'comment' }, send_date: at(9) };
  const { st, page, hand, all, done } = await open([you('Hello.', 0), said(OFFER, 1), said(TAKE, 2, 'Tomas'), said(TAKE_RING, 3, 'Rem'), note, said(WON, 5, 'Tomas')]), each = { 2: [TOOK], 3: [RING], 5: [DONE] };
  assert.deepEqual(all(), each);
  st.chat[2].is_system = true; page.draw(); await settle();
  assert.deepEqual(all(), each);
  await hand('Wolf hunt', { notes: 'x' });
  assert.deepEqual(all(), each);
  st.chat[2].is_system = false; page.draw(); await settle();
  assert.deepEqual(all(), each);
  done();
});

test('More messages above bring their notices, and those that stand there are not drawn again', async () => {
  const page = chatPage(); page.from = 4;
  const { all, done } = await open(talk(OFFER, TAKE, WON), {}, page), node = page.row(5).querySelector('.radiance-notices');
  assert.deepEqual(all(), { 5: [DONE] });
  page.from = 0; page.draw(); await settle();
  assert.deepEqual(all(), { 3: [TOOK], 5: [DONE] });
  assert.equal(page.row(5).querySelector('.radiance-notices'), node);
  assert.ok(!isNew(page, 3));
  done();
});

test('The notices leave the bars, the messages and what the AI receives as they are', async () => {
  const chat = () => talk(OFFER, TAKE, WON), look = async off => {
    const { st, page, state, hand, save, all, done } = await open(chat()), sent = [];
    await hand('Wolf hunt', { notes: 'Three of them.' });
    // Off, but for the prompt, as if there were no notices.
    if (off) { await save({ 'blockStack.overrides.quests.visibility': 'hidden' }); assert.deepEqual(all(), {}); } else assert.deepEqual(Object.keys(all()), ['3', '5']);
    page.head(3).click(); await settle();
    const bars = [1, 3, 5].map(index => page.bar(index).innerHTML + page.bar(index).querySelector('.radiance-cstate-body').innerHTML), before = JSON.stringify(st.chat);
    Object.assign(st.ctx, { mainApi: 'openai', chatCompletionSettings: { preset_settings_openai: 'Radiance Within Live' }, getPresetManager: () => ({ getSelectedPresetName: () => 'Radiance Within Live', getCompletionPresetByName: () => ({}) }) });
    st.ctx.setExtensionPrompt = (key, text) => { if (text) sent.push([key, text]); };
    await st.emit('GENERATION_STARTED', 'normal', {}, false); await settle(); await st.emit('CHAT_COMPLETION_SETTINGS_READY', { type: 'normal' }); await settle();
    assert.equal(JSON.stringify(st.chat), before);
    assert.match(JSON.stringify(sent), /Current_Quests|Quests_Update/);
    assert.doesNotMatch(JSON.stringify(sent), /You’ve|radiance-quest|q[0-9a-f]{16}/);
    assert.ok(state.values['questState.records'].length); done();
    return { bars, open: page.bars(), sent: JSON.stringify(sent.filter(([key]) => /quests/.test(key))) };
  };
  assert.deepEqual(await look(false), await look(true));
});

test('A chat of 300 replies stays fast: the quests are read once for each change of the story', async t => {
  const name = n => `The ${['wolves', 'letters', 'lanterns', 'bridges'][n % 4]} of ${['Holt', 'Mira', 'Otto'][n % 3]}, ${n}`;
  const chat = talk(...Array.from({ length: 300 }, (_, i) => { const n = Math.floor(i / 10), step = i % 10; return step === 0 ? tells(`Offered: ${name(n)} | Type: Quest | From: Holt | Goal: Steps taken 0/9`) : step === 1 ? tells(`Accepted: ${name(n)} (you agreed)`) : step === 9 ? tells(`Completed: ${name(n)}`) : tells(`Progress: ${name(n)} | Goal: Steps taken ${step}/9`); }));
  const { st, page, save, hand, all, done } = await open(chat), frames = [];
  assert.equal(Object.keys(all()).length, 60);
  st.hostWindow.requestAnimationFrame = run => setTimeout(() => { const from = performance.now(); run(); frames.push(performance.now() - from); }, 0);
  const middle = list => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const change = async () => { frames.length = 0; for (let i = 0; i < 5; i++) { st.chat.at(-1).mes += ' '; await st.emit('MESSAGE_UPDATED', 599); await settle(); } return middle(frames); };
  const idle = async () => { frames.length = 0; for (let i = 0; i < 5; i++) { page.row(1).setAttribute('is_system', 'false'); await settle(); } return middle(frames); };
  await change();
  const on = [await change(), await idle()];
  await hand(name(29), { notes: 'x' }); const taken = [await change(), await idle()];
  await save({ 'questState.tracking': false }); const off = [await change(), await idle()];
  t.diagnostic(`ms per frame [after a change, idle]: with notices ${on.map(Math.round)}, taken in ${taken.map(Math.round)}, without ${off.map(Math.round)}`);
  for (const [i, limit] of [150, 60].entries()) for (const time of [on[i], taken[i]]) assert.ok(time - off[i] < limit, `${time} ms against ${off[i]} ms`);
  done();
});

test('What the newest reply said of an older quest leaves with it, also from the notice of that quest', async () => {
  const { st, hand, all, done } = await open(talk(OFFER, TAKE, tells('Updated: Wolf hunt → The great hunt'))), renamed = 'accepted: You’ve accepted The great hunt';
  await hand('The lost ring', { notes: 'It is silver.' });
  assert.deepEqual(all(), { 3: [renamed] }, 'the title the journal has now');
  await st.swipeNew({ text: tells() }); await settle();
  assert.deepEqual(all(), { 3: [TOOK] });
  await st.swipeTo(0); await settle();
  assert.deepEqual(all(), { 3: [renamed] });
  done();
});
