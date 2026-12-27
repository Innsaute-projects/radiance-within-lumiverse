// The notice under a reply that changed a title of Standing, above the Character State bar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot, tick } from './st-sim.mjs';
import { chatPage } from './st-page.mjs';
import { normalizeState } from '../extension/ui/workspace-state.js';
import { handleBondsAction } from '../extension/ui/bonds-panels.js';
import { switchSystem } from '../extension/ui/system-switch.js';

const hidden = (...blocks) => `\n<!--\n${blocks.join('\n')}\n-->`;
const bond = (...lines) => `<Bonds_Update>\n${lines.join('\n')}\n</Bonds_Update>`, thinks = (...lines) => `<NPC_Inner_Chatter>\n${lines.join('\n')}\n</NPC_Inner_Chatter>`;
// A story reply with these lines of Bonds, and somebody's thought.
const tells = (...lines) => `She looks up.${hidden(...lines.length ? [bond(...lines)] : [], thinks('Mira: Well then.'))}`;
const at = n => new Date(Date.parse('2026-03-01T09:00:00Z') + n * 60000).toISOString();
const said = (mes, n, name = 'Mira') => ({ name, is_user: false, is_system: false, mes, swipe_id: 0, swipes: [mes], swipe_info: [{ send_date: at(n), extra: {} }], send_date: at(n), extra: {} });
const you = (mes, n) => ({ name: 'Ari', is_user: true, is_system: false, mes, send_date: at(n), extra: {} });
const settle = () => tick(25);

const MET = tells('Mira.Known: Affection 38, Standing 23 (old friends)', 'Tomas.Known: Affection 12, Standing 24 (from the road)', 'Rem.Known: Affection 12, Standing -23 (you broke her fence)');
const UP = tells('Mira.Standing: +3 (you kept your word)'), DOWN = tells('Rem.Standing: -3 (you laughed at her)');
const FAMILIAR = '+ Your standing with Mira has changed to Familiar', DISLIKED = '- Your standing with Rem has changed to Disliked';
// Each item is one story reply; you write between them.
const talk = (...replies) => replies.flatMap((mes, n) => [you('Go on.', n * 2), said(mes, n * 2 + 1)]);

async function open(chat = talk(MET, UP), values = {}) {
  const page = chatPage(), st = await boot(chat, { page }), bridge = await st.bridge();
  const state = { ...normalizeState(bridge.load() ?? bridge.fresh(), { strict: false, nativeMode: true }), nativeMode: true, host: {} };
  Object.defineProperty(state.host, 'bonds', { get: () => bridge.readBonds() });
  const save = async patch => { Object.assign(state.values, patch); bridge.save({ schemaVersion: 3, values: state.values, subtabs: {}, activeTab: 'world' }); await settle(); };
  await save({ 'blockStack.order': ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'], ...values });
  // The Bonds page: api for its buttons, set() for its editor.
  const api = { state, changed() {}, render() {}, closeModal() {}, modal() {}, toast() {} };
  const set = async (name, field, was, value) => {
    const dialog = { querySelector: selector => selector === '[data-person]' ? { dataset: { person: name } } : /bond-name/.test(selector) ? { value: name } : null, querySelectorAll: () => [{ dataset: { bondField: field, was: String(was) }, value: String(value) }] };
    handleBondsAction('bonds:person-save', { dataset: {}, closest: () => dialog }, api);
    await save();
  };
  // Everything a story reply is sent.
  Object.assign(st.ctx, { mainApi: 'openai', chatCompletionSettings: { preset_settings_openai: 'Radiance Within Live' }, getPresetManager: () => ({ getSelectedPresetName: () => 'Radiance Within Live', getCompletionPresetByName: () => ({}) }) });
  const asked = async () => { const sent = []; st.ctx.setExtensionPrompt = (key, text) => { if (text) sent.push([key, text]); }; await st.emit('GENERATION_STARTED', 'normal', {}, false); await settle(); await st.emit('CHAT_COMPLETION_SETTINGS_READY', { type: 'normal' }); await settle(); return JSON.stringify(sent); };
  // The notices of every message, by its place; only those that have any.
  const all = () => Object.fromEntries(page.chat.children.map(row => [row.getAttribute('mesid'), page.notices(row.getAttribute('mesid'))]).filter(([, list]) => list.length));
  const done = () => { assert.deepEqual(st.errors, []); st.host.dispose(); };
  return { st, page, bridge, state, save, set, api, asked, all, done, says: async (text, options = {}) => { await st.userSays('Go on.'); await st.generate('normal', { text, ...options }); await settle(); } };
}
// What stands in a message, from its text on.
const parts = (page, index) => page.row(index).querySelector('.mes_block').children.map(node => node.classes[0]).slice(1);

test('A reply that changed a title says so between its text and its bar; points alone and a first impression say nothing', async () => {
  const { st, page, all, says, done } = await open(talk(MET, UP));
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  assert.deepEqual(parts(page, 3), ['mes_text', 'mes_media_wrapper', 'radiance-notices', 'radiance-cstate']);
  // A first impression begins with a title, it does not change one.
  assert.deepEqual(parts(page, 1), ['mes_text', 'mes_media_wrapper', 'radiance-cstate']);
  // Points within a title, up and down.
  await says(tells('Mira.Standing: +2 (you helped her)'));
  await says(tells('Mira.Standing: -1 (you were late)'));
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  // A fall, with the bar closed.
  await says(DOWN);
  assert.deepEqual(all(), { 3: [FAMILIAR], 9: [DISLIKED] });
  page.head(9).click(); await settle();
  assert.deepEqual([page.notices(9), parts(page, 9).slice(-2)], [[DISLIKED], ['radiance-notices', 'radiance-cstate']]);
  assert.match(page.row(9).querySelector('.radiance-notice').getAttribute('title'), /^Was Stranger\. you laughed at her$/);
  // A reply that says nothing of Bonds.
  await says('She waits.');
  assert.deepEqual(all(), { 3: [FAMILIAR], 9: [DISLIKED] });
  st.host.dispose();
  assert.equal(page.chat.querySelectorAll('.radiance-notices').length, 0);
  assert.deepEqual(st.errors, []);
});

test('Several people in one reply: who came to the same title from the same side shares a notice', async () => {
  const { page, done } = await open(talk(MET, tells('Mira.Standing: +3 (you kept your word)', 'Rem.Standing: -3 (you laughed at her)', 'Tomas.Standing: +1 (you paid him)')));
  assert.deepEqual(page.notices(3), ['+ Your standing with Mira and Tomas has changed to Familiar', DISLIKED]);
  assert.equal(page.row(3).querySelector('.radiance-notice').getAttribute('title'), 'Mira: was Stranger. you kept your word\nTomas: was Stranger. you paid him');
  done();
});

test('A rise and a fall that take each other back in one reply are no notice; what cannot be forgiven is one, two titles down', async () => {
  const { page, says, all, done } = await open(talk(MET, tells('Tomas.Standing: +3 (you paid him)', 'Tomas.Standing: -3 (you took it back)')));
  assert.deepEqual(all(), {});
  await says(tells('Mira.Standing: -60 unforgivable (you burned her house)'));
  assert.deepEqual(all(), { 5: ['- Your standing with Mira has changed to Distrusted'] });
  await says(tells('Tomas.Standing: +25 major (you saved his life)'));
  assert.deepEqual(page.notices(7), ['+ Your standing with Tomas has changed to Familiar']);
  done();
});

test('Without Standing, without Bonds and with its block hidden or taken out there is no notice, and each brings them back', async () => {
  const { page, state, save, api, all, done } = await open(talk(MET, UP, DOWN)), both = { 3: [FAMILIAR], 5: [DISLIKED] };
  assert.deepEqual(all(), both);
  // The switch on the Bonds page.
  handleBondsAction('bonds:standing', { dataset: {} }, api); await save();
  assert.equal(state.values['bonds.standing'].on, false);
  assert.deepEqual(all(), {}); assert.equal(page.chat.querySelectorAll('.radiance-notices').length, 0);
  assert.equal(page.bars(), '-c-c-O', 'the bars stay');
  handleBondsAction('bonds:standing', { dataset: {} }, api); await save();
  assert.deepEqual(all(), both);
  switchSystem(state, 'bonds', false); await save();
  assert.deepEqual(all(), {});
  switchSystem(state, 'bonds', true); await save();
  assert.deepEqual(all(), both);
  await save({ 'blockStack.overrides.bonds.visibility': 'hidden' });
  assert.deepEqual(all(), {});
  await save({ 'blockStack.overrides.bonds.visibility': 'open' });
  assert.deepEqual(all(), both);
  await save({ 'blockStack.order': ['world', 'chatter'] });
  assert.deepEqual(all(), {});
  await save({ 'blockStack.order': ['world', 'bonds'] });
  assert.deepEqual(all(), both);
  for (const index of [3, 5]) assert.deepEqual(parts(page, index).slice(-2), ['radiance-notices', 'radiance-cstate']);
  done();
});

test('Switched off while the bars are in the window, the notices go too; a change meanwhile is there when it is back on', async () => {
  const { page, bridge, api, save, says, all, done } = await open(talk(MET, UP));
  bridge.setDock({ people: 'window' }); await settle();
  assert.equal(page.bars(), '----');
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  assert.equal(parts(page, 3).at(-1), 'radiance-notices');
  await says(DOWN);
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED] });
  handleBondsAction('bonds:standing', { dataset: {} }, api); await save();
  assert.deepEqual(all(), {});
  await says(tells('Tomas.Trust: +1 (you paid)'));
  assert.deepEqual(all(), {});
  handleBondsAction('bonds:standing', { dataset: {} }, api); await save();
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED] });
  // Under the replies again, the bars come under the notices that stand there.
  bridge.setDock({ people: 'reply' }); await settle();
  for (const index of [3, 5]) assert.deepEqual(parts(page, index).slice(-2), ['radiance-notices', 'radiance-cstate']);
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED] });
  done();
});

test('While a reply is written it has no notice, and each version of it has its own', async () => {
  const { st, page, says, all, done } = await open(), seen = [], write = st.saveReply;
  st.saveReply = async function (...args) { const result = await write.apply(this, args); if (args[2]) { page.draw(); await settle(); seen.push(all()); } return result; };
  await says(DOWN);
  assert.deepEqual(seen.splice(0), [{ 3: [FAMILIAR] }]);
  assert.deepEqual(page.notices(5), [DISLIKED]);
  assert.match(page.row(5).querySelector('.radiance-notices').className, /is-new/);
  // Another version, that says something else, and one that says nothing.
  await st.swipeNew({ text: tells('Tomas.Standing: +2 (you paid him)') }); await settle();
  assert.deepEqual(seen.splice(0), [{ 3: [FAMILIAR] }], 'nothing of the version before it while it is written');
  assert.deepEqual(page.notices(5), ['+ Your standing with Tomas has changed to Familiar']);
  await st.swipeNew({ text: tells() }); await settle();
  assert.deepEqual(page.notices(5), []);
  await st.swipeTo(0); await settle();
  assert.deepEqual(page.notices(5), [DISLIKED]);
  await st.swipeTo(1); await settle();
  assert.deepEqual(page.notices(5), ['+ Your standing with Tomas has changed to Familiar']);
  assert.deepEqual(parts(page, 5).slice(-2), ['radiance-notices', 'radiance-cstate']);
  // Written again.
  seen.length = 0;
  await st.generate('regenerate', { text: DOWN }); await settle();
  assert.deepEqual([seen.splice(0), page.notices(5)], [[{ 3: [FAMILIAR] }], [DISLIKED]]);
  // Continued: what it did already stands, once.
  await st.generate('continue', { text: ' And more.' }); await settle();
  assert.deepEqual(page.notices(5), [DISLIKED]);
  // Continued with an update of its own, which counts on top.
  await st.generate('continue', { text: hidden(bond('Mira.Standing: -3 (you teased her)')) }); await settle();
  assert.deepEqual(page.notices(5), ['- Your standing with Mira has changed to Stranger', DISLIKED]);
  // Stopped halfway, and not streamed.
  await says(`${tells('Rem.Standing: +3 (you said sorry)')}${' '.repeat(600)}`, { stop: 'mid' });
  assert.deepEqual(page.notices(7), ['+ Your standing with Rem has changed to Stranger']);
  await says(DOWN, { streaming: false });
  assert.deepEqual(page.notices(9), [DISLIKED]);
  done();
});

test('Editing an older reply, deleting one and another chat leave each reply with what is so now', async () => {
  const { st, page, all, done } = await open(talk(MET, UP, DOWN));
  // Met with more: the rise is within a title now.
  st.chat[1].mes = MET.replace('Standing 23', 'Standing 30'); await st.emit('MESSAGE_EDITED', 1); await st.emit('MESSAGE_UPDATED', 1); await settle();
  assert.deepEqual(all(), { 5: [DISLIKED] });
  st.chat[1].mes = MET; await st.emit('MESSAGE_UPDATED', 1); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED] });
  // The reply in the middle leaves, and what came after it takes its place.
  st.chat.splice(2, 2); await st.emit('MESSAGE_DELETED', 4); await settle();
  assert.deepEqual(all(), { 3: [DISLIKED] });
  assert.deepEqual(parts(page, 3).slice(-2), ['radiance-notices', 'radiance-cstate']);
  st.chat.length = 3; await st.emit('MESSAGE_DELETED', 3); await settle();
  assert.deepEqual(all(), {});
  st.ctx.chatId = 'chat-2'; st.ctx.chat.splice(0, 3, ...talk(MET, UP)); await st.emit('CHAT_CHANGED', 'chat-2'); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  done();
});

test('More messages above bring their notices, and the others stay as they are', async () => {
  const page = chatPage(); page.from = 4;
  const st = await boot(talk(MET, UP, DOWN), { page }); await settle();
  assert.deepEqual(page.notices(5), [DISLIKED]);
  const node = page.row(5).querySelector('.radiance-notices');
  page.from = 0; page.draw(); await settle();
  assert.deepEqual([page.notices(3), page.notices(5)], [[FAMILIAR], [DISLIKED]]);
  assert.equal(page.row(5).querySelector('.radiance-notices'), node);
  assert.doesNotMatch(page.row(3).querySelector('.radiance-notices').className, /is-new/);
  st.host.dispose();
});

test('A number set by hand is no notice, and takes none from the reply it was set at', async () => {
  const { page, says, set, st, all, done } = await open();
  // Another tracker of the same person, Standing within its title, and Standing far up.
  await set('Mira', 'Affection', 38, 80);
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  await set('Mira', 'Standing', 26, 30);
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  await set('Mira', 'Standing', 30, 80);
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  // Somebody the reply did not move.
  await set('Tomas', 'Standing', 24, 90);
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  // The next reply counts from there.
  await says(tells('Mira.Standing: -20 major (you lied to her)', 'Rem.Standing: -3 (you laughed at her)'));
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: ['- Your standing with Mira has changed to Acquaintance', DISLIKED] });
  // Set at a later reply, the older ones keep theirs.
  await set('Rem', 'Standing', -26, 60);
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: ['- Your standing with Mira has changed to Acquaintance', DISLIKED] });
  // Another version of the reply the save took in, and back.
  await st.swipeNew({ text: tells() }); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  await st.swipeTo(0); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: ['- Your standing with Mira has changed to Acquaintance', DISLIKED] });
  done();
});

test('With the reply gone at which a number was set by hand, the reply before it keeps its notice', async () => {
  const { st, says, set, all, done } = await open();
  await says(tells('Mira.Affection: +1 (you smiled)'));
  await set('Mira', 'Affection', 39, 60);
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  st.chat.length = 4; await st.emit('MESSAGE_DELETED', 4); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  done();
});

test('A Standing taken away by hand takes no notice from the reply it was taken away at', async () => {
  const { set, says, all, done } = await open();
  await set('Mira', 'Standing', 26, '');
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  await says(tells());
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  done();
});

test('The same with Standing itself set by hand at the reply that is gone', async () => {
  const { st, says, set, all, done } = await open();
  await says(tells('Mira.Standing: +1 (you smiled)'));
  await set('Mira', 'Standing', 27, 80);
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  st.chat.length = 4; await st.emit('MESSAGE_DELETED', 4); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  done();
});

test('A reply that is deleted takes its own change along, also when the same number was set by hand at it', async () => {
  const { st, set, all, says, done } = await open(talk(MET, tells('Mira.Standing: +3 (you kept your word)', 'Rem.Standing: -1 (you laughed at her)')));
  await says(tells('Mira.Standing: -3 (you lied to her)', 'Rem.Standing: -1 (you laughed again)'));
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: ['- Your standing with Mira has changed to Stranger', DISLIKED] });
  await set('Mira', 'Standing', 23, 80); await set('Rem', 'Standing', -25, 40);
  st.chat.length = 4; await st.emit('MESSAGE_DELETED', 4); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR] });
  done();
});

test('Messages deleted after the replies before and behind them were taken into the records leave every notice at its own reply', async () => {
  const STILL = tells(), { st, all, set, done, says } = await open(talk(MET, UP, STILL, DOWN, STILL, tells('Tomas.Standing: +3 (he owes you)')));
  const HE = '+ Your standing with Tomas has changed to Familiar', gone = async (index, count) => { for (; count > 0; count--) { st.chat.splice(index, 1); await st.emit('MESSAGE_DELETED', st.chat.length); } await settle(); };
  const before = { 3: [FAMILIAR], 7: [DISLIKED], 11: [HE] };
  assert.deepEqual(all(), before);
  await set('Mira', 'Affection', 38, 39);
  assert.deepEqual(all(), before);
  // One message of the player's, then a reply that moved nobody, with what they wrote before it.
  await gone(4, 1); assert.deepEqual(all(), { 3: [FAMILIAR], 6: [DISLIKED], 10: [HE] });
  await gone(4, 1); assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED], 9: [HE] });
  await says(STILL); assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED], 9: [HE] });
  // What a deleted reply had changed is in the records; no other reply says it was its own.
  await gone(2, 2); assert.deepEqual(all(), { 3: [DISLIKED], 7: [HE] });
  await gone(0, 1); assert.deepEqual(all(), { 2: [DISLIKED], 6: [HE] });
  done();
});

test('Two entries the player joined have one notice, under the name they have now', async () => {
  const chat = talk(MET, tells('Mira.Standing: +3 (you kept your word)', 'The captain.Known: Affection 10, Standing 5 (at the gate)'), tells('Rem.Standing: -3 (you laughed at her)'));
  const { page, state, api, save, all, done } = await open(chat);
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED] });
  handleBondsAction('bonds:join-save', { dataset: { name: 'Mira', other: 'The captain' }, closest: () => ({ querySelector: () => null, querySelectorAll: () => [] }) }, api); await save();
  const names = state.values['bonds.people'].map(person => person.name);
  assert.equal(names.length, 3, names.join());
  const name = names.find(item => /Mira|captain/.test(item));
  assert.deepEqual(all(), { 3: [`+ Your standing with ${name} has changed to Familiar`], 5: [DISLIKED] });
  assert.equal(page.chat.querySelectorAll('.radiance-notices').length, 2);
  done();
});

test('Renamed titles are said in their new words, and two titles of one name are no change', async () => {
  const titles = Array(9).fill('');
  const { save, all, done } = await open(talk(MET, UP), { 'bonds.standing': { on: true, titles: titles.with(5, 'Friend of the house') } });
  assert.deepEqual(all(), { 3: ['+ Your standing with Mira has changed to Friend of the house'] });
  await save({ 'bonds.standing': { on: true, titles: titles.with(5, '“Pal” & co') } });
  assert.deepEqual(all(), { 3: ['+ Your standing with Mira has changed to “Pal” & co'] });
  await save({ 'bonds.standing': { on: true, titles: titles.with(5, 'Neighbour').with(4, 'Neighbour') } });
  assert.deepEqual(all(), {});
  done();
});

test('A tracker of the player’s own named Standing has no notices', async () => {
  const { page, all, done } = await open(talk(MET, UP), { 'blockFields.bonds': [{ label: 'Affection', type: 'meter', max: 100 }, { label: 'Standing', type: 'meter', max: 100 }] });
  assert.match(page.text(3), /Standing \+/);
  assert.deepEqual(all(), {});
  done();
});

test('Markup in a name, a reason and a title is text', async () => {
  const { page, all, done } = await open(talk(tells('O"Neil <b>Sons</b>.Known: Standing 23 (old friends)'), tells('O"Neil <b>Sons</b>.Standing: +3 (you said "hi" <img src=x>)')));
  const notice = page.row(3).querySelector('.radiance-notice');
  assert.ok(notice, JSON.stringify(all()));
  assert.equal(notice.querySelectorAll('b').length, 1); assert.equal(notice.querySelectorAll('img').length, 0);
  assert.equal(notice.querySelector('b').textContent, 'O"Neil Sons');
  assert.match(notice.getAttribute('title'), /"hi"/);
  done();
});

test('In a group each reply has the notices of its own change, and a note or a picture has none', async () => {
  const note = { name: 'System', is_user: false, is_system: true, mes: `A note.${hidden(bond('Mira.Standing: +3 (you waited)'))}`, extra: { type: 'comment' }, send_date: at(9) };
  const chat = [you('Hello.', 0), said(MET, 1), said(UP, 2, 'Tomas'), said(DOWN, 3, 'Rem'), note, said(tells('Tomas.Standing: +2 (you paid him)'), 5, 'Tomas')];
  const { st, page, all, done } = await open(chat), each = { 2: [FAMILIAR], 3: [DISLIKED], 5: ['+ Your standing with Tomas has changed to Familiar'] };
  assert.deepEqual(all(), each);
  // Hidden from the AI, a reply is still part of the story.
  st.chat[2].is_system = true; page.draw(); await settle();
  assert.deepEqual(all(), each);
  done();
});

test('However often the page is drawn, each reply has its notices once and they are not drawn again', async () => {
  const { st, page, bridge, says, save, all, done } = await open(talk(MET, UP, DOWN)), node = () => page.row(3).querySelector('.radiance-notice'), first = node();
  for (let i = 0; i < 3; i++) { await st.emit('MESSAGE_UPDATED', 3); await save(); page.row(5).setAttribute('is_system', 'false'); await settle(); }
  bridge.setDock({ people: 'window' }); await settle(); bridge.setDock({ people: 'reply' }); await settle();
  await says(tells());
  assert.equal(node(), first);
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED] });
  // SillyTavern draws the chat anew.
  page.chat.replaceChildren(); page.draw(); await settle();
  assert.deepEqual(all(), { 3: [FAMILIAR], 5: [DISLIKED] });
  for (const index of [3, 5]) assert.deepEqual(parts(page, index).slice(-2), ['radiance-notices', 'radiance-cstate']);
  done();
});

test('A notice coming, going or read past leaves the chat where it was', async () => {
  const { st, page, bridge, api, save, says, all, done } = await open(talk(MET, UP, DOWN, tells(), tells())), chat = page.chat, VIEW = 600, TEXT = 300, NOTICE = 60;
  bridge.setDock({ people: 'window' }); await settle();
  const El = chat.constructor, tall = row => TEXT + row.querySelectorAll('.radiance-notice').length * NOTICE, full = () => chat.children.reduce((sum, row) => sum + tall(row), 0);
  let top = 0;
  Object.defineProperty(chat, 'scrollTop', { get: () => top, set: value => { top = Math.max(0, Math.min(value, full() - VIEW)); } });
  Object.defineProperties(chat, { clientHeight: { value: VIEW }, scrollHeight: { get: full } });
  El.prototype.getBoundingClientRect = function () {
    if (this === chat) return { top: 0, bottom: VIEW };
    const row = chat.children.find(node => node.contains(this)), from = chat.children.slice(0, chat.children.indexOf(row)).reduce((sum, node) => sum + tall(node), 0) - top;
    return { top: from, bottom: from + TEXT };
  };
  const textAt = index => page.row(index).querySelector('.mes_text').getBoundingClientRect().top;
  const flip = async () => { handleBondsAction('bonds:standing', { dataset: {} }, api); await save(); };
  try {
    // Reading further up, below two notices, while they go and come back.
    chat.scrollTop = 6 * TEXT; const was = textAt(7);
    await flip(); assert.deepEqual(all(), {}); assert.equal(textAt(7), was);
    await flip(); assert.deepEqual(Object.keys(all()), ['3', '5']); assert.equal(textAt(7), was);
    // At the end the notice of the new reply is in view.
    chat.scrollTop = 1e6;
    await says(tells('Tomas.Standing: +2 (you paid him)'));
    assert.deepEqual(page.notices(11), ['+ Your standing with Tomas has changed to Familiar']);
    chat.scrollTop = 1e6; await flip(); await flip();
    assert.equal(top, full() - VIEW);
  } finally { delete El.prototype.getBoundingClientRect; }
  done();
});

test('The notices are only a display: the messages and what the AI receives have nothing of them', async () => {
  const { st, bridge, all, asked, done } = await open(talk(MET, UP, DOWN)), before = JSON.stringify(st.chat);
  assert.deepEqual(Object.keys(all()), ['3', '5']);
  const sent = await asked();
  assert.match(sent, /Standing/);
  assert.doesNotMatch(sent, /has changed to|Your standing|radiance-notice/);
  bridge.setDock({ people: 'window' }); await settle();
  assert.equal(await asked(), sent);
  assert.equal(JSON.stringify(st.chat), before);
  done();
});

test('SillyTavern\u2019s own look for every element and for small text does not reach the words of a notice', () => {
  const css = readFileSync(new URL('../extension/host-character-state.css', import.meta.url), 'utf8');
  // style.css: * { text-shadow: the theme's } and small { opacity: .7 }.
  assert.match(css, /\.radiance-notices \.radiance-notice \* \{ text-shadow: inherit; \}/);
  assert.match(css, /\.radiance-notices \.radiance-rival-notice small \{[^}]*opacity: 1;/);
});
