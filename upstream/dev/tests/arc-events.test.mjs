// The next events of the canon, read from the arc entry of a lorebook: which entry, which events, in what order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arcTable, arcTables, comingEvents, currentArc, dayCount, eventLine, toldOf } from '../extension/ui/arc-events.js';
import { normalizeSeeds, seedsPrompt } from '../extension/ui/seeds-model.js';
import { pointOf, seedDue } from '../extension/ui/story-due.js';
import { createArcReader } from '../extension/native-arc-lore.js';
import { attachSeeds } from '../extension/native-seeds.js';
import { freshChatState } from '../extension/ui/workspace-state.js';

const WINTER = { book: 'Harbour', comment: '[Harbour arcs] Arc 2: The Salt Winter', key: ['Arc 2', 'start at arc 2'], content: `## ARC 2 — THE SALT WINTER (DAY 2 – DAY 6)

{{user}} wakes in the lighthouse.

**Narrator Directive:**
- The Main Clock is the default week, Day 2 to Day 6.

## BEFORE THE ARC OPENS (CONTEXT)

- **The storm (Day 1, night):** the ship broke on the rocks.

## THE MAIN CLOCK

1. **The Waking (Day 2, 08:30, the lamp room):** Two keepers stand at the bed.
   - **~08:45:** Mara comes in.

2. **Breakfast (~10:00, the kitchen):** The harbour master offers work.

3. **The Long Work (Day 2 afternoon → Day 5):** Nets and lamps.

4. **The Market (Day 5, ~10:00–12:30, the quay):** Ilse goes down to shop with {{user}}.
   - **The bite:** a stray dog bites {{user}}'s hand.

5. **The Promise (Day 5, evening, the house):** An outing is promised.

6. **The Children Vanish (Day 5, ~16:00–17:30, the quay):** They are led off through the gap in the wall.

7. **The Fever (night of Day 5, ~02:00–04:00, the attic):** The bite wakes.

8. **The Fifth Morning (Day 6):** The outing is due.

## SECRETS (NARRATOR ONLY)

- **The dog (Day 5, 09:00):** it is a cursed thing.` };
const CROWN = { book: 'Harbour', comment: '[Harbour arcs] Arc 3 — Part 1 (The Crown)', key: ['Arc 3 Part 1'], content: '## Arc 3 — Part 1 (DAY 36 – DAY 38)\n## THE MAIN CLOCK\n1. **The Summons (Day 36, 09:30, the gardens):** A carriage pulls up.\n2. **The Journey (~13:00–20:00):** They ride.\n3. **The Ceremony (Day 38, ~10:00):** The five are heard.' };
const FAIR = { book: 'Fair', comment: 'Timeline', key: ['lantern fair'], content: 'What happens at the fair:\nDay 3: The gates open. Crowds pour in.\nDay 4, 09:00 - The duel on the bridge\nDay 6 — The queen is robbed. Nobody sees who.' };
const EMBASSY = { book: 'Harbour', comment: 'Arc 7 — Part 2', key: ['Arc 7'], content: '## THE MAIN CLOCK\n1. **The Gate (Part Day 1):** a\n2. **The Audience (Part Day 3, evening):** b\n3. **The Escape (Part Day 4):** c' };
const HOURS = { book: 'Harbour', comment: 'Arc 1 Synopsis', key: ['Arc 1'], content: '## ARC 1 — THE CITY (DAY ONE)\n## THE MAIN CLOCK\n1. **The Fountain (12:00–12:45):** a\n2. **The Theft (~13:30, the square):** b\n3. **The Chase (~14:30):** c' };
const TABLES = arcTables([WINTER, CROWN, FAIR, EMBASSY, HOURS]);
const next = (text, now, seeds = [], tables = TABLES) => { const found = comingEvents(tables, [].concat(text), { now: pointOf(now), seeds }); return found && found.next.map(event => event.name); };
const IN = 'He looks up.\nArc: Arc 2: The Salt Winter\nArc: Escalation';

test('The events come in the order of their days and hours, and those over by now are left out', () => {
  assert.deepEqual(next(IN, 'Day 2 · 08:00'), ['The Waking', 'Breakfast', 'The Long Work', 'The Market', 'The Children Vanish']);
  // The entry names the evening before the afternoon.
  assert.deepEqual(next(IN, 'Day 4 · 09:00'), ['The Market', 'The Children Vanish', 'The Promise', 'The Fever', 'The Fifth Morning']);
  assert.deepEqual(next(IN, 'Day 5 · 11:00')[0], 'The Market', 'it goes on until half past twelve');
  assert.deepEqual(next(IN, 'Day 5 · 13:00')[0], 'The Children Vanish');
  assert.deepEqual(next(IN, 'Day 6 · 01:00'), ['The Fever', 'The Fifth Morning'], 'the night of Day 5 goes on past midnight');
  assert.deepEqual(next(IN, 'Day 6 · 05:00'), ['The Fifth Morning']);
  // The hours past midnight belong to the next day, for the AI and for the due time alike.
  const fever = arcTable(WINTER).events.find(event => event.name === 'The Fever');
  assert.equal(eventLine(fever), '- Day 6, ~02:00–04:00, the attic (the night of Day 5) · The Fever');
  assert.equal(seedDue({ when: fever.when, plantedTime: 'Day 4 · 09:00' }).from.count, 6);
  assert.deepEqual(next('Arc: Arc 1: The City', 'Day 1 · 13:00'), ['The Theft', 'The Chase'], 'hours alone count from the day the entry opens on');
});

test('What is planted or has ended is not named again; after the last event comes the arc that follows', () => {
  const planted = [{ what: 'The Market: Ilse goes to shop' }, { what: 'The children vanish from the quay', status: 'attended' }];
  assert.deepEqual(next(IN, 'Day 4 · 09:00', planted), ['The Promise', 'The Fever', 'The Fifth Morning']);
  assert.deepEqual(next(IN, 'Day 30 · 09:00'), ['The Summons', 'The Journey', 'The Ceremony']);
  assert.deepEqual(next(IN, 'Day 30 · 09:00', [{ what: 'Ilse plans a journey home' }]), ['The Summons', 'The Journey', 'The Ceremony'], 'a word in passing is no event');
  assert.deepEqual(next(IN, 'Day 40 · 09:00'), []);
  assert.deepEqual(next(IN, 'Day 37 · 09:00'), [], 'an arc already under way is not the one that follows');
});

test('The arc is the one the story names: by its status line first, never one it has left', () => {
  const arc = (...texts) => currentArc(TABLES, texts)?.title ?? null;
  assert.equal(arc(IN), 'Arc 2: The Salt Winter');
  assert.equal(arc('Nobody recalls Arc 1.', 'Arc: Arc 2: The Salt Winter'), 'Arc 2: The Salt Winter');
  assert.equal(arc('They talk of the lantern fair.'), 'Timeline');
  for (const text of ['Arc: Post-Arc 2: The Homecoming (DIVERGENCE)', 'Arc: After Arc 2', 'Arc: The Long Peace', 'Arc 21 begins', 'Nothing here']) assert.equal(arc(text), null, text);
  assert.equal(currentArc([{ ...TABLES[0], keys: ['/salt\\s+winter/i'] }], ['the Salt  Winter'])?.title, 'Arc 2: The Salt Winter');
  assert.deepEqual(TABLES.map(table => table.events.length), [8, 3, 3, 3, 3]);
  for (const entry of [{ comment: 'Mara', key: ['Mara'], content: '- **Born (Year 3):** a\n- **School (Year 9):** b\n- **Left (Year 12):** c' }, { comment: 'Arc 9', key: [], content: 'It has not been written.' }, { ...WINTER, disable: true }, null]) assert.deepEqual(arcTables([entry]), []);
  assert.equal(dayCount(['No day here', 'Day 4 went by quietly.', 'Day: 30 | Date: May 30']), 30);
  assert.deepEqual(['**Day 12**', 'Day 12 | Night', '> Day #12'].map(text => dayCount([text.replaceAll('*', '')])), [12, 12, 12]);
});

test('Without a day that can be compared, the events after the last one planted are named, and nothing is called late', () => {
  const found = comingEvents(TABLES, ['Arc: Arc 7 — The Embassy'], { now: pointOf('Day 480 · 09:00'), seeds: [{ what: 'The Gate: they are let in' }] });
  assert.deepEqual([found.counted, found.next.map(event => event.name)], [false, ['The Audience', 'The Escape']]);
  assert.equal(seedDue({ when: 'Part Day 3, evening', plantedTime: 'Day 480 · 09:00' }), null);
});

test('The story AI gets the next events only while a canon seed is due, and the entry\'s own words once one is near', () => {
  const now = pointOf('Day 4 · 09:00'), seed = (id, what, when) => ({ id, kind: 'canon', what, when, plantedAt: 6, plantedTime: 'Day 4 · 08:00' });
  const prompt = (seeds, latest = 8) => { const items = normalizeSeeds(seeds), found = comingEvents(TABLES, [IN], { now, seeds: items }); return seedsPrompt({ items }, { user: 'Kai', now: 'Day 4 · 09:00', latest, canon: { ...found, tell: item => toldOf(found.events, item, now) } }); };
  const first = prompt([]);
  assert.match(first, /from the lorebook entry "Arc 2: The Salt Winter", in the order they come:\n- Day 5, ~10:00–12:30, the quay · The Market: Ilse goes down to shop with Kai\./);
  assert.match(first, /plant the first of these as kind canon, with the id S1/);
  assert.doesNotMatch(first, /cursed thing|\{\{|Look past this scene/, 'no secrets, no macros');
  const one = prompt([seed('S1', 'The Market: Ilse goes shopping', 'Day 5, 10:00')]);
  assert.match(one, /The lorebook on it \(Day 5, ~10:00–12:30, the quay\): Ilse goes down to shop with Kai\. The bite: a stray dog bites Kai's hand\./);
  assert.match(one, /order they come:\n  - Day 5, ~16:00–17:30, the quay · The Children Vanish/);
  assert.doesNotMatch(one, /most replies plant nothing/);
  // Two of them are on their way: no list, and nothing of an event that is days off.
  const two = prompt([seed('S1', 'The Market: Ilse goes shopping', 'Day 5, 10:00'), seed('S2', 'The Fifth Morning: the outing', 'Day 6')]);
  assert.doesNotMatch(two, /in the order they come|The outing is due/);
  assert.ok(first.length - seedsPrompt({ items: [] }, { user: 'Kai' }).length < 1100, 'a short list');
});

test('A story that keeps a date and a status line with the count of days still knows how far off "Day 36" is', () => {
  const items = normalizeSeeds([{ id: 'S1', kind: 'canon', what: 'The Summons: a carriage pulls up', when: 'Day 36, 09:30', plantedAt: 6, plantedTime: 'Saturday, 30 May, Year 400 · 09:12' }, { id: 'S2', kind: 'threat', what: 'The mill burns', when: 'within 3 days', plantedAt: 6, plantedTime: 'Saturday, 30 May, Year 400 · 09:12' }]);
  const text = seedsPrompt({ items }, { user: 'Kai', now: 'Sunday, 31 May, Year 400 · 08:00', latest: 8, day: 31 });
  assert.match(text, /Story time now: Sunday, 31 May, Year 400 · 08:00 \(Day 31\)\./);
  assert.match(text, /S2 · Threat[^\n]*2 days from now[\s\S]*S1 · Canon event · When: Day 36, 09:30 \([^\n]*due by Day 36, 09:30, 5 days from now/);
});

test('An event that is over leaves the request: named for a few replies, then not at all', () => {
  const ended = [{ id: 'S1', kind: 'threat', what: 'The mill burns.', when: 'Day 3', status: 'attended', endedAt: 10 }], text = latest => seedsPrompt({ items: normalizeSeeds(ended) }, { user: 'Kai', latest });
  assert.match(text(14), /do not plant these again\):\n- S1/);
  assert.doesNotMatch(text(24), /The mill burns/);
});

test('The lorebooks of the chat are read once and again after a change, and reach the story reply', async () => {
  const events = new Map(), slot = [], values = { ...freshChatState().values, 'demo.world.date': 'Day 4', 'demo.world.clock': '09:00' };
  let reads = 0, book = { entries: { 0: WINTER, 1: CROWN } };
  const types = ['GENERATION_STARTED', 'CHAT_COMPLETION_SETTINGS_READY', 'GENERATION_STOPPED', 'CHAT_CHANGED', 'WORLDINFO_UPDATED', 'WORLDINFO_SETTINGS_UPDATED'];
  const ctx = { chat: [{ is_user: false, send_date: 'a', mes: IN }], name1: 'Kai', characters: [{ avatar: 'x.png', data: { extensions: { world: 'Harbour' } } }], characterId: 0, loadWorldInfo: async () => { reads++; return book; }, setExtensionPrompt: (...args) => slot.push(args), eventTypes: Object.fromEntries(types.map(name => [name, name])),
    eventSource: { on(name, fn) { events.set(name, [...(events.get(name) ?? []), fn]); }, off(name, fn) { events.set(name, events.get(name).filter(item => item !== fn)); } } };
  const emit = async (name, ...args) => { for (const fn of events.get(name) ?? []) await fn(...args); }, importWorldInfo = async () => ({ selected_world_info: [], world_info: {} });
  const seeds = attachSeeds({ getContext: () => ctx, currentScope: () => 'A', storage: { getItem: () => JSON.stringify({ values }) }, isReleaseSelected: async () => true, importWorldInfo });
  await emit('GENERATION_STARTED', 'normal', {}, false);
  assert.match(slot.at(-1)[1], /The Market: Ilse goes down to shop with Kai/);
  await emit('GENERATION_STARTED', 'swipe', {}, false);
  assert.doesNotMatch(slot.at(-1)[1], /The Market/, 'the reply being replaced says nothing of the arc any more');
  assert.equal(reads, 1);
  book = { entries: { 0: { ...WINTER, content: WINTER.content.replace('The Market', 'The Fish Market') } } };
  await emit('WORLDINFO_UPDATED', 'Harbour', book);
  await emit('GENERATION_STARTED', 'normal', {}, false);
  assert.match(slot.at(-1)[1], /The Fish Market/);
  assert.equal(reads, 2);
  // Switched off, no lorebook is read; one that cannot be read leaves the seeds as they are.
  await emit('WORLDINFO_UPDATED', 'Harbour', book); values['seeds.enabled'] = false;
  await emit('GENERATION_STARTED', 'normal', {}, false);
  assert.equal(reads, 2);
  values['seeds.enabled'] = true; ctx.loadWorldInfo = async () => { throw new Error('gone'); };
  await emit('GENERATION_STARTED', 'normal', {}, false);
  assert.match(slot.at(-1)[1], /No seeds are planted yet/);
  seeds.dispose();
  assert.equal(events.get('WORLDINFO_UPDATED').length, 0);
  assert.deepEqual(await createArcReader(() => ({ eventSource: { on() {}, off() {} } })).read(), []);
});
