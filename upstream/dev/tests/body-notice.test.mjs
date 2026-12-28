// The notices of Body State: which wound is which stage, when a notice comes and comes back, and what it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_SAYINGS, bodyAlerts, woundStage } from '../extension/ui/body-alerts.js';
import { renderBodyNotice } from '../extension/ui/body-notice.js';
import { bodyPrompt, bodyReplyEntries, parseBodyReply, projectBody, storedBody } from '../extension/ui/body-tracking.js';

const reply = (index, ...lines) => bodyReplyEntries({ mes: '', send_date: `d${index}` }, parseBodyReply(`<Body_Update>\n${lines.join('\n')}\n</Body_Update>`), index);
const every = (count, step = 1) => Array.from({ length: count }, (_, i) => i * step);
const alerts = (replies, { stored = storedBody({}), written = every(20), ...rest } = {}) => bodyAlerts(stored, replies.flat(), { written, ...rest });
const stages = map => [...map].map(([at, { stage }]) => [at, stage]);
const stage = line => { const [[, , ...part]] = [[0, 0, ...parseBodyReply(`<Body_Update>\n${line}\n</Body_Update>`).blocks[0].ops]]; return Math.max(...part.map(woundStage)); };

test('Each wound has its stage, and small ones have none', () => {
  for (const line of ['Left arm: light | none | a shallow cut', 'Left arm: light | bleeding | a cut across the palm', 'Head: light | none | bruised cheek', 'Left arm: healthy', 'Left arm: injured | bandaged, treated | clean dressing', 'Right leg: severe | fracture, treated | splinted']) assert.equal(stage(line), 0, line);
  for (const line of ['Left arm: injured | bleeding | a cut to the muscle', 'Right arm: injured | none | dislocated shoulder', 'Head: injured | none | jaw knocked loose', 'Left lung: light | none | short of breath', 'Brain: light | none | concussion', 'Left arm: injured | bandaged, bleeding | soaking through']) assert.equal(stage(line), 1, line);
  for (const line of ['Left arm: severe | bleeding | open to the bone', 'Thorax: light | fracture | one cracked rib', 'Liver: injured | none | bruised badly', 'Abdomen: injured | bleeding | bleeding internally', 'Stomach: injured | poisoned | nightshade', 'Left arm: light | infection | red and hot', 'Left eye: lost', 'Right leg: lost | none | cut off below the knee', 'Left arm: severe | bleeding, treated, healing | slowed']) assert.equal(stage(line), 2, line);
  for (const line of ['Thorax: critical | bleeding | run through', 'Abdomen: critical | treated | stitched, still failing', 'Right leg: lost | bleeding | severed at the thigh', 'Heart: lost']) assert.equal(stage(line), 3, line);
});

test('Poison is a condition of its own, read in the words a reply may use', () => {
  const conditions = line => parseBodyReply(`<Body_Update>\n${line}\n</Body_Update>`).blocks[0].ops[0].conditions;
  for (const word of ['poisoned', 'Poison', 'poisoning', 'envenomed', 'venom in the wound']) assert.deepEqual(conditions(`Left arm: injured | ${word} | swollen`), ['poisoned'], word);
  for (const word of ['poison neutralized', 'no longer poisoned', 'poison purged', 'none']) assert.deepEqual(conditions(`Left arm: injured | ${word} | swollen`), [], word);
  const view = projectBody(storedBody({}), [reply(0, 'Left arm: injured | bleeding, poisoned | bite'), reply(1, 'Left arm: injured | bandaged | poison cleared')].flat());
  assert.deepEqual(view.regions.find(item => item.id === 'left_arm').conditions, ['bandaged']);
  assert.match(bodyPrompt(view), /any of: bleeding, fracture, infection, poisoned, burn,/);
});

test('It comes with a wound that is new or worse, and not with care, healing or the same again', () => {
  assert.deepEqual(stages(alerts([reply(0, 'Left arm: injured | bleeding | teeth'), reply(1, 'Left arm: injured | bleeding | still running'), reply(2, 'Left arm: injured | bandaged, treated | dressed'), reply(3, 'Left arm: injured | none | dressing off'), reply(4, 'Left arm: light | healing | scabs')])), [[1, 1]]);
  // The dressing is torn off and it bleeds anew; then it gets infected.
  assert.deepEqual(stages(alerts([reply(0, 'Left arm: injured | bleeding'), reply(1, 'Left arm: injured | bandaged'), reply(2, 'Left arm: injured | bleeding'), reply(3, 'Left arm: injured | bandaged, bleeding, infection')], { written: every(4) })), [[1, 1], [3, 1], [4, 2]]);
  assert.deepEqual(stages(alerts([reply(0, 'Left arm: light | bleeding'), reply(1, 'Left arm: healthy')])), []);
  // What the author wrote down by hand is known already.
  const stored = storedBody({ 'bodyState.regions': [{ id: 'left_arm', severity: 'severe', conditions: ['bleeding'], note: '', treatment: '' }] });
  assert.deepEqual(stages(alerts([reply(3, 'Left arm: severe | bleeding | no change')], { stored })), []);
  assert.deepEqual(stages(alerts([reply(3, 'Left arm: critical | bleeding | grey')], { stored, written: every(4) })), [[4, 3]]);
});

test('Untreated, a serious wound comes back every five replies and a fatal one every two; a light one is said once', () => {
  assert.deepEqual(stages(alerts([reply(0, 'Left arm: injured | bleeding')])), [[1, 1]]);
  assert.deepEqual(stages(alerts([reply(0, 'Left arm: severe | bleeding')], { written: every(12) })), [[1, 2], [6, 2], [11, 2]]);
  assert.deepEqual(stages(alerts([reply(0, 'Thorax: critical | bleeding'), reply(5, 'Thorax: severe | bandaged, treated')], { written: every(12) })), [[1, 3], [3, 3], [5, 3]]);
  const again = [...alerts([reply(0, 'Thorax: critical | bleeding')], { written: every(4) }).values()];
  assert.deepEqual(again.map(item => item.again), [false, true]);
  // Critical and cared for: it is told, and then left to those who care for it.
  assert.deepEqual(stages(alerts([reply(0, 'Thorax: critical | treated')])), [[1, 3]]);
  // Only replies count, not your own messages between them.
  assert.deepEqual(stages(alerts([reply(1, 'Left arm: severe | bleeding')], { written: every(14, 2).map(n => n + 1) })), [[2, 2], [12, 2], [22, 2]]);
});

test('A reply has one notice, for the worst wound that is open', () => {
  const both = alerts([reply(0, 'Left arm: injured | bleeding', 'Right leg: severe | fracture | snapped')], { written: every(1) });
  assert.deepEqual(stages(both), [[1, 2]]);
  assert.equal(both.get(1).text, 'You can feel your right leg starting to fail you.');
  // A small wound added to a fatal one does not make it look small.
  assert.deepEqual(stages(alerts([reply(0, 'Thorax: critical | bleeding'), reply(1, 'Left arm: injured | bleeding')], { written: every(2) })), [[1, 3], [2, 3]]);
});

test('Losing blood counts by itself, comes back only while something bleeds, and getting it back is no news', () => {
  const blood = (index, amount, ...more) => reply(index, `Blood: ${amount}/5000`, ...more);
  assert.deepEqual(stages(alerts([blood(0, 4300), blood(1, 4200), blood(2, 4100), blood(3, 3400), blood(4, 2900), blood(5, 3300), blood(6, 5000)])), [[2, 1], [4, 2], [5, 3]]);
  assert.deepEqual(stages(alerts([blood(0, 2900, 'Left arm: injured | bleeding')], { written: every(6) })), [[1, 3], [3, 3], [5, 3]]);
  assert.equal(alerts([blood(0, 2900)]).get(1).text, 'Your heart stumbles, and every beat comes later than the last.');
  assert.deepEqual(stages(alerts([reply(0, 'Mana: 5/100', 'Stamina: 0/100')])), []);
});

test('The replies before a change of your own keep their notices, and the wound you treated by hand is quiet from then on', () => {
  const replies = [reply(0, 'Left arm: severe | bleeding | open'), reply(8, 'Right arm: injured | bleeding')].flat(), before = alerts([replies], { written: every(14) });
  assert.deepEqual(stages(before), [[1, 2], [6, 2], [9, 2], [14, 2]]);
  const taken = { absorbed: replies.map(item => item.key), tail: { index: 8, keys: [replies[1].key] } }, now = projectBody(storedBody({}), replies);
  const treat = list => list.map(({ updatedAt, ...item }) => item.id === 'left_arm' ? { ...item, conditions: ['treated'] } : item);
  assert.deepEqual([...alerts([replies], { stored: now, written: every(14), ...taken })], [...before]);
  assert.deepEqual(stages(alerts([replies], { stored: { ...now, regions: treat(now.regions) }, written: every(14), ...taken })), [[1, 2], [6, 2], [9, 2]]);
});

test('The line fits the wound, names the part, and none comes twice in a row', () => {
  const said = (line, count = 30) => [...alerts([reply(0, line)], { written: every(count) }).values()].map(item => item.text);
  const arm = said('Left arm: severe | bleeding | open');
  assert.deepEqual(arm.slice(0, 2), ['You can feel blood streaming out of your body.', 'You can feel your left arm starting to fail you.']);
  assert.ok(!arm.some(text => /poison|foul|breath|Bone/.test(text)), arm.join('\n'));
  assert.ok(said('Right leg: severe | fracture | snapped').includes('Bone grinds against bone every time you move your right leg.'));
  assert.ok(said('Thorax: severe | fracture | broken ribs').includes('Bone grinds against bone every time you breathe.'));
  assert.ok(said('Stomach: injured | poisoned | nightshade').includes('Something foul is spreading through your veins.'));
  assert.ok(!said('Left arm: critical | bleeding').some(text => /poison/.test(text)));
  assert.equal(alerts([reply(0, 'Right arm: injured | none | dislocated shoulder'), reply(1, 'Right arm: injured | bleeding | dislocated shoulder')], { written: every(2) }).get(1).text, 'You can feel your right arm trying to refuse your commands.');
  const all = [...alerts(every(8).map(n => reply(n, `Right arm: injured | ${n % 2 ? 'treated' : 'none'} | dislocated shoulder`, `Left lung: ${n % 2 ? 'healthy' : 'light'} | none | winded`)), { written: every(8) }).values()].map(item => item.text);
  assert.ok(all.includes('Something in your shoulder isn’t sitting where it should.') || all.includes('Every breath comes a little shorter than the last.'), all.join('\n'));
  for (const line of ['Left arm: severe | bleeding', 'Thorax: critical | none', 'Head: critical | bleeding', 'Stomach: critical | poisoned']) { const texts = said(line); assert.ok(texts.length > 5 && texts.every((text, i) => text !== texts[i + 1]), line); }
  for (const list of Object.values(BODY_SAYINGS)) for (const [text] of list) assert.ok(!/[—"']/.test(text), text);
});

test('The notice names its stage, opens the Body State page and trusts no text', () => {
  assert.equal(renderBodyNotice(undefined), '');
  const html = renderBodyNotice({ stage: 2, text: '<b>x</b>' });
  assert.match(html, /class="radiance-body-notice is-2"/); assert.match(html, /data-nav="body">Check Body State\. You’re at risk of dying\./); assert.ok(!html.includes('<b>'));
// The slices that part when the signal slips are drawn from a copy of the line, which is trusted no more than the line.
  assert.match(html, /<p data-said="&lt;b&gt;x&lt;\/b&gt;">&lt;b&gt;x&lt;\/b&gt;<\/p>/);
  for (const stage of [1, 2, 3]) for (const part of ['screen', 'heart', 'head', 'wave']) assert.ok(renderBodyNotice({ stage, text: 'x' }).includes(`class="radiance-body-${part}"`), `${part} at ${stage}`);
});
