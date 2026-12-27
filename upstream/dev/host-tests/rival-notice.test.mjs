// The notice under a reply in which somebody wants to become your rival, above all others, with your answer in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, tick } from './st-sim.mjs';
import { chatPage } from './st-page.mjs';
import { normalizeState } from '../extension/ui/workspace-state.js';
import { answerProposal, viewOf } from '../extension/ui/rivals-own.js';
import { renderRivalNotices } from '../extension/ui/rival-notice.js';

const block = (name, lines) => `<${name}>\n${lines.join('\n')}\n</${name}>`;
const tells = (...blocks) => `She looks up.\n<!--\n${blocks.join('\n')}\n-->`;
const rivals = (...lines) => block('Rivals_Update', lines), quest = (...lines) => block('Quests_Update', lines), bond = (...lines) => block('Bonds_Update', lines);
const JULIUS = 'Julius Juukulius.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time I will be faster." | Wants: to prove himself';
const KAI = 'Kai.New: hostile | Cause: grudge | Tie: stranger | Said: "You took my place."';
const asks = name => `${name} would like to become your rival. Will you accept their proposal?`;
const MET = tells(bond('Mira.Known: Affection 38, Standing 23 (old friends)')), PLAIN = 'She waits.';
const ALL = tells(bond('Mira.Standing: +3 (you kept your word)'), quest('Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3'), rivals(JULIUS));
const at = n => new Date(Date.parse('2026-03-01T09:00:00Z') + n * 60000).toISOString();
const said = (mes, n) => ({ name: 'Mira', is_user: false, is_system: false, mes, swipe_id: 0, swipes: [mes], swipe_info: [{ send_date: at(n), extra: {} }], send_date: at(n), extra: {} });
const talk = (...replies) => replies.flatMap((mes, n) => [{ name: 'Ari', is_user: true, is_system: false, mes: 'Go on.', send_date: at(n * 2), extra: {} }, said(mes, n * 2 + 1)]);
const settle = () => tick(25);

async function open(chat, values = {}) {
  const page = chatPage(), st = await boot(chat, { page });
  // The workspace as opened for one look or one change, and closed again.
  const visit = async change => {
    const bridge = await st.bridge(), state = { ...normalizeState(bridge.load() ?? bridge.fresh(), { strict: false, nativeMode: true }), nativeMode: true, host: { rivals: bridge.readRivals(), family: bridge.readFamily() } };
    change?.(state);
    if (change) bridge.save({ schemaVersion: 3, values: state.values, subtabs: {}, activeTab: 'rivals' });
    const { proposals, established } = viewOf(state);
    bridge.close(); await settle();
    return { proposals: proposals.map(item => item.profile.name), rivals: established.map(item => item.profile.name), dismissed: state.values['rivalState.data'].dismissedTriggers.length };
  };
  await visit(state => Object.assign(state.values, { 'blockStack.order': ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'], ...values }));
  const all = () => Object.fromEntries(page.chat.children.map(row => [row.getAttribute('mesid'), page.rivalNotices(row.getAttribute('mesid'))]).filter(([, list]) => list.length));
  const press = async (index, answer, n = 0) => { page.row(index).querySelectorAll(`[data-answer="${answer}"]`)[n].click(); await settle(); };
  const done = () => { assert.deepEqual(st.errors, []); st.host.dispose(); };
  return { st, page, visit, all, press, done, says: async text => { await st.userSays('Go on.'); await st.generate('normal', { text }); await settle(); } };
}

const plain = html => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test('It stands above the notices of quests and Standing, with the owner\u2019s words, two buttons and a sword at each side', async () => {
  const { page, all, done } = await open(talk(MET, ALL));
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')] });
  const html = page.row(3).querySelector('.radiance-notices').innerHTML, places = ['radiance-rival-notice', 'radiance-quest-notice is-accepted', 'radiance-notice is-up'].map(name => html.indexOf(name));
  assert.ok(places[0] > 0 && places[0] < places[1] && places[1] < places[2], String(places));
  assert.equal(plain(renderRivalNotices([{ id: 'x', name: 'Kai' }])), `${asks('Kai')} Accept Deny Check the Rivals Tab for more details`);
  assert.equal(renderRivalNotices([{ id: 'x', name: 'Kai' }]).match(/radiance-rival-sword/g).length, 2);
  assert.match(renderRivalNotices([{ id: '"x', name: '<b>Kai' }]), /<b>&lt;b&gt;Kai<\/b>[^]*data-rival="&quot;x"/);
  assert.equal(renderRivalNotices(undefined), '');
  assert.equal(page.row(3).querySelector('.mes_block').children.map(node => node.classes[0]).slice(-2).join(), 'radiance-notices,radiance-cstate');
  done();
});

test('It goes once the story says they died or made peace, and is back when that reply is swiped away', async () => {
  const { st, all, visit, says, done } = await open(talk(MET, ALL, tells(rivals(KAI))));
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')], 5: [asks('Kai')] });
  await says(tells(rivals('Julius.Condition: dead (a mabeast got him)')));
  assert.deepEqual(all(), { 5: [asks('Kai')] });
  assert.deepEqual((await visit()).proposals, ['Kai']);
  await st.generate('swipe', { text: 'He is well.' }); await settle();
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')], 5: [asks('Kai')] });
  await st.generate('swipe', { text: tells(rivals('Kai.Condition: over (you shook hands)')) }); await settle();
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')] });
  done();
});

test('Accept makes them your rival as the Rivals page does, Deny keeps them away for good; the other notices stay', async () => {
  const { page, all, press, visit, says, done } = await open(talk(MET, ALL, tells(rivals(KAI))));
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')], 5: [asks('Kai')] });
  await press(3, 'accept');
  assert.deepEqual(all(), { 5: [asks('Kai')] });
  assert.match(page.row(3).querySelector('.radiance-notices').innerHTML, /You\u2019ve accepted[^]*Your standing with/);
  assert.doesNotMatch(page.row(3).querySelector('.radiance-notices').className, /is-new/);
  assert.deepEqual(await visit(), { proposals: ['Kai'], rivals: ['Julius Juukulius'], dismissed: 0 });
  await press(5, 'deny');
  assert.deepEqual(all(), {});
  assert.equal(page.row(5).querySelector('.radiance-notices'), null);
  const after = await visit();
  assert.deepEqual([after.proposals, after.rivals, after.dismissed > 0], [[], ['Julius Juukulius'], true]);
  // The story names both again: one is your rival, the other was refused.
  await says(tells(rivals(JULIUS, KAI)));
  assert.deepEqual(all(), {});
  done();
});

test('An answer in the notice saves what the Rivals page would save', async () => {
  const own = await open(talk(MET, ALL)), page = await open(talk(MET, ALL));
  await own.press(3, 'accept');
  await page.visit(state => answerProposal(state, viewOf(state).proposals[0].id, true));
  const saved = ({ st }) => { const { lastSaved, activeTab, ...rest } = JSON.parse([...st.store].find(([key]) => key.includes('chat-1'))[1]); return rest.values; };
  assert.deepEqual(saved(own), saved(page));
  assert.deepEqual(page.all(), {});
  own.done(); page.done();
});

test('Swiping, regenerating and deleting the reply take the question along, before and after an answer', async () => {
  const { st, all, press, visit, says, done } = await open(talk(MET));
  await says(tells(rivals(JULIUS)));
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')] });
  await st.swipeNew({ text: PLAIN }); await settle();
  assert.deepEqual(all(), {});
  await st.swipeTo(0); await settle();
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')] });
  await press(3, 'accept');
  assert.deepEqual((await visit()).rivals, ['Julius Juukulius']);
  // Swiped away, the reply that brought them no longer counts, nor does your answer to it.
  await st.swipeTo(1); await settle();
  assert.deepEqual(all(), {});
  st.chat.length -= 2; await st.emit('MESSAGE_DELETED', st.chat.length); await settle();
  assert.deepEqual(all(), {});
  done();
});

test('It stays under its own reply while the story goes on, also after a change on the Rivals page and a deleted message before it', async () => {
  const { st, all, press, visit, says, done } = await open(talk(PLAIN, tells(rivals(JULIUS)), tells(rivals(KAI)), PLAIN));
  await says(PLAIN);
  const both = { 3: [asks('Julius Juukulius')], 5: [asks('Kai')] };
  assert.deepEqual(all(), both);
  // Every reply is taken into the saved rivals with an answer to one of them.
  await press(5, 'deny');
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')] });
  st.chat.splice(0, 2); await st.emit('MESSAGE_DELETED', st.chat.length); await settle();
  assert.deepEqual(all(), { 1: [asks('Julius Juukulius')] });
  await press(1, 'accept');
  assert.deepEqual(await visit().then(({ proposals, rivals }) => [proposals, rivals]), [[], ['Julius Juukulius']]);
  done();
});

test('Without Rivals there is none, and it does not need Bonds, thoughts or Quests', async () => {
  for (const off of [{ 'rivalState.enabled': false }, { 'rivalState.tracking': false }]) { const { all, done } = await open(talk(MET, ALL), off); assert.deepEqual(all(), {}, JSON.stringify(off)); done(); }
  const { all, press, done } = await open(talk(MET, ALL), { 'blockStack.order': ['world'] });
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')] });
  await press(3, 'accept'); assert.deepEqual(all(), {});
  done();
});

test('Two at once are asked one by one, and while a reply is being written nothing asks', async () => {
  const { st, all, press, visit, done } = await open(talk(MET));
  await st.userSays('Go on.');
  const seen = [], text = tells(rivals(JULIUS, KAI));
  st.ctx.eventSource.on('stream_token_received', () => seen.push(all()));
  await st.generate('normal', { text, stream: true }); await settle();
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius'), asks('Kai')] });
  assert.ok(seen.every(item => !Object.keys(item).length));
  await press(3, 'deny', 1);
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius')] });
  assert.deepEqual((await visit()).proposals, ['Julius Juukulius']);
  done();
});

test('What the rules refuse is not saved: the Rivals page opens and says why', async () => {
  const { st, all, press, visit, says, done } = await open(talk(PLAIN)), many = part => tells(rivals(...[...part].map(end => `Rook${end}.New: friendly | Cause: competition | Tie: friend | Said: "Race you."`)));
  for (const [index, part] of [[3, 'abcdef'], [5, 'ghijkl']]) { await says(many(part)); for (let n = 0; n < 6; n++) await press(index, 'accept'); }
  assert.equal((await visit()).rivals.length, 12);
  await says(tells(rivals(JULIUS)));
  assert.deepEqual(all(), { 7: [asks('Julius Juukulius')] });
  const before = [...st.store];
  await press(7, 'accept');
  assert.deepEqual([...st.store], before);
  assert.deepEqual(all(), { 7: [asks('Julius Juukulius')] });
  assert.match(st.document.body.children.findLast(node => node.id === 'radiance-within-dialog').children.find(node => node.tagName === 'IFRAME').src, /page=rivals/);
  done();
});

test('Nothing of the notice is sent, and a story asks for no more than before', async () => {
  const { st, done } = await open(talk(MET, ALL));
  const sent = []; st.ctx.setExtensionPrompt = (key, text) => { if (text) sent.push(text); };
  await st.emit('GENERATION_STARTED', 'normal', {}, false); await settle();
  assert.doesNotMatch(sent.join('\n'), /would like to become|radiance-rival/);
  done();
});

test('A double click answers one rival, not the one that moves up in its place, and opens no page', async () => {
  const { page, all, press, visit, done } = await open(talk(MET, tells(rivals(JULIUS, KAI))));
  assert.deepEqual(all(), { 3: [asks('Julius Juukulius'), asks('Kai')] });
  await press(3, 'accept');
  const node = page.row(3).querySelector('.radiance-notices');
  node.listeners.click[0]({ target: node.querySelector('[data-answer="accept"]'), detail: 2 }); await settle();
  assert.deepEqual(all(), { 3: [asks('Kai')] });
  assert.deepEqual(await visit(), { proposals: ['Kai'], rivals: ['Julius Juukulius'], dismissed: 0 });
  done();
});
