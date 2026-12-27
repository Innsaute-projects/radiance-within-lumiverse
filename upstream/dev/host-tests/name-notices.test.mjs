// The notices of Infamy and Fame under real replies: where they stand, when they go, their switches and the line that opens a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshChatState, normalizeState } from '../extension/ui/workspace-state.js';
import { fameView, takenIn } from '../extension/ui/reputation.js';
import { attachReputation } from '../extension/native-reputation.js';
import { boot, makeContext, tick } from './st-sim.mjs';
import { chatPage } from './st-page.mjs';

const block = (name, lines) => `<${name}>\n${lines.join('\n')}\n</${name}>`;
const tells = (...blocks) => `She looks up.\n<!--\n${blocks.join('\n')}\n-->`;
const fame = (...lines) => block('Fame_Update', lines), PLAIN = 'She waits.';
const THEFT = 'Deed: Robbed the granary | Among: Arlam villagers | Seen as: condemned | Weight: major | Source: the miller saw it';
const RUMOR = 'Rumor: He sold the children | Among: Arlam villagers | Seen as: condemned | Source: a drunk';
const GOOD = 'Deed: Carried the elder home | Among: Arlam villagers | Seen as: admired | Weight: minor | Source: the elder';
const at = n => new Date(Date.parse('2026-03-01T09:00:00Z') + n * 60000).toISOString();
const said = (mes, n) => ({ name: 'Mira', is_user: false, is_system: false, mes, swipe_id: 0, swipes: [mes], swipe_info: [{ send_date: at(n), extra: {} }], send_date: at(n), extra: {} });
const talk = (...replies) => replies.flatMap((mes, n) => [{ name: 'Ari', is_user: true, is_system: false, mes: 'Go on.', send_date: at(n * 2), extra: {} }, said(mes, n * 2 + 1)]);
const settle = () => tick(25);

async function open(chat, values = {}) {
  const page = chatPage(), st = await boot(chat, { page });
  const visit = async change => {
    const bridge = await st.bridge(), state = { ...normalizeState(bridge.load() ?? bridge.fresh(), { strict: false, nativeMode: true }), nativeMode: true, host: { reputation: bridge.readReputation() } };
    change(state);
    bridge.save({ schemaVersion: 3, values: state.values, subtabs: {}, activeTab: 'reputation' });
    bridge.close(); await settle();
  };
  await visit(state => Object.assign(state.values, { 'blockStack.order': ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'], ...values }));
  const pane = index => page.nameNotice(index, 'infamy'), good = index => page.nameNotice(index, 'fame');
  const all = (of = pane) => page.chat.children.map(row => row.getAttribute('mesid')).filter(index => of(index));
  const done = () => { assert.deepEqual(st.errors, []); st.host.dispose(); };
  return { st, page, visit, pane, good, all, done, says: async text => { await st.userSays('Go on.'); await st.generate('normal', { text }); await settle(); } };
}

test('It stands below a rival and above a quest, once per reply, and only where people think worse of you', async () => {
  const everything = tells(fame(THEFT, RUMOR), block('Quests_Update', ['Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3']), block('Rivals_Update', ['Julius Juukulius.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time." | Wants: to win']));
  const { page, all, pane, done } = await open(talk(tells(fame(THEFT)), tells(fame(GOOD)), everything, PLAIN));
  // The first of them writes down what people already knew.
  assert.deepEqual(all(), ['5']);
  const html = page.row(5).querySelector('.radiance-notices').innerHTML, places = ['radiance-rival-notice', 'radiance-infamy-notice', 'radiance-quest-notice'].map(name => html.indexOf(name));
  assert.ok(places[0] >= 0 && places[0] < places[1] && places[1] < places[2], String(places));
  assert.match(pane(5), /^There are bad rumors circling around you\. Open the Fame\/Infamy tab in the extension to view more details\.$/);
  done();
});

test('A new reply brings it, a swipe takes it along, and a deleted reply takes it away', async () => {
  const { st, all, pane, says, done } = await open(talk(tells(fame(GOOD)), PLAIN));
  assert.deepEqual(all(), []);
  await says(tells(fame(THEFT)));
  assert.deepEqual(all(), ['5']);
  assert.match(pane(5), /^Due to your recent choices, the Arlam villagers see you as Distrusted\. Resume your actions, and you may reach a point beyond return\. /);
  await st.generate('swipe', { text: PLAIN }); await settle();
  assert.deepEqual(all(), []);
  done();
});

test('Its switch, and Fame & Infamy itself, turn it off for old replies too', async () => {
  const { all, visit, done } = await open(talk(tells(fame(GOOD)), tells(fame(THEFT))));
  assert.deepEqual(all(), ['3']);
  for (const key of ['reputation.infamyNotices', 'reputation.enabled']) {
    await visit(state => { state.values[key] = false; });
    assert.deepEqual(all(), [], key);
    await visit(state => { state.values[key] = true; });
    assert.deepEqual(all(), ['3'], key);
  }
  done();
});

test('What you change on the page takes nothing away from the replies before it', async () => {
  const { all, pane, visit, says, done } = await open(talk(tells(fame(GOOD)), tells(fame(THEFT))));
  const before = pane(3);
  await visit(state => { Object.assign(state.values, takenIn(state)); assert.equal(fameView(state).turns.length, 1); });
  assert.deepEqual(all(), ['3']);
  assert.equal(pane(3), before);
  await says(tells(fame('Spread: Robbed the granary -> Royal Knights (a courier)')));
  assert.deepEqual(all(), ['3', '5']);
  assert.match(pane(5), /the Royal Knights see you as Distrusted/);
  done();
});

test('The fame notice stands under the infamy one and above a quest, each once and with its own switch', async () => {
  const both = tells(fame(THEFT, 'Deed: Saved the children | Among: Royal Knights | Seen as: admired | Weight: major | Source: Petra'), block('Quests_Update', ['Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3']));
  const { page, all, pane, good, visit, done } = await open(talk(tells(fame(GOOD)), both, PLAIN));
  assert.deepEqual([all(), all(good)], [['3'], ['3']]);
  const html = page.row(3).querySelector('.radiance-notices').innerHTML, places = ['radiance-infamy-notice', 'radiance-fame-notice', 'radiance-quest-notice'].map(name => html.indexOf(name));
  assert.ok(places[0] >= 0 && places[0] < places[1] && places[1] < places[2], String(places));
  assert.match(good(3), /^Due to your recent goodwill, the Royal Knights recognize you as Respected\. Resume your actions, and people will look up to you even more\. The good things you’ve done have caught up with the people\. Open the Fame\/Infamy tab in the extension to view more details\.$/);
  const text = pane(3);
  for (const [key, left] of [['reputation.fameNotices', [['3'], []]], ['reputation.infamyNotices', [[], ['3']]], ['reputation.enabled', [[], []]]]) {
    await visit(state => { state.values[key] = false; });
    assert.deepEqual([all(), all(good)], left, key);
    await visit(state => { state.values[key] = true; });
    assert.deepEqual([all(), all(good)], [['3'], ['3']], key);
  }
  assert.equal(pane(3), text);
  done();
});

test('Who admires you comes from the persona, and the page keeps the same words when it saves', async () => {
  const rumor = n => tells(fame(`Rumor: Tale ${['one', 'two', 'three'][n]} | Among: Arlam villagers | Seen as: admired | Source: a drunk`), block('World_State', ['Loc: Village square, Arlam Village']));
  const { st, all, good, visit, says, done } = await open(talk(tells(fame(GOOD)), rumor(0), rumor(1)));
  st.ctx.powerUserSettings = { persona_description: 'Name: Ari\nGender: Female\nAge: 24' };
  await says(rumor(2));
  assert.deepEqual(all(good), ['3', '5', '7']);
  assert.match(good(7), /^Men offer you winks and adore you\. /);
  await visit(state => { Object.assign(state.values, takenIn(state)); });
  assert.match(good(7), /^Men offer you winks and adore you\. /);
  await visit(state => { state.values['story.pronouns'] = 'he'; });
  assert.match(good(7), /^Men offer you winks and adore you\. /);
  done();
});

test('Notices come in moving under the reply just written, not when a chat is opened, swiped back or edited', async () => {
  const { st, page, all, says, done } = await open(talk(tells(fame(GOOD)), tells(fame(THEFT)))), isNew = index => /is-new/.test(page.row(index).querySelector('.radiance-notices').className);
  assert.deepEqual([all(), isNew(3)], [['3'], false], 'an opened chat');
  await says(tells(fame('Deed: Lied to the abbot | Among: Royal Knights | Seen as: condemned | Weight: major | Source: a monk')));
  assert.deepEqual([all(), isNew(5)], [['3', '5'], true]);
  await st.swipeNew({ streaming: false, text: tells(fame('Deed: Burned the mill | Among: Merchants | Seen as: condemned | Weight: major | Source: a boy')) }); await settle();
  assert.ok(isNew(5), 'another version, written just now');
  await st.swipeTo(0); await settle();
  assert.deepEqual([all(), isNew(5)], [['3', '5'], false], 'the version before it');
  st.chat[5].mes = tells(fame('Deed: Broke the bell | Among: Merchants | Seen as: condemned | Weight: major | Source: a boy')); await st.emit('MESSAGE_UPDATED', 5); await settle();
  assert.deepEqual([all(), isNew(5)], [['3', '5'], false], 'edited by hand');
  done();
});

test('What replies did is read anew only when a reply, a place, a setting or you changed', () => {
  const chat = talk(tells(fame(GOOD, `${RUMOR.replace('sold the children', 'poisoned the well')} | New: yes`), block('World_State', ['Loc: Harbor'])), tells(fame(THEFT, RUMOR))), state = freshChatState(), ctx = makeContext(chat);
  const tracker = attachReputation({ getContext: () => ctx, currentScope: () => 'chat', storage: { getItem: () => JSON.stringify(state) }, isReleaseSelected: () => true });
  let last = tracker.turns().get(4);
  const says = () => last.lines.map(line => line.say ?? line.title), kept = () => { const now = tracker.turns().get(4), same = now.lines[0] === last.lines[0]; last = now; return same; };
  assert.deepEqual(says(), ['Distrusted', 0, 2]);
  chat.push({ name: 'Ari', is_user: true, mes: 'Go on.', send_date: at(9) }, said(PLAIN, 10));
  assert.ok(kept(), 'your message, and a reply that says nothing about it');
  chat[1].mes = chat[1].mes.replace('Harbor', 'Arlam Village');
  assert.ok(!kept(), 'the story was somewhere else');
  assert.deepEqual(says(), ['Distrusted', 0, 1]);
  chat[3].mes = tells(fame(THEFT));
  assert.ok(!kept());
  assert.deepEqual(says(), ['Distrusted', 0]);
  for (const change of [() => { state.values['world.currencies'] = ['crowns']; }, () => { ctx.name1 = 'Kai'; }, () => { chat[1].is_system = true; }]) { change(); assert.ok(!kept()); }
  tracker.dispose();
});

test('The last lines of a new reply stay in view above tall notices, with an open bar under them and without one', async () => {
  for (const bars of [false, true]) {
    const { page, says, pane, done } = await open(talk(tells(fame(GOOD)), PLAIN), { 'blockStack.order': ['world', 'inventory', 'quests', 'body', ...(bars ? ['bonds', 'chatter'] : [])] });
    const chat = page.chat, El = chat.constructor, VIEW = 600, TEXT = 300, PANE = 900, part = (row, name) => row.querySelector(`.radiance-${name}`), has = (row, name) => part(row, name) ? PANE : 0;
    const tall = row => TEXT + has(row, 'notices') + (part(row, 'cstate')?.classList.contains('is-open') ? PANE : 0), full = () => chat.children.reduce((sum, row) => sum + tall(row), 0);
    let top = 0;
    Object.defineProperty(chat, 'scrollTop', { get: () => top, set: value => { top = Math.max(0, Math.min(value, full() - VIEW)); } });
    Object.defineProperties(chat, { clientHeight: { value: VIEW }, scrollHeight: { get: full } });
    El.prototype.getBoundingClientRect = function () {
      if (this === chat) return { top: 0, bottom: VIEW };
      const row = chat.children.find(node => node.contains(this)), from = chat.children.slice(0, chat.children.indexOf(row)).reduce((sum, node) => sum + tall(node), 0) - top;
      return { top: from + (this === part(row, 'notices') ? TEXT : this === part(row, 'cstate') ? TEXT + has(row, 'notices') : 0), bottom: from + TEXT };
    };
    const end = () => { chat.scrollTop = 1e6; for (const run of chat.listeners.scroll ?? []) run(); };
    try {
      end(); await says(tells(fame(THEFT), block('NPC_Inner_Chatter', ['Mira: Hm.']))); end();
      assert.ok(pane(5) && !!part(page.row(5), 'cstate') === bars);
      assert.equal(page.row(5).querySelector('.mes_text').getBoundingClientRect().bottom, VIEW / 4);
    } finally { delete El.prototype.getBoundingClientRect; }
    done();
  }
});
