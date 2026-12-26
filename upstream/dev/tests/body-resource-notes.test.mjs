// Mana, stamina and the like say why they stand where they do, and how that shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyPrompt, bodyReplyEntries, parseBodyReply, projectBody, storedBody } from '../extension/ui/body-tracking.js';
import { normalizeBodyValue } from '../extension/ui/body-state-model.js';

const reply = (text, index) => { const message = { send_date: `d${index}`, mes: `Story.\n<!--\n<Body_Update>\n${text}\n</Body_Update>\n-->` }; return bodyReplyEntries(message, parseBodyReply(message.mes), index); };
const after = (...texts) => projectBody(storedBody({}), texts.flatMap((text, i) => reply(text, i * 2 + 1)));
const of = (view, id) => view.trackers.find(item => item.id === id);

test('A resource keeps the reason a reply gives for its amount', () => {
  const view = after('Mana: 0/100 | spent on Shamak; dizzy, knees giving way\nStamina: 82/100');
  assert.deepEqual([of(view, 'mana').value, of(view, 'mana').note], [0, 'spent on Shamak; dizzy, knees giving way']);
  assert.equal(of(view, 'stamina').note, undefined);
  assert.match(bodyPrompt(view, { user: 'Ari' }), /^Resources: .*Mana 0\/100 \(spent on Shamak, dizzy, knees giving way\), Stamina 82\/100$/m);
  assert.match(bodyPrompt(view, { user: 'Ari' }), /^Resource name: new value\/max \| why it changed and how that shows, in a few words$/m);
});

test('What was said of an amount goes once the amount is another', () => {
  assert.equal(of(after('Mana: 0/100 | spent on Shamak', 'Mana: 60/100'), 'mana').note, undefined);
  assert.equal(of(after('Mana: 0/100 | spent on Shamak', 'Mana: 0/100'), 'mana').note, 'spent on Shamak');
  assert.equal(of(after('Mana: 0/100 | spent on Shamak', 'Mana: 60/100 | a night’s sleep'), 'mana').note, 'a night’s sleep');
});

test('Another resource on the same line and the example’s own words are no reason', () => {
  const view = after('Mana: 40/100 | Stamina: 60/100\nBlood: 4200/5000 | why it changed and how that shows, in a few words');
  assert.deepEqual([of(view, 'mana').value, of(view, 'stamina').value, of(view, 'blood').value], [40, 60, 4200]);
  assert.deepEqual(view.trackers.map(item => item.note), view.trackers.map(() => undefined));
  assert.deepEqual(parseBodyReply('S.\n<!--\n<Body_Update>\nResource name: new value/max | why it changed and how that shows, in a few words\n</Body_Update>\n-->'), null);
});

test('A new resource and a saved one keep theirs', () => {
  assert.equal(after('Resource+: Focus 40/50 | shaken by the scream').trackers.find(item => item.label === 'Focus').note, 'shaken by the scream');
  const saved = normalizeBodyValue([{ id: 'mana', label: 'Mana', value: 10, max: 100, unit: '', color: '#A99AEF', note: 'drained' }, { id: 'focus', label: 'Focus', value: 1, max: 2, unit: '', color: '#A99AEF' }], 'bodyState.trackers', { nativeMode: true });
  assert.deepEqual(saved.map(item => item.note), ['drained', undefined]);
});

test('A reason in brackets or after a comma counts as well', () => {
  for (const said of ['0/100 (spent on Shamak)', '0/100, spent on Shamak', '0/100 — spent on Shamak', '0/100 | why: spent on Shamak']) assert.equal(of(after(`Mana: ${said}`), 'mana').note, 'spent on Shamak', said);
  for (const said of ['40/100', '40/100 (-20)', '40/100, Stamina: 60/100', '40/100 (was 60)', '40% (40/100)']) assert.equal(of(after(`Mana: ${said}`), 'mana').note, undefined, said);
});
