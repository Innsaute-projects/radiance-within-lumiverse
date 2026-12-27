// The notices under the replies: which reply took on, completed or failed a quest, read from what
// story models really write into <Quests_Update>, and what the sheet under it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { projectQuests } from '../extension/ui/quest-tracking.js';
import { renderQuestNotices } from '../extension/ui/quest-notice.js';
import { createQuestsReader } from '../extension/native-quests.js';

const OFFER = 'Offered: Goblin hunt | Type: Quest | From: Captain Holt | Goal: Goblins defeated 0/5 | Reward: 30 silver';
const FENCE = 'Offered: Mend the fence | Type: Task | From: Otto | Goal: Fence mended 0/1';
const YES = 'Accepted: Goblin hunt (Subaru said yes)', DONE = 'Completed: Goblin hunt | Reward: received', LOST = 'Failed: Goblin hunt (the trail went cold)';
const AGAIN = 'Accepted: Goblin hunt | From: Captain Holt | Goal: Goblins defeated 0/5';
const repliesOf = bodies => createQuestsReader()(bodies.flatMap((body, n) => [{ is_user: true, mes: '…' },
  { is_user: false, send_date: `d${n}`, swipe_id: 0, mes: `She nods.\n<!--\n<Quests_Update>\n${body}\n</Quests_Update>\n-->` }]));
const journal = (bodies, stored = [], options = {}) => projectQuests(stored, repliesOf(bodies), { playerNames: ['Subaru'], ...options });
// "2 accepted Goblin hunt": the second reply, whose message is number 4.
const told = view => view.turns.map(turn => `${turn.at / 2} ${turn.way} ${turn.title}`);
// The same journal once a change by hand has taken every reply in: its notices stay.
const kept = bodies => journal(bodies, journal(bodies).records, { absorbed: repliesOf(bodies).map(reply => reply.key) });
function says(bodies, expected, note = bodies.at(-1)) {
  assert.deepEqual(told(journal(bodies)), expected, note);
  assert.deepEqual(told(kept(bodies)).sort(), [...expected].sort(), `${note} (taken in)`);
}

test('a listed offer is taken on however the reply puts it', () => {
  for (const line of [YES, 'Started: Goblin hunt', 'Taken on: Goblin hunt', 'Undertaken: Goblin hunt', 'Active: Goblin hunt', 'Quest accepted: Goblin hunt', 'Accepted quest: Goblin hunt', 'Accepted (Quest): Goblin hunt',
    '**Accepted:** "Goblin hunt"', '- **Accepted**: *Goblin hunt*', '1. Accepted: Goblin hunt', '✅ Accepted: Goblin hunt', '📜 Quest accepted: Goblin hunt', '➤ Accepted — Goblin hunt', '[Accepted] Goblin hunt', '(Accepted) Goblin hunt', '[Quest Accepted: Goblin hunt]', '[Quest Accepted] Goblin hunt', 'Accepted: [Goblin hunt]',
    '| Accepted | Goblin hunt | Subaru said yes |', '| Quest | Status |\n|---|---|\n| Goblin hunt | Accepted |', '| Quest | Giver | Status |\n|---|---|---|\n| Goblin hunt | Captain Holt | In progress |', 'Goblin hunt [accepted]', '- Goblin hunt [in progress] from Captain Holt\n  Goals: Goblins defeated 0/5',
    'Goblin hunt: Accepted', 'Goblin hunt: Started', 'Quest: Goblin hunt - Accepted', 'Goblin hunt → Accepted', 'Goblin hunt: Offered → Accepted', 'Updated: Goblin hunt → accepted', 'Updated: Goblin hunt (accepted)', 'Updated: Goblin hunt | Status: Accepted', 'Updated: Goblin hunt | Reward: 40 silver | Status: In progress',
    'Goblin hunt | Status: Active', 'Quest: Goblin hunt\nStatus: Accepted\nFrom: Captain Holt', 'Accepted:\n- Goblin hunt', '### Accepted\nGoblin hunt', 'Accepted: The Goblin Hunt Job (deal)', 'Accepted: Goblin Hunting Quest', 'Accepted: Hunt the goblins', AGAIN,
    'Progress: Goblin hunt | Goal: Goblins defeated 1/5', 'Progress: Goblin hunt (Subaru rides out)', 'Ready to turn in: Goblin hunt']) says([OFFER, line], ['2 accepted Goblin hunt'], line);
});

test('the end of a quest is read however the reply puts it', () => {
  const open = [`${OFFER}\n${FENCE}`, `${YES}\nAccepted: Mend the fence`], before = ['2 accepted Goblin hunt', '2 accepted Mend the fence'];
  for (const [way, lines] of [
    ['completed', [DONE, 'Finished: Goblin hunt', 'Succeeded: Goblin hunt', 'Turned in: Goblin hunt', 'Successfully completed: Goblin hunt', 'Mission accomplished: Goblin hunt', '🏆 Quest completed: Goblin hunt', '[Quest Completed: Goblin hunt]', 'Goblin hunt: Finished', 'Goblin hunt: Success!', 'Goblin hunt - done', '| Goblin hunt | Finished |', '| Goblin hunt | Captain Holt | Completed |',
      'Goblin hunt [Completed — all dead]', 'Goblin hunt: Completed (all dead)', 'Quest: Goblin hunt\nStatus: Completed', 'Updated: Goblin hunt | Status: Finished', 'Updated: Goblin hunt → completed', 'Closed: Goblin hunt (completed)', 'Completed:\n- Goblin hunt', '**Completed**\n- Goblin hunt (all dead)', 'Completed: Goblin hunt?', 'Goblin hunt: Completed 3 days early']],
    ['failed', [LOST, 'Expired: Goblin hunt', 'Lost: Goblin hunt', 'Quest lost: Goblin hunt', 'Failure: Goblin hunt', 'Unsuccessful: Goblin hunt', 'Timed out: Goblin hunt', '❌ Failed: Goblin hunt', '| Goblin hunt | Expired |', 'Goblin hunt | Status: Failed (time ran out)']],
  ]) for (const line of lines) says([...open, line], [...before, `3 ${way} Goblin hunt`], line);
  for (const line of ['Completed: Goblin hunt, Mend the fence', 'Completed: Goblin hunt and Mend the fence', 'Completed: "Goblin hunt"; "Mend the fence"', 'Completed: Goblin hunt / Mend the fence', 'Completed: Goblin hunt (all dead), Mend the fence (nailed)', 'Completed:\n1. Goblin hunt\n2. Mend the fence', 'Goblin hunt: Finished\nMend the fence: Finished'])
    says([...open, line], [...before, '3 completed Goblin hunt', '3 completed Mend the fence'], line);
  says([...open, 'Completed: Goblin hunt; Failed: Mend the fence'], [...before, '3 completed Goblin hunt', '3 failed Mend the fence']);
  says([`${OFFER}\n${FENCE}`, 'Accepted: Goblin hunt; Declined: Mend the fence'], ['2 accepted Goblin hunt']);
});

test('what is no accepting, completing or failing has no notice', () => {
  for (const body of ['Accepted: None', 'Accepted: None yet', 'Accepted: N/A (nothing new)', 'Accepted: none this reply', 'Accepted: No new quests accepted', 'Accepted: no', 'Accepted: Title (how Subaru agreed)', 'Accepted: [Quest title]', 'Completed: None\nFailed: None',
    OFFER, `${OFFER} | Status: not accepted yet`, `${OFFER} | Status: Offered, not accepted yet`, 'Quest: Goblin hunt | Status: Not started | Goal: Goblins defeated 0/5', '- Goblin hunt [offered, not accepted yet] from Captain Holt',
    // Word of an offer in the reply that makes it.
    `${OFFER}\nProgress: Goblin hunt | Goal: Goblins defeated 0/5 | Why: Holt explains the job`, `${OFFER}\nProgress: Goblin hunt (Holt explains the job)`]) says([body], []);
  for (const line of ['Declined: Goblin hunt', 'Goblin hunt: Goblins defeated 0/5', 'Progress: Goblin hunt | Goal: Goblins defeated 0/5 | Why: he asks about the pay', 'Updated: Goblin hunt | Reward: 40 silver', 'Postponed: Goblin hunt',
    // An offer that lapses was never yours to fail.
    LOST, 'Expired: Goblin hunt', 'Withdrawn: Goblin hunt']) says([OFFER, line], []);
  for (const line of ['Progress: Goblin hunt | Goal: Goblins defeated 5/5', 'Goblin hunt [goals met, not reported or handed in yet]', 'Progress: Goblin hunt\n- Goblin hunt: done', 'Updated: Goblin hunt | Goal: Goblins defeated 0/6', 'Abandoned: Goblin hunt', 'Rewarded: Goblin hunt', 'Updated: Goblin hunt → Goblin hunt in the hills',
    'Goblin hunt: completed the first sweep', 'Progress: Goblin hunt | Status: done with the first wave', 'Not completed: Goblin hunt', 'Goblin hunt (lost)', 'Completed: Slay the dragon']) {
    const view = journal([OFFER, YES, line]);
    assert.deepEqual(view.turns.map(turn => `${turn.at / 2} ${turn.way}`), ['2 accepted'], line);
  }
});

test('each reply counts once for a quest, and nothing is told twice', () => {
  const taken = ['2 accepted Goblin hunt'], done = [...taken, '3 completed Goblin hunt'], lost = [...taken, '3 failed Goblin hunt'];
  for (const [bodies, expected] of [
    [[`${OFFER}\n${YES}`], ['1 accepted Goblin hunt']], [[AGAIN], ['1 accepted Goblin hunt']],
    [[`${OFFER}\n${YES}\nProgress: Goblin hunt | Goal: Goblins defeated 5/5\n${DONE}`], ['1 completed Goblin hunt']], [[OFFER, `${YES}\n${LOST}`], ['2 failed Goblin hunt']], [[OFFER, `${YES}\nDeclined: Goblin hunt`], []],
    // Said again, in the same words, in others, or with all of its fields.
    [[OFFER, YES, YES, AGAIN, 'Accepted: Goblin Hunting (he sets out)', 'Started: The Goblin Hunt Job', 'Quest: Goblin hunt | Status: Accepted | Goal: Goblins defeated 0/5'], taken],
    [[OFFER, YES, DONE, DONE, 'Completed: Goblin Hunting Quest', YES, 'Quest: Goblin hunt | Status: Completed | From: Captain Holt | Goal: Goblins defeated 5/5', '- Goblin hunt [completed] from Captain Holt'], done],
    [[OFFER, ...Array(3).fill('- Goblin hunt [in progress] from Captain Holt\n  Goals: Goblins defeated 1/5\n  Reward: 30 silver')], taken], [Array(3).fill('- Goblin hunt [offered, not accepted yet] from Captain Holt\n  Goals: Goblins defeated 0/5'), []],
    // Finished is finished; what failed can still turn out well, or be taken up again.
    [[OFFER, YES, DONE, LOST], done], [[OFFER, YES, LOST, LOST], lost], [[OFFER, YES, LOST, DONE], [...lost, '4 completed Goblin hunt']], [[OFFER, YES, LOST, YES], [...lost, '4 accepted Goblin hunt']], [[OFFER, YES, LOST, AGAIN], [...lost, '4 accepted Goblin hunt']],
    [[OFFER, 'Declined: Goblin hunt', YES], ['3 accepted Goblin hunt']], [[OFFER, LOST, YES, LOST], ['3 accepted Goblin hunt', '4 failed Goblin hunt']], [[OFFER, DONE], ['2 completed Goblin hunt']],
    // Only talked about first, then taken on.
    [[`${OFFER}\nProgress: Goblin hunt | Goal: Goblins defeated 0/5`, 'Progress: Goblin hunt | Goal: Goblins defeated 0/5', YES], ['3 accepted Goblin hunt']],
    // The notice has the name the journal has.
    [[OFFER, YES, 'Updated: Goblin hunt → Goblin war\nCompleted: Goblin war'], ['2 accepted Goblin war', '3 completed Goblin war']], [[OFFER, `${YES}\nUpdated: Goblin hunt | Title: Goblin war`], ['2 accepted Goblin war']],
  ]) says(bodies, expected, bodies.join(' // '));
});

test('a long quest keeps the notice of the reply that took it on, also once it was taken in', () => {
  says([OFFER, YES, ...Array.from({ length: 30 }, (_, n) => `Progress: Goblin hunt | Goal: Goblins defeated ${n + 1}/50 (he fights on)`)], ['2 accepted Goblin hunt']);
});

test('titles stay as they were given, in any language, and short enough to read', () => {
  const long = `Find out ${'who carved the little wooden animals and '.repeat(5)}thank them`;
  for (const [line, title] of [['Accepted: Quest: Deliver a letter', 'Deliver a letter'], ['Accepted: Side Quest: Deliver a letter.', 'Deliver a letter.'], ['Accepted: Operation Dawn: Secure the gate (he nods)', 'Operation Dawn: Secure the gate'], ['Accepted: "The "Old Gate" problem"', 'The "Old Gate" problem'],
    ['Accepted: The Lost Ring (Part 2)', 'The Lost Ring (Part 2)'], ['Accepted: «Письмо для Рем» (он согласился)', 'Письмо для Рем'], ['Accepted：「ゴブリン退治」（承諾した）', 'ゴブリン退治'], ['Accepted: Hilf Rem mit der Wäsche | From: Rem', 'Hilf Rem mit der Wäsche'], ['Accepted: Learn to read | From: Subaru', 'Learn to read']]) {
    says([line], [`1 accepted ${title}`]);
    says([line, `Completed: ${title}`], [`1 accepted ${title}`, `2 completed ${title}`]);
  }
  const [turn] = journal([`Accepted: ${long} | From: Rem`]).turns;
  assert.ok(turn.title.length <= 140 && turn.title.endsWith('…'));
  says([`Accepted: ${long}`, `Completed: ${long}`], [`1 accepted ${turn.title}`, `2 completed ${turn.title}`]);
});

test('a change by hand has no notice, and a long reply taken in by one keeps its own', () => {
  const [quest] = journal([OFFER]).records, by = status => [{ ...quest, status, objectives: quest.objectives.map(goal => ({ ...goal, current: status === 'completed' ? goal.target : 0 })) }];
  const after = (status, line) => told(journal([OFFER, line], by(status), { absorbed: [repliesOf([OFFER])[0].key] }));
  assert.deepEqual([after('active', YES), after('completed', DONE), after('failed', LOST), after('active', LOST)], [[], [], [], ['2 failed Goblin hunt']]);
  const goals = ['north', 'south', 'east', 'west'].map(side => `Search every single house on the ${side} side of the lower district for the missing seal`);
  says([`Accepted: Find the seal | From: Rem | Goal: ${goals.join(' 0/1 | Goal: ')} 0/1`, `Progress: Find the seal | Goal: ${goals.join(': done | Goal: ')}: done\nCompleted: Find the seal`], ['1 accepted Find the seal', '2 completed Find the seal']);
});

test('a notice says what happened and the title, and a chore has none', () => {
  const turn = { at: 2, id: 'q', title: 'Tom & <Jerry>', kind: 'quest', way: 'accepted' };
  assert.equal(renderQuestNotices([turn]), '<p class="radiance-quest-notice is-accepted"><span>You’ve accepted <b>Tom &amp; &lt;Jerry&gt;</b></span></p>');
  const all = renderQuestNotices([{ ...turn, title: 'A', way: 'completed' }, { ...turn, title: 'B', kind: 'chore' }, { ...turn, title: 'C', kind: 'task', way: 'failed' }]);
  assert.deepEqual([...all.matchAll(/is-(\w+)"><span>([^<]+)<b>([^<]+)/g)].map(match => match.slice(1)), [['completed', 'You’ve successfully completed ', 'A'], ['failed', 'You’ve failed ', 'C']]);
  assert.deepEqual([renderQuestNotices([]), renderQuestNotices(undefined)], ['', '']);
  const [sweep] = journal(['Accepted: Sweep the yard | Type: Chore | From: Rem']).turns;
  assert.equal(renderQuestNotices([sweep]), '');
});
