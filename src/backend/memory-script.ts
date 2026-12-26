// Lumiverse's long-term memory copies the stored replies, hidden blocks and all, and what it remembers comes back in later
// prompts. A regex script of ours in its "memory" placement takes the blocks out of that copy; no saved message changes.
import type { RegexPlacementDTO, SpindleAPI } from 'lumiverse-spindle-types';
import { ALL_HIDDEN_TAGS, HIDDEN_BLOCK_TAGS, RESERVED_BLOCK_TAGS } from '#up/ui/reply-blocks.js';
import type { RadianceSettings } from '../shared/contract';

const SCRIPT_ID = 'radiance_within_memory';

// Upstream's SECRET_NAMES (history-filter.js), which it does not export: these also with a space or a dash.
const SECRET = 'Notebook(?:[_ -]?Update)?|Author[_ -]?Notebook|Seeds[_ -]?Update|Planted[_ -]?Seeds|Relations[_ -]?Update|Current[_ -]?Relations|(?:NPC[_ -]?)?Inner[_ -]?Chatter';
// A comment with one of these goes whole.
const COMMENTED = `${[...new Set([...ALL_HIDDEN_TAGS, ...RESERVED_BLOCK_TAGS.filter((tag: string) => tag.includes('_'))])].join('|')}|${SECRET}`;
// Without a comment only the updates and the secrets go; the other blocks the reader sees.
const BARE = `${HIDDEN_BLOCK_TAGS.filter((tag: string) => tag.endsWith('_Update')).join('|')}|${SECRET}`;
// Lumiverse's Cortex joins several messages before it applies the script. None may reach into the next one.
const NEXT = '\\n\\[(?:USER|CHARACTER) \\| ', IN_COMMENT = `(?:(?!-->|${NEXT})[\\s\\S])`;
// What a block outside a comment does not run over: what follows it has a rule of its own.
const BEYOND = `${NEXT}|<!--|<\\s?\\1\\b[^<>]{0,80}>`;
/**
 * A comment with one of our blocks goes up to its end, or to the end of the message when it was cut off. A block outside a
 * comment goes up to its end tag. One that meets a comment or another of its own name first has no end of its own: it goes up
 * to there, and no further than the first empty line. A World_Update that begins with "[" is a request for the reader and no
 * update (upstream reply-blocks.js, accepts).
 */
export const FIND =
  `<!--(?=${IN_COMMENT}*?<\\s?(?:${COMMENTED})\\b[^<>]{0,80}>)${IN_COMMENT}*(?:-->)?` +
  `|<\\s?(?!World_Update\\b[^<>]{0,80}>\\s*\\[)(${BARE})\\b[^<>]{0,80}>` +
  `(?:(?:(?!${BEYOND})[\\s\\S])*?<\\s?/\\s?\\1\\s?>|(?:(?!\\n[ \\t\\r]*\\n|${BEYOND})[\\s\\S])*)`;

/**
 * Sees that the script is there and gives what to keep about it in the settings. saved: what was kept before. A script the
 * player deleted is not made again. What counts as edited is the pattern: one whose pattern they changed is not written to.
 * One whose other fields they changed, switched off too, still gets a new pattern, and nothing else is written.
 */
export async function keepMemoryScript(spindle: SpindleAPI, userId: string, saved: RadianceSettings['memoryScript']): Promise<NonNullable<RadianceSettings['memoryScript']>> {
  const scripts = spindle.regex_scripts;
  if (saved) {
    const row = await scripts.get(saved.id, userId);
    // One that holds the pattern of now is ours too: it may have been written without the settings being saved.
    if (!row || (row.find_regex !== saved.find && row.find_regex !== FIND)) return saved;
    // The pattern alone, so that the switch stays as the player has it.
    if (row.find_regex !== FIND) await scripts.update(row.id, { find_regex: FIND }, userId);
    return { id: saved.id, find: FIND };
  }
  // There already: the settings were lost, or the extension stopped before it saved them. Nobody can tell whether its pattern
  // was edited, so it is left as it is.
  for (let offset = 0; ;) {
    const { data, total } = await scripts.list({ limit: 200, offset, userId });
    const found = data.find(row => row.script_id === SCRIPT_ID && row.can_mutate);
    if (found) return { id: found.id, find: FIND };
    offset += data.length;
    if (!data.length || offset >= total) break;
  }
  const { id } = await scripts.create({
    name: 'Radiance Within: hidden blocks stay out of memory',
    script_id: SCRIPT_ID,
    description: 'Keeps the hidden update blocks of replies, and the secrets in them, out of Lumiverse\'s long-term memory. Radiance Within adds this once. Switch it off if you do not want it.',
    find_regex: FIND,
    // As upstream's filters leave a line break, so that no two sentences join.
    replace_string: '\n',
    flags: 'gi',
    // The host has this placement; the published types do not name it yet.
    placement: ['memory'] as unknown as RegexPlacementDTO[],
    scope: 'global',
    target: 'response',
    substitute_macros: 'none',
  }, userId);
  return { id, find: FIND };
}
