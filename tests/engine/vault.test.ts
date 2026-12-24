// The vault: a reply that was split and joined again reads the same to every upstream reader.
import { describe, expect, test } from 'bun:test';
import { entryFor, fits, joinPieces, joinReply, splitReply, withEntry, type VaultEntry } from '../../src/core/vault';
import { locateHiddenBlocks, ownTagPlaces, withoutHiddenBlocks } from '#up/ui/reply-blocks.js';
import { stripHiddenHistory } from '#up/history-filter.js';
import { readPanels, lastTag, parseChatter } from '#up/ui/reply-panels.js';
import { createWorldReader, createCardReader, findCardStatus } from '#up/native-world.js';
import { createBondsReader } from '#up/native-bonds.js';
import { createAbilitiesReader } from '#up/native-abilities.js';
import { createFameReader } from '#up/native-reputation.js';
import { createSeedsReader } from '#up/native-seeds.js';
import { createBodyReader } from '#up/native-body.js';
import { createQuestsReader } from '#up/native-quests.js';
import { createNotebookReader } from '#up/native-notebook.js';
import { createRivalsReader } from '#up/native-rivals.js';
import { createFamilyReader } from '#up/native-family.js';
import { createRelationsReader } from '#up/native-relations.js';
import { createColorsReader } from '#up/native-dialogue.js';
import { storyText } from '#up/native-writing.js';
import { readEnvelope } from '#up/story-runtime.js';

const DATE = '2026-03-01T10:00:00.000Z';
const BLOCKS: Record<string, string[]> = {
  World_Update: ['Loc: The archive\nClock: 17:49', 'Mira.Mood: glad\nMira.Present: yes', 'Weather: clear'],
  Inventory_Update: ['Gained: Brass key | Why: Mira gave it', 'Wealth: 40 silver'],
  Bonds_Update: ['Mira.Affection: +2 (you found the letters)', 'Mira.Trust: +1 (kind)'],
  Abilities_Update: ['Used: Cold Hands | Why: the lock was warm'],
  Seeds_Update: ['Planted: The ferryman talks | When: within 3 days'],
  Body_Update: ['Left hand: burned'],
  Quests_Update: ['Offered: Find the cat | Goal: Cat found 0/1'],
  Fame_Update: ['Deed: Swept the hall | Among: Archivists'],
  Rivals_Update: ['Emilia.New: envious | Cause: competition | Tie: friend | Said: She vowed to beat you.'],
  Family_Update: ['Family: Naoko | Mother of Ari'],
  Relations_Update: ['New: Mira & Tomas | Tie: siblings'],
  Notebook_Update: ['Clue T1: a wet boot print', 'Truth+: T2 The ledger is false'],
  Colors_Update: ['Mira = #5fa8ff'],
  NPC_Inner_Chatter: ['Mira: They are late again.'],
  CYOA: ['1. Leave\n2. Stay'],
};
const TAGS = ['Garden', 'MoodRing'];
const PROSE = ['*Mira looks up.* "You came."', 'The rain stops.\n\nSomebody knocks, twice.', '"Well," Tomas says, "that is new."\n\n> Mira will remember that.',
  'WORLD STATE\nDay: 417 | Date: June 21 | Time: 15:55\nPresent: Mira · Tomas\nPlace: Archive', 'Złoty klucz İstanbul 夜の図書館。'];

/** Everything upstream reads out of one reply. */
function readings(mes: string, tags = TAGS) {
  // A new object each time: upstream remembers by object.
  const chat = () => [{ is_user: true, mes: 'I wait.', name: 'Ari', send_date: DATE, extra: {} }, { is_user: false, is_system: false, mes, name: 'Mira', send_date: DATE, gen_started: DATE, gen_finished: DATE, swipe_id: 0, extra: {} }];
  const history = [{ is_user: false, mes }];
  stripHiddenHistory(history, 'normal', tags);
  const items = [{ label: 'Day' }, { label: 'Time' }, { label: 'Present', feeds: 'present' }];
  return {
    located: locateHiddenBlocks(mes)?.found.map((item: any) => [item.name, item.body, !!item.inner]) ?? null,
    entries: [createWorldReader(), createBondsReader(), createAbilitiesReader(), createFameReader(), createSeedsReader(), createBodyReader(), createQuestsReader(),
      createNotebookReader(), createRivalsReader(), createFamilyReader(), createRelationsReader(), createColorsReader()].map(read => read(chat())),
    card: createCardReader()(chat(), items), status: findCardStatus(chat()), history: history[0]!.mes, without: withoutHiddenBlocks(mes), prose: storyText(mes, tags),
    panels: readPanels(chat(), [{ id: 'chatter', tag: 'NPC_Inner_Chatter' }, ...tags.map(tag => ({ id: tag, tag, custom: true, kind: 'text', label: tag, content: '' }))], { players: ['Ari'], names: { user: 'Ari', char: 'Mira' } }),
    own: tags.map(tag => [lastTag(mes, tag), ownTagPlaces(mes, tag).map((place: any) => [place.body, place.hidden])]), envelope: readEnvelope(chat()[1]),
    chatter: parseChatter(lastTag(mes, 'NPC_Inner_Chatter') ?? '', []),
  };
}
const bodies = (mes: string) => (locateHiddenBlocks(mes)?.found ?? []).map((item: any) => `${item.name}:${item.body.trim()}`);

// ---- replies made at random, the same ones in every run ----
function random(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function make(seed: number): string {
  const roll = random(seed), pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!, chance = (part: number) => roll() < part;
  const gap = () => pick(['\n\n', '\n', '\n\n\n', ' ', '']);
  const block = (): string => {
    if (chance(0.15)) { const tag = pick(TAGS); return `<${tag}>\nThe ivy: grows\n</${tag}>`; }
    if (chance(0.06)) return '<World_State>\nLoc: Hall\n</World_State>';
    if (chance(0.05)) return `<World_Update>["${'a'.repeat(32)}",[["location","Hall","You reach the Hall."]]]</World_Update>`;
    const tag = pick(Object.keys(BLOCKS)), name = chance(0.05) ? tag.toLowerCase() : tag;
    const body = chance(0.06) ? `${pick(BLOCKS[tag]!)}\n${block()}` : pick(BLOCKS[tag]!);
    return chance(0.1) ? `<${name}>${body}</${name}>` : `<${name}>\n${body}\n</${name}>`;
  };
  const list = (most: number) => Array.from({ length: 1 + Math.floor(roll() * most) }, block).join(pick(['\n', '\n\n', ''])) ;
  const comment = (): string => {
    if (chance(0.15)) return '<!-- <CardState>hp=3</CardState> -->';
    if (chance(0.05)) return '<!-- a note of the card -->';
    if (chance(0.1)) return `<!--\n${list(2)}\n<CardState>hp=3</CardState>\n-->`;
    return pick([(text: string) => `<!--\n${text}\n-->`, (text: string) => `<!--${text}-->`, (text: string) => `<!-- ${text} -->`])(list(4));
  };
  let text = pick(PROSE);
  const parts = Math.floor(roll() * 4);
  for (let n = 0; n < parts; n++) text += gap() + (chance(0.75) ? comment() : chance(0.3) ? block() : pick(PROSE));
  if (chance(0.3)) text += gap() + list(3);
  if (chance(0.3)) text += `${gap()}<Blocks>\n${chance(0.5) ? list(2) : chance(0.5) ? comment() : `<Quest_Log>\nOpen\n</Quest_Log>\n${chance(0.5) ? block() : ''}`}\n</Blocks>`;
  if (chance(0.15)) text += gap() + comment();
  if (chance(0.08)) text = comment() + gap() + text;
  if (chance(0.12)) text = text.slice(0, Math.floor(text.length * (0.5 + roll() / 2)));   // cut off
  if (chance(0.06)) text = text.replace(/-->\s*$/, '');                                       // forgot the end
  if (chance(0.04)) text = text.replace('<!--', '');                                          // forgot the start
  if (chance(0.12)) text = text.replace(/\n/g, '\r\n');
  if (chance(0.1)) text += pick(['\n', ' ', '\n\n']);
  return text;
}

describe('split and join', () => {
  test('thousands of replies read the same to every upstream reader', () => {
    let split = 0, refused = 0;
    for (let seed = 1; seed <= 6000; seed++) {
      const mes = make(seed), parts = splitReply(mes, TAGS);
      if (!parts) { if (bodies(mes).length) refused++; continue; }
      split++;
      const joined = joinReply(parts.text, JSON.parse(JSON.stringify(parts.entry)));
      expect(joined, `seed ${seed}`).toBe(mes);
      if (seed % 5 === 0) expect(readings(joined), `seed ${seed}`).toEqual(readings(mes));
      expect(bodies(parts.text), `seed ${seed}: nothing hidden stays in the text`).toEqual([]);
      // What the reader sees, word for word.
      const words = (text: string) => { const history = [{ is_user: false, mes: text }]; stripHiddenHistory(history, 'normal', TAGS); return history[0]!.mes.replace(/<!--|-->|<\/?Blocks>/g, ' ').replace(/\s+/g, ' ').replace(/> </g, '><').trim(); };
      expect(words(parts.text), `seed ${seed}`).toBe(words(mes));
      expect(splitReply(parts.text, TAGS), `seed ${seed}: once is enough`).toBeNull();
    }
    expect(split).toBeGreaterThan(3500);
    // Most of the rest has nothing to take out.
    expect(refused).toBeLessThan(split / 4);
  });

  test('a Continue adds to what was kept: old and new blocks both count, in their order', () => {
    let tried = 0;
    for (let seed = 1; seed <= 4000; seed++) {
      const first = splitReply(make(seed), TAGS), more = make(seed + 50000);
      if (!first || !first.entry.cuts.length) continue;
      tried++;
      const stored = `${first.text}${seed % 2 ? '\n\n' : ' '}${more}`, joined = joinReply(stored, first.entry);
      const had = bodies(joinReply(first.text, first.entry));
      const now = bodies(joined);
      for (const body of had) expect(now, `seed ${seed}: ${body}`).toContain(body);
      const again = splitReply(joined, TAGS, joinPieces(stored, first.entry).pieces);
      if (!again) continue;
      expect(joinReply(again.text, again.entry), `seed ${seed}`).toBe(joined);
      // The part that was there before stands as it stood.
      if (!joined.includes('\r')) expect(again.text.startsWith(first.text.trimEnd()), `seed ${seed}`).toBe(true);
    }
    expect(tried).toBeGreaterThan(2000);
  });

  test('an edited reply keeps every update', () => {
    let tried = 0;
    for (let seed = 1; seed <= 4000; seed++) {
      const mes = make(seed), parts = splitReply(mes, TAGS);
      if (!parts) continue;
      const had = bodies(mes).sort();
      for (const edited of [`She pauses. ${parts.text}`, parts.text.slice(0, Math.floor(parts.text.length / 3)), 'Something else entirely.', '']) {
        if (bodies(edited).length || /<!--/.test(edited) || /<\/?(?:Blocks|[A-Z]\w+_\w+|CYOA|Notebook)>/.test(edited)) continue;
        tried++;
        expect(bodies(joinReply(edited, parts.entry)).sort(), `seed ${seed}`).toEqual(had);
      }
    }
    expect(tried).toBeGreaterThan(1500);
  });
});

describe('what is taken out', () => {
  const world = '<World_Update>\nLoc: The archive\n</World_Update>', bonds = '<Bonds_Update>\nMira.Trust: +1 (kind)\n</Bonds_Update>';
  const cases: [string, string, string | null, string[]?][] = [
    ['several blocks in one comment', `Story.\n\n<!--\n${world}\n${bonds}\n-->`, 'Story.'],
    ['several comments', `One.\n\n<!-- ${world} -->\n\nTwo.\n\n<!-- ${bonds} -->`, 'One.\n\nTwo.'],
    ['bare blocks at the end', `Story.\n\n${world}\n${bonds}\n`, 'Story.'],
    ['a final <Blocks> with nothing else', `Story.\n<Blocks>\n${world}\n</Blocks>`, 'Story.'],
    ['a final <Blocks> that also holds the reader’s', `Story.\n<Blocks>\n${world}\n<Quest_Log>\nOpen\n</Quest_Log>\n</Blocks>`, 'Story.\n<Blocks>\n<Quest_Log>\nOpen\n</Quest_Log>\n</Blocks>'],
    ['a comment before the final <Blocks>', `Story.\n\n<!--\n${world}\n-->\n\n<Blocks>\n<Quest_Log>\nOpen\n</Quest_Log>\n</Blocks>`, 'Story.\n\n<Blocks>\n<Quest_Log>\nOpen\n</Quest_Log>\n</Blocks>'],
    ['the card’s own comment stays', `Story.\n<!-- <CardState>hp=3</CardState> -->\n<!-- ${world} -->`, 'Story.\n<!-- <CardState>hp=3</CardState> -->'],
    ['the card’s part of a shared comment stays', `Story.\n<!--${world}<CardState>hp=3</CardState>-->`, 'Story.\n<!--<CardState>hp=3</CardState>-->'],
    ['a comment that was never closed', `Story.\n\n<!--\n${world}\n${bonds}`, 'Story.'],
    ['a comment that was never opened', `Story.\n\n${world}\n-->`, 'Story.'],
    ['the chat’s own block', `Story.\n<!--\n<Garden>\nivy\n</Garden>\n-->`, 'Story.', ['Garden']],
    ['a block of that name the reader sees', `Story.\n<Garden>\nivy\n</Garden>\nMore.`, null, ['Garden']],
    ['an unknown block', `Story.\n<!--\n<Garden>\nivy\n</Garden>\n-->`, null, []],
    ['a block quoted in the story', `He reads: ${world} and laughs.`, null],
    ['a reply cut off inside a block', `Story.\n<!--\n${world}\n<Bonds_Update>\nMira.Tr`, null],
    ['a reply that is nothing but blocks', `<!--\n${world}\n-->`, null],
    ['words on both sides', `left<!--${world}-->right`, null],
    ['a one-turn HUD report', `You reach the Hall.\n<Blocks>\n<World_Update>["${'a'.repeat(32)}",[["location","Hall","You reach the Hall."]]]</World_Update>\n</Blocks>`, null],
    ['no block at all', 'Story.', null],
  ];
  for (const [name, mes, text, tags] of cases) test(name, () => {
    const parts = splitReply(mes, tags ?? []);
    expect(parts?.text ?? null).toBe(text);
    if (parts) expect(joinReply(parts.text, parts.entry)).toBe(mes);
  });

  test('CRLF replies keep their line ends', () => {
    const mes = `One.\r\n\r\nTwo.\r\n\r\n<!--\r\n${world.replace(/\n/g, '\r\n')}\r\n-->\r\n`, parts = splitReply(mes)!;
    expect(parts.text).toBe('One.\r\n\r\nTwo.');
    expect(joinReply(parts.text, parts.entry)).toBe(mes);
    expect(readings(joinReply(parts.text, parts.entry))).toEqual(readings(mes));
  });
  test('the longest reply upstream reads is split, a longer one is left alone', () => {
    const tail = `\n\n<!--\n${world}\n-->`;
    expect(splitReply('a'.repeat(100000 - tail.length) + tail)).not.toBeNull();
    expect(splitReply('a'.repeat(100001 - tail.length) + tail)).toBeNull();
  });
});

describe('whose blocks they are', () => {
  const mes = 'Story.\n\n<!--\n<World_Update>\nLoc: Hall\n</World_Update>\n-->', { text, entry } = splitReply(mes)!;
  test('a Continue that began from the whole text does not count its blocks twice', () => {
    expect(joinReply(`${mes} And more.`, entry)).toBe(`${mes} And more.`);
    expect(joinReply(mes, entry)).toBe(mes);
  });
  test('deleting another swipe never mixes them up', () => {
    const vault = withEntry(null, [100, 107, 114], 1, entry);
    expect(entryFor(vault, ['A', text, 'C'], [100, 107, 114], 0)).toBeNull();
    expect(entryFor(vault, ['A', text, 'C'], [100, 107, 114], 1)).toEqual(entry);
    expect(entryFor(vault, [text, 'C'], [107, 114], 0)).toEqual(entry);
    expect(entryFor(vault, ['C'], [114], 0)).toBeNull();
  });
  test('of two swipes with one date the text decides', () => {
    const vault = withEntry(null, [100], 0, entry);
    expect(entryFor(vault, [text, 'Another.'], [100, 100], 0)).toEqual(entry);
    expect(entryFor(vault, [text, 'Another.'], [100, 100], 1)).toBeNull();
    expect(entryFor(vault, ['Edited.', 'Another.'], [100, 100], 1)).toBeNull();
  });
  test('entries of swipes that are gone are dropped with the next split', () => {
    const vault = withEntry(withEntry(null, [100, 107], 0, entry), [107], 0, entry);
    expect(Object.keys(vault.kept)).toEqual(['107']);
  });
  test('a damaged entry changes nothing', () => {
    for (const bad of [null, {}, { len: 1 }, { len: 6, hash: 'x', cuts: [{ at: 99, text: 'x' }] }, { len: 'a', hash: 1, cuts: 5 }]) expect(joinReply(text, bad as unknown as VaultEntry)).toBe(text);
    expect(fits(text, entry)).toBe(true);
  });
  test('Notebook updates keep their key when the reply is edited', () => {
    const read = (reply: string) => createNotebookReader()([{ is_user: false, mes: reply, send_date: DATE, swipe_id: 0 }]).map((item: any) => item.key);
    for (const whole of ['Story.\n\n<!--\n<Notebook_Update>\nClue T1: a wet boot print\n</Notebook_Update>\n-->', 'Story.\n\n<Notebook_Update>\nClue T1: a wet boot print\n</Notebook_Update>']) {
      const parts = splitReply(whole)!;
      expect(read(joinReply('Another story.', parts.entry))).toEqual(read(whole));
    }
  });
});
