// Body State tracking for story replies: the player's body as the story leaves it.
// Each story reply receives the injuries and resources on record and reports what
// changed in a hidden <Body_Update> block, one line per body part or resource with
// its complete new state. Nothing is written back by the host: the workspace and
// the pop-up read the active transcript, so swipes, edits and deleted replies count
// as shown, and the author's own change takes the story's reports into the record.
import { BODY_REGIONS, BODY_ORGANS, BODY_CONDITIONS, INJURY_LEVELS, UNASSESSED, chatTrackers, normalizeBodyValue, unassessedBodyRecords } from './body-state-model.js';
import { locateHiddenBlocks, replyKey, takenIn, BLOCK_PLACEMENT } from './reply-blocks.js';
import { plainRow, saysNoNews } from './loose-lines.js';
import { BLOOD_FLOOR, bloodLost, bloodTracker, lossScale, partsNow } from './blood-loss.js';

export const BODY_ABSORBED_MAX = 20000;
const LIMITS = Object.freeze({ ops: 48, note: 200, resource: 160 });
const squash = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const fold = value => squash(value).normalize('NFKC').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
// Resources have names in the language of the story: Мана and Выносливость are two.
const sameName = (a, b) => (fold(a) || squash(a)) === (fold(b) || squash(b));
// Marks and digits as a Japanese or Chinese keyboard writes them.
const plainMarks = text => text.replace(/[０-９：｜＋／％－]/g, mark => String.fromCharCode(mark.charCodeAt(0) - 0xfee0));

// The words a reply may use for each part. Limbs need a side.
const PART_WORDS = [
  ['brain', 'organs', 'brain'], ['right eye', 'organs', 'right_eye'], ['left eye', 'organs', 'left_eye'],
  ['right lung', 'organs', 'right_lung'], ['left lung', 'organs', 'left_lung'], ['heart', 'organs', 'heart'], ['liver', 'organs', 'liver'],
  ['stomach', 'organs', 'stomach_organ'], ['intestines', 'organs', 'intestines'], ['bowels', 'organs', 'intestines'], ['guts', 'organs', 'intestines'],
  ['right kidney', 'organs', 'right_kidney'], ['left kidney', 'organs', 'left_kidney'],
  ['head', 'regions', 'head'], ['face', 'regions', 'head'], ['skull', 'regions', 'head'], ['neck', 'regions', 'head'], ['jaw', 'regions', 'head'], ['nose', 'regions', 'head'], ['scalp', 'regions', 'head'], ['forehead', 'regions', 'head'],
  ...['ear', 'mouth', 'lip', 'cheek', 'temple', 'throat', 'chin', 'brow', 'eyebrow', 'tongue', 'teeth', 'tooth', 'nape'].map(word => [word, 'regions', 'head']),
  ['thorax', 'regions', 'thorax'], ['chest', 'regions', 'thorax'], ['torso', 'regions', 'thorax'], ['ribs', 'regions', 'thorax'], ['back', 'regions', 'thorax'], ['upper body', 'regions', 'thorax'],
  ...['rib', 'rib cage', 'ribcage', 'collarbone', 'clavicle', 'spine', 'sternum', 'breastbone', 'breast', 'shoulder blade'].map(word => [word, 'regions', 'thorax']),
  ...['groin', 'buttock', 'tailbone', 'flank', 'navel', 'midriff'].map(word => [word, 'regions', 'stomach']),
  ['abdomen', 'regions', 'stomach'], ['belly', 'regions', 'stomach'], ['gut', 'regions', 'stomach'], ['waist', 'regions', 'stomach'], ['hip', 'regions', 'stomach'], ['hips', 'regions', 'stomach'], ['pelvis', 'regions', 'stomach'], ['side', 'regions', 'stomach'],
];
const LIMB_WORDS = { arm: ['arm', 'hand', 'wrist', 'forearm', 'elbow', 'shoulder', 'fingers', 'finger', 'palm', 'knuckles', 'knuckle', 'upper arm', 'thumb', 'index finger', 'middle finger', 'ring finger', 'little finger', 'pinky', 'bicep', 'biceps', 'triceps', 'armpit'], leg: ['leg', 'foot', 'ankle', 'knee', 'thigh', 'shin', 'calf', 'heel', 'toes', 'toe', 'big toe', 'sole', 'instep', 'hamstring'] };
// What there are two of. Without a side, the plural means both.
const PAIRS = [...['arms', 'hands', 'wrists', 'forearms', 'elbows', 'shoulders', 'palms', 'upper arms'].map(word => [word, 'regions', 'arm']), ...['legs', 'feet', 'ankles', 'knees', 'thighs', 'shins', 'calves', 'heels', 'hamstrings'].map(word => [word, 'regions', 'leg']),
  ['eyes', 'organs', 'eye'], ['lungs', 'organs', 'lung'], ['kidneys', 'organs', 'kidney']];
const LEVEL_WORDS = [
  ['healthy', 'healthy'], ['fine', 'healthy'], ['unhurt', 'healthy'], ['uninjured', 'healthy'], ['healed', 'healthy'], ['none', 'healthy'],
  ['lightly injured', 'light'], ['light', 'light'], ['minor', 'light'], ['bruised', 'light'], ['scratched', 'light'], ['sore', 'light'],
  ['severely injured', 'severe'], ['severe', 'severe'], ['serious', 'severe'], ['badly injured', 'severe'],
  ['critically injured', 'critical'], ['critical', 'critical'],
  ['lost', 'lost'], ['missing', 'lost'], ['severed', 'lost'], ['destroyed', 'lost'], ['unresponsive', 'lost'],
  ['injured', 'injured'], ['hurt', 'injured'], ['moderate', 'injured'], ['wounded', 'injured'],
];
const CONDITION_WORDS = { bleeding: 'bleeding', bleeds: 'bleeding', bleed: 'bleeding', hemorrhage: 'bleeding', haemorrhage: 'bleeding', hemorrhaging: 'bleeding', haemorrhaging: 'bleeding', fracture: 'fracture', fractured: 'fracture', broken: 'fracture', infection: 'infection', infected: 'infection', poisoned: 'poisoned', poison: 'poisoned', poisoning: 'poisoned', envenomed: 'poisoned', envenomated: 'poisoned', venom: 'poisoned',
  bandaged: 'bandaged', bandage: 'bandaged', splinted: 'bandaged', healing: 'healing', recovering: 'healing', burn: 'burn', burned: 'burn', burnt: 'burn', treated: 'treated', stitched: 'treated',
  // Looked after or closed, in other words.
  splint: 'bandaged', sling: 'bandaged', tourniquet: 'bandaged', sutured: 'treated', sewn: 'treated', cauterized: 'treated', cauterised: 'treated', stabilized: 'treated', stabilised: 'treated', disinfected: 'treated', salved: 'treated', medicated: 'treated', antidote: 'treated',
  healed: 'healing', mending: 'healing', mended: 'healing', scarred: 'healing', scarring: 'healing', scabbed: 'healing', scabbing: 'healing', clotted: 'healing', clotting: 'healing' };
// These say so only where they stand alone: "wrapped", not "wrapped in linen".
const CONDITION_ALONE = { dressed: 'bandaged', wrapped: 'bandaged', cleaned: 'treated', tended: 'treated' };
const LABEL = Object.fromEntries([...BODY_REGIONS, ...BODY_ORGANS].map(item => [item.id, item.label]));
const LEVEL = Object.fromEntries(INJURY_LEVELS.map(item => [item.id, item])), RANK = Object.fromEntries(INJURY_LEVELS.map((item, rank) => [item.id, rank]));
const CONDITION = Object.fromEntries(BODY_CONDITIONS.map(item => [item.id, item.label]));

// "Left forearm" → { kind: 'regions', id: 'left_arm' }; null when it is not one body part.
export function bodyPart(name) {
  // "L. arm", "Left arm/hand"
  const words = fold(name.replace(/^\s*(L|R)\b\.?(?=\s)/, (_, side) => side === 'L' ? 'left' : 'right')).replace(/^(?:the|his|her|their|my|your)\s+/, '');
  if (!words) return null;
  for (const [word, kind, id] of PART_WORDS) if (words === word || words === `${word}s`) return { kind, id };
  const side = /\bleft\b/.test(words) ? 'left' : /\bright\b/.test(words) ? 'right' : null;
  const rest = words.replace(/\b(?:left|right|upper|lower)\b/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [limb, list] of Object.entries(LIMB_WORDS)) if (list.includes(rest) || list.some(word => rest === `${word}s`)) return side ? { kind: 'regions', id: `${side}_${limb}` } : null;
  // "Left side" or "upper back": a part that has no sides.
  for (const [word, kind, id] of PART_WORDS) if (rest === word && kind === 'regions') return { kind, id };
  return null;
}
// Every part a line names: "Both legs" and "Lungs" are two, "Left arm and left leg" as well.
export function bodyParts(name) {
  const one = bodyPart(name);
  if (one) return [one];
  const joined = /^\s*((?:left|right|[LR]\.?)\s+)([\p{L} ]+?)\s*\/\s*([\p{L} ]+?)\s*$/iu.exec(name), halves = joined ? [joined[2], joined[3]].map(word => bodyPart(joined[1] + word)) : [];
  if (halves.length && halves.every(part => part?.id === halves[0]?.id && part)) return [halves[0]];
  const words = fold(name.replace(/[&+/,]/g, ' and ')).replace(/^(?:the|his|her|their|my|your)\s+/, ''), said = words.replace(/^(?:both(?: of)?(?: the| his| her| their)?|left and right|right and left|two)\s+/, '');
  const pair = PAIRS.find(([word]) => said === word || (said !== words && said === (word === 'feet' ? 'foot' : word === 'calves' ? 'calf' : word.slice(0, -1))));
  if (pair) return ['left', 'right'].map(side => ({ kind: pair[1], id: `${side}_${pair[2]}` }));
  const parts = words.split(' and ').filter(Boolean), all = parts.length > 1 ? parts.map(bodyParts) : [];
  return all.every(found => found.length) ? all.flat().filter((part, n, list) => list.findIndex(item => item.id === part.id) === n) : [];
}
// "Light → severe": what stands behind the last arrow is how it is now.
const STEP = /\s*(?:[-–—=]+>|→|⇒|➔|➜)\s*/;
const lastStep = text => String(text ?? '').split(STEP).filter(part => part.trim()).at(-1) ?? '';
// "Nearly healed" is still hurt and "nearly severed" is not lost; "not injured" and
// "no longer critical" deny the level they name.
const NOT = '(?:not|never|no longer|isnt|arent|wasnt)(?: yet| really)?';
const NEARLY = `(?:nearly|almost|mostly|largely|partly|partially|half|barely|somewhat|${NOT} (?:fully|completely|entirely|totally|quite))`;
// Said by what happened to it, for a line that names no level at all: "deep cut", "sprained", "amputated".
const HAPPENED = [
  [/\b(?:amputated|(?:cut|torn|ripped|bitten|chopped|hacked) off)\b|^(?:(?:is|now|completely|entirely|all) )*gone$/, 'lost'], [/\b(?:crushed|mangled|shattered|shredded|impaled)\b/, 'severe'],
  [/\b(?:cut|gash(?:ed)?|slash(?:ed)?|lacerat\w+|sprain(?:ed)?|dislocat\w+|stab(?:bed)?(?: wound)?|pierced|punctured|torn|shot|bitten|fractured?|broken|wound|injury)\b/, 'injured'],
  [/\b(?:mild(?:ly)?|slight(?:ly)?|small|shallow|bruis\w+|scratch\w*|scrap(?:ed|e|es)|graz(?:ed|e)|swollen|stiff|numb|tender|aching|aches|stinging|tingling|chafed|strained|scab\w*)\b/, 'light'],
];
const happenedTo = text => { const value = fold(lastStep(text)); return DENIED.test(value) ? null : (HAPPENED.find(([pattern, id]) => id === 'light' && /\b(?:mild|slight|small|shallow)/.test(value) && pattern.test(value)) ?? HAPPENED.find(([pattern]) => pattern.test(value)))?.[1] ?? null; };
// "Severe headache", "lost consciousness", "severed tendon", "missing two fingers": the word is of something
// smaller than the part, so it is no level of the part.
const FEW = '(?: (?:some|all|most|much|an?|the|his|her|their|your|my|its|one|two|three|four|five|few|several|of|part|half|left|right|little|index|middle|ring|big|tips?|lots?))*', GONE = '\\b(?:lost|losing|missing|severed|destroyed)', LESSER = [
  [/\b(?:severe|critical|serious)(?= (?:[\p{L}-]+ )?(?:pain|headaches?|migraines?|aches?|aching|soreness|cramps?|cramping|hunger|thirst|nausea|fatigue|exhaustion|tiredness|dizziness|vertigo|itch(?:ing)?|stiffness|numbness|chills?|hangover|tension|stress|anxiety|discomfort)\b)/giu, 'light'],
  [new RegExp(`${GONE}(?=${FEW} (?:consciousness|awareness|feeling|sensation|strength|grip|balance|focus|concentration|colou?r|blood|weight|breath|sleep|hair|skin|nails?|fingernails?|toenails?|tooth|teeth|fur|scales?|feathers?)\\b)`, 'gi'), 'light'],
  [new RegExp(`${GONE}(?=${FEW} (?:fingers?|fingertips?|thumbs?|pinky|toes?|ears?|earlobes?|nose|eyes?|eyebrows?|lips?)\\b)`, 'gi'), 'injured'],
  [new RegExp(`${GONE}(?=${FEW} (?:tendons?|nerves?|arter(?:y|ies)|veins?|muscles?|ligaments?|flesh|chunks?|pieces?)\\b)`, 'gi'), 'severe'],
];
// "Recovered", "back to normal", "good as new": a part that is well, where no level is named.
const WELL = new RegExp(`^(?:(${NEARLY}) )?(?:now |all |fully |completely |entirely |totally |as )*(?:recovered|restored|normal|intact|mended|cured|whole(?: again)?|regrown|regenerated|unharmed|undamaged|unscathed|ok(?:ay)?|(?:as )?good(?: as new| again| condition| shape| health)?|like new|awake|conscious|alert|in (?:good|perfect|full) (?:condition|shape|health|order)|back to normal|no (?:injur(?:y|ies)|wounds?|damage))(?: (?:again|now|left|by (?:magic|healing)))*$`);
const wellOf = text => { const said = WELL.exec(fold(lastStep(text).split(/[,;(]/)[0])); return !said ? null : said[1] ? 'light' : 'healthy'; };
const LEVEL_NEAR = { healthy: 'light', lost: 'critical' };
const LEVEL_DENIED = { healthy: 'injured', light: 'healthy', injured: 'healthy', severe: 'injured', critical: 'severe', lost: null };
const LEVEL_READ = LEVEL_WORDS.map(([word, id]) => [new RegExp(`(?:\\b(${NEARLY})(?: fully| completely| entirely)? |\\b(${NOT}) )?\\b${word}\\b( (?:partly|partially|mostly|halfway|somewhat)\\b)?`, 'g'), id, word]);
const LEVEL_ANY = LEVEL_WORDS.map(([word]) => word).join('|');
const LEVEL_FROM = new RegExp(`\\b(?:${LEVEL_ANY}) to (?=(?:now )?(?:${LEVEL_ANY})\\b)`, 'g');
function levelOf(text) {
  const value = fold(LESSER.reduce((said, [pattern, level]) => said.replace(pattern, level), lastStep(text)).replace(/(?<!\d)\d{1,2}(?:[.,]\d+)?\s*%/g, ' almost ')).replace(LEVEL_FROM, '');
  // The first level a line names counts, and one it plainly gives before one it only comes near to or denies.
  let best = null;
  for (const [pattern, id, word] of LEVEL_READ) for (const match of value.matchAll(pattern)) {
    const now = match[1] || match[3] ? LEVEL_NEAR[id] ?? id : match[2] ? LEVEL_DENIED[id] : id;
    const at = match.index + match[0].lastIndexOf(word), plain = now === id;
    if (now && (!best || (plain === best.plain ? at < best.at : plain))) best = { id: now, at, plain };
  }
  return best?.id ?? null;
}
// "No longer bleeding", "infection cleared" and "bleeding (stopped)" are no conditions;
// "bleeding will not stop" still is one.
const OVER = '(?:stopped|ceased|cleared|gone|ended|none|staunched|stanched|stemmed|healed|cured|removed|neutrali[sz]ed|purged|flushed|controlled|under control|contained|halted|clotted|dried|subsided|resolved|sealed|arrested|averted|avoided|prevented|ruled out|absent)';
// "Risk of infection", "may be poisoned", "needs to be bandaged", "old fracture": not so now.
const MAYBE = /\b(?:risks?|risking|danger|chance|possibl[ey]|potential(?:ly)?|might|may|could|would|prone|prevents?|preventing|against|threat|if|unless|needs?|must|should|to be)\b/, MAYBE_AFTER = /^ (?:risk|(?:is )?(?:possible|likely|unlikely))\b/;
const FORMER = /\b(?:old|healed|mended|former|past|previous(?:ly)?|earlier)(?: \w+)?$/, WAS_BLEEDING = /\b(?:was|were|been|previously|earlier|dried)$/;
// "Broken skin" and "fever broken" are no broken bone.
const NO_BONE = /^ (?:skin|nails?|fingernails?|toenails?|blisters?|(?:blood )?vessels?|veins?|heart|heartbeat|spirit|sleep|focus|concentration|fever|curse|spell|seal|blood)\b/, NO_BONE_BEFORE = /\b(?:fever|skin|curse|spell|seal|nails?|blisters?|spirit|heart)(?: (?:is|has|was|finally|now))*$/;
const NOT_OVER = new RegExp(`\\b(?:not|never|cannot|cant|wont|(?:is|are|was|has|have|had|does|did)nt)(?: yet| be| been| fully| completely| entirely)* (?:stop|stopping|cease|clear|end|heal|${OVER})\\b`, 'g');
const DENIED = /\b(?:no|not|never|without|non|nor|neither|zero|free (?:of|from)|stopped|ceased|(?:is|are|was|were|has|have|had|does|do|did)nt)\b/;
const OVER_AFTER = new RegExp(`^ (?:(?:has|have|had|is|was|been|now|finally|fully|completely|entirely|already) )*${OVER}\\b`);
const ENDS = new Set(['bleeding', 'fracture', 'infection', 'burn']); // an old one is over; "was poisoned" still is
export function conditionsOf(text) {
  const said = lastStep(text);
  if (/^(?:none|no|clear|nothing)?$/.test(fold(said))) return [];
  const found = [];
  for (const piece of said.split(/[,;/+&.،，、；]|\b(?:and|but|still|only|though|although|however)\b/i)) {
    const value = fold(piece).replace(NOT_OVER, ' ').replace(/\b(?:in|with|wearing) an? (?:plaster )?cast\b|\bplaster cast\b/g, 'splint').replace(/ +/g, ' '), alone = value.trim().split(' ').length < 3;
    for (const match of value.matchAll(/[^ ]+/g)) {
      const id = CONDITION_WORDS[match[0]] ?? (alone ? CONDITION_ALONE[match[0]] : null), front = value.slice(0, match.index).trimEnd(), rest = value.slice(match.index + match[0].length);
      if (!id || found.includes(id) || DENIED.test(front) || OVER_AFTER.test(rest) || MAYBE.test(front) || MAYBE_AFTER.test(rest)) continue;
      if ((ENDS.has(id) && FORMER.test(front)) || (id === 'bleeding' && WAS_BLEEDING.test(front))) continue;
      if (match[0] === 'broken' && (NO_BONE.test(rest) || NO_BONE_BEFORE.test(front))) continue;
      found.push(id);
    }
  }
  return found;
}
// Whether a note tells of care: "stitched up by Rem", "healed over", and not "needs to be stitched".
export const careIn = note => conditionsOf(note).some(id => ['bandaged', 'healing', 'treated'].includes(id));
// "4,990" and "4.990" are thousands.
const number = text => { const n = Number(String(text).replace(/^\d{1,3}(?:\.\d{3})+$/, all => all.replace(/\./g, '')).replace(/,/g, '')); return Number.isFinite(n) ? n : null; };

// The amount a resource line gives: "45/100 | winded", "4200 mL/5000 mL", "100/100 → 48/100",
// "84%" (of the most there is), and "-20" or "+15", which change what was there.
const AMOUNT = '\\d+(?:[.,]\\d+)*', UNIT = '(?!of\\b)[\\p{L}\\p{M}%]{0,8}', ASIDE = '\\s*[.,;،，、；].*|\\s+[-–—]\\s.*';
const METER = new RegExp(`^([-+−–]?)(${AMOUNT})\\s*(${UNIT})\\s*(?:/\\s*(${AMOUNT})\\s*(${UNIT})(?:\\s+(?!of\\b)\\p{L}.*|${ASIDE})?|${ASIDE})?$`, 'iu');
function meterOf(text) {
  const match = text.replace(/(?<![\d.,])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?![\d.,])/g, all => all.replace(/\D/g, '')).split(STEP).map(step => METER.exec(step.trim())).filter(Boolean).at(-1);
  if (!match) return null;
  const [, sign, amount, unit, most, mostUnit] = match, litres = /^l(?:it(?:er|re)s?)?$/i.test(unit || mostUnit || '');
  // "4,2 L" has a decimal comma.
  const read = said => number(litres ? said.replace(/^(\d{1,2}),(\d{1,2})$/, '$1.$2') : said), value = read(amount), max = most ? read(most) : null;
  if (value === null) return null;
  const percent = /%|^percent$/i.test(unit || mostUnit || '') && (max === null || max === 100);
  return { value: sign && sign !== '+' ? -value : value, max: percent ? null : max, ...(percent ? { percent } : {}), ...(sign ? { change: true } : {}), ...(litres ? { litres } : {}) };
}
// Where a line goes on with another resource: "48/100, Mana: 60/100", "48/100, Mana 60/100".
const NEXT_RESOURCE = /[,;،，、；]\s*(?:and\s+)?(?=[^\d\s:+-][^:,;]{0,39}?(?::\s*[-+−]?\d|\s\d[\d.,]*\s*\/\s*\d))/iu;

// "depleted", "fully restored", "half", "spent 20", "down to 40", "40 of 100": an amount said in words.
function meterSaid(text) {
  const said = squash(text).toLowerCase().replace(/[.!]+$/, '').replace(/(\d)\s+(?:out )?of\s+(?:the\s+)?(?=\d)/, '$1/');
  if (/^(?:fully |completely |all |entirely )?(?:depleted|empty|drained|spent|used up|run dry|gone|none|zero)$/.test(said)) return { value: 0 };
  if (/^(?:now |back to |at )?(?:fully |completely |entirely )?(?:full|restored|recovered|replenished|refilled|recharged|max(?:ed|imum)?|topped (?:up|off))$/.test(said)) return { value: 100, percent: true };
  if (/^(?:about |around )?(?:half|halved|half(?:way)? (?:full|empty|gone))$/.test(said)) return { value: 50, percent: true };
  const down = /^(?:spent|used|lost|drained|cost|(?:reduced|decreased|lowered|dropped|down|fell) by|minus)\s+(\d[\d.,]*\s*%?)(?=\s|$)/.exec(said), up = down ? null : /^(?:recovered|regained|restored|gained|(?:increased|raised|up|rose|recovered) by|plus)\s+(\d[\d.,]*\s*%?)(?=\s|$)/.exec(said);
  if (down || up) return meterOf(`${down ? '-' : '+'}${(down ?? up)[1]}`);
  const now = /^(?:(?:now |back )?(?:down|up|dropped|reduced|rose|raised|restored|recovered|fell)(?: back)? (?:to|at)|now(?: at)?|at|about|around|roughly|~)\s*(\d.*)$/.exec(said);
  return meterOf(now ? now[1] : said);
}
// "45/100 | winded after the climb": why a resource stands where it does. The cells of a line that
// name another resource, or repeat the example, say nothing about this one.
const resourceNote = cells => { const said = cells.map(squash).filter(cell => cell && !/^[^\d:]{1,40}:\s*[-+−]?\d/.test(cell) && !/^why it (?:changed|stands there)\b/i.test(cell) && !/^(?:none|n\/a|-+)$/i.test(cell) && !SAME.test(cell)).join(', ').replace(/^(?:why|reason|note|because)\s*:\s*/i, ''); return said.length > LIMITS.resource ? `${said.slice(0, LIMITS.resource - 1).trimEnd()}…` : said; };
// "0/100 (spent on Shamak)", "0/100, spent on Shamak": the reason without its bar.
const ASIDE_NOTE = /^[-+−–]?\d[\d.,]*\s*[\p{L}%]{0,8}(?:\s*\/\s*\d[\d.,]*\s*[\p{L}%]{0,8})?\s*(?:[(（]\s*([^()（）]+)[)）]|(?:[,;，；]|\s[-–—])\s*(.+))$/u;
const asideNote = text => { const said = ASIDE_NOTE.exec(text), words = said?.[1] ?? said?.[2] ?? ''; return /^\p{L}{3}/u.test(words) && !/^(?:was|from|previously|formerly|of|max(?:imum)?|full|current(?:ly)?)\b[^\p{L}]*$/iu.test(words) && !/→|->/.test(words) ? resourceNote([words]) : ''; };
// The lines of the example in bodyPrompt, copied as they stand.
const TEMPLATE = /^\W*(?:(?:body )?part\s*:\s*level\b|resource(?: name)?\s*\+?\s*:\s*(?:name |new )*value\b)/i;
const SAME = /^(?:(?:still |the )*same(?: as before)?|(?:still )?unchanged|no changes?|as before|stable)\.?$/i;
const NO_HARM = /^(?:no (?:new |visible |other )*(?:injur(?:y|ies)|wounds?|damage)|unhurt|uninjured|unharmed)\.?$/i;
const WHOLE = /^(?:(?:his|her|their|my|your|the)\s+)?(?:(?:whole|full|entire) body|body|all(?: (?:body )?parts)?|every(?:thing|where| part))$/i, VAGUE = /^(?:(?:his|her|their|my|your|the)\s+)?(?:overall|general|condition|health|state|status)(?: (?:condition|state|health))?$/i;
const FIELD_NAME = /^(?:(?:injury )?level|severity|injury|status|conditions?|state|notes?|looks?(?: like)?|appearance|description|now)\s*(?:[:=]\s*|\s+(?=(?:healthy|light|injured|severe|critical|lost|bleeding|fracture|infection|burn|poisoned|bandaged|treated|healing|none)\b))/i;
// What a part's line says, whichever way its three fields are told apart: "light | healing | scab",
// "light, healing, scab", "light (healing) - scab", "Level: light | Note: scab".
function partSaid(rest) {
  const [first = '', ...more] = rest.split('|').map(part => squash(part).replace(FIELD_NAME, ''));
  if (SAME.test(first) && more.every(part => !part || SAME.test(part))) return { same: true };
  const pieces = lastStep(first).split(/\s*[,;()，、；（）]\s*|\s+[-–—]\s+/).map(piece => piece.replace(/^[-–—]\s*/, '')).filter(Boolean);
  const level = levelOf(first) ?? (happenedTo(first) || conditionsOf(rest.split('|').slice(0, 2).join(' , ')).some(id => id !== 'healing') ? null : wellOf(first));
  // A second field that names no condition is what the part looks like.
  const listed = more.length ? conditionsOf(more[0]) : [], none = !more.length || /^(?:none|no|clear|nothing|-+)?$/i.test(more[0]), as = SAME.test(more[0] ?? '');
  const isNote = !none && !as && more.length === 1 && !listed.length && !conditionEnds(more[0]).length;
  const told = conditionsOf(first);
  // A part that is well heals no more.
  const conditions = [...new Set([...listed, ...told])].filter(id => id !== 'healing' || level !== 'healthy');
  let note = squash((isNote ? more : more.slice(1)).join(' | ')).replace(FIELD_NAME, '');
  if (/^(?:none|n\/a|-+)$/i.test(note) || SAME.test(note)) note = '';
  const own = pieces.filter(piece => !levelOf(piece) && !wellOf(piece) && !conditionsOf(piece).length && !conditionEnds(piece).length && !/^(?:none|no|clear|now)$/i.test(piece));
  // A condition told in a whole phrase, "a deep stab wound bleeding between your fingers", is the look of it too.
  if (!note && more.length === 1 && listed.length && more[0].split(/[,;]/).some(piece => piece.trim().split(' ').length > 3)) note = more[0];
  if (!note && level && own.length) note = own.join(', ');
  const ends = [...conditionEnds(first), ...conditionEnds(more[0] ?? '')], guess = level ? null : happenedTo(first);
  if (!level && !guess && !told.length && !ends.length && !as && !listed.length) return null;
  if (guess && !note) note = squash(first);
  return { severity: level ?? guess ?? 'injured', ...(level || guess && !told.length ? {} : { keep: true }), conditions, ...(as || !level && !guess && !conditions.length ? { stay: true } : {}), ...(ends.length ? { ends } : {}), note: note.slice(0, LIMITS.note) };
}
// "Bleeding stopped", "no longer infected": the conditions a line takes back.
function conditionEnds(text) {
  const value = fold(lastStep(text)), found = [];
  if (!DENIED.test(value) && !new RegExp(OVER).test(value)) return found;
  for (const [match] of value.matchAll(/[^ ]+/g)) { const id = CONDITION_WORDS[match]; if (id && !found.includes(id) && !conditionsOf(text).includes(id)) found.push(id); }
  return found;
}
// A finger that is lost is no lost arm, and an eye, an ear or a tooth no lost head: they hurt the part, and its note names them.
const SMALL = /\b(?:(?:index |middle |ring |little |big )?finger|thumb|pinky|knuckle|toe|ear|nose|tooth|teeth|lip|eyebrow)s?\b/, OF_HEAD = /\b(?:eyes?|ears?|nose|tooth|teeth|tongue|hair|consciousness|memor(?:y|ies)|unresponsive|unconscious|asleep)\b/;
function partOnly(said, name, id, rest) {
  const small = SMALL.exec(fold(name))?.[0], text = fold(rest);
  if (small) {
    const severity = said.severity === 'healthy' || said.severity === 'light' ? said.severity : /t(?:oo|ee)th|eyebrow/.test(small) ? 'light' : 'injured';
    return { ...said, severity, note: said.severity === 'healthy' || fold(said.note).includes(small) ? said.note : `${small[0].toUpperCase()}${small.slice(1)}${said.note ? `: ${said.note}` : ''}`.slice(0, LIMITS.note) };
  }
  if (/_eye$/.test(id) && said.severity === 'injured' && /\b(?:lost|missing|destroyed)\b(?: \w+){0,2} eyes?\b/.test(text)) return { ...said, severity: 'lost' };
  if (said.severity !== 'lost') return said;
  if (['head', 'brain'].includes(id) && OF_HEAD.test(text)) return { ...said, severity: 'injured' };
  return ['head', 'thorax', 'stomach'].includes(id) && !BODY_REGIONS.some(part => part.label.toLowerCase() === fold(name)) ? { ...said, severity: 'severe' } : said;
}
// "Left arm (Dominant)": what a part is, and nobody's name.
const OF_PART = /^(?:dominant|main|off|sword|shield|weapon|bow|spear|writing|casting|good|bad|upper|lower|inner|outer|front|back|rear|mid(?:dle)?|both|base|tip|side|left|right|prosthetic|artificial|mechanical|magic(?:al)?|cursed|natural|demon|dragon|beast|primary|secondary|external|internal|exterior|interior|skin|bone|muscle|flesh|joint|general|overall|now|new|old|same|your?|player|user|self|none)\b/i;
// What one line of a <Body_Update> block reports: nothing when it cannot be read. names: the player's own.
function bodyOps(given, names = []) {
  let line = given;
  // "Left arm | light | healing", "Left arm = light", "Mana 40/100": told apart without a colon.
  if (!/^[^:|]{1,60}:/.test(line)) {
    const cut = /^\s*([^:|=]{1,60}?)\s*(?:\||=|\s[-–—]\s)\s*(.+)$/.exec(line), amount = /^\s*(\p{L}[^\d:|=+−-]{0,38}?)\s+([-+−]?\d.*)$/u.exec(line);
    if (cut && bodyParts(cut[1]).length) line = `${cut[1]}: ${cut[2].replace(/\s+[-–—]\s+/g, ' | ')}`;
    else if (amount && !bodyParts(amount[1]).length) line = `${amount[1]}: ${amount[2]}`;
  }
  const match = /^\s*(?:[-*•]\s*)?([^:|]{1,60}?)\s*:\s*(.+?)\s*$/.exec(line);
  if (!match) return [];
  let [, name, rest] = match;
  // "Part: Left arm | injured | …", "Resource: Stamina 40/100": the name stands behind the word.
  const inner = /^(?:(?:body )?part|resources?(?: name)?)$/i.test(squash(name)) && /^([^|:]{1,40}?)\s*(?:[|:]\s*|\s(?=[-+−]?\d))(.+)$/.exec(rest);
  if (inner) return bodyOps(`${inner[1]}: ${inner[2]}`, names);
  // A new resource: "Resource+: Mana 60/100".
  const added = /^(?:resource\s*\+|new resource|resource added)$/i.test(squash(name)) && /^(.{1,40}?)\s*[:|]?\s+(\d[\d,.]*)(?:\s*\/\s*(\d[\d,.]*))?\s*([\p{L}\p{M}%]{0,8})(?:\s*[|(（,;，；].*)?$/u.exec(squash(rest));
  if (added) {
    const value = number(added[2]), max = number(added[3] ?? added[2]);
    const note = resourceNote(rest.split('|').slice(1));
    return value === null || !max ? [] : [{ op: 'resource+', label: squash(added[1]), value, max, unit: added[4] || '', ...(note ? { note } : {}) }];
  }
  // "Kei.Left arm", "Kei's left arm" and "Kei - Left arm" are this body only when Kei is the player.
  const owned = /^([^.:]{1,40}?)(?:\.\s*|['’]s\s+|\s+[-–—]\s+)(\S.*)$/.exec(name);
  if (owned && !/^[LR]$/.test(owned[1]) && bodyParts(owned[2]).length) { if (!names.some(own => fold(own) === fold(owned[1]))) return []; name = owned[2]; }
  // "Left arm (light): healing"
  const marked = /^(.+?)\s*\(([^()]+)\)$/.exec(name);
  if (marked && !bodyParts(name).length && bodyParts(marked[1]).length) { name = marked[1]; if (levelOf(marked[2])) rest = `${marked[2]} | ${rest.replace(/^([^|,;]+)[,;]\s*/, '$1 | ')}`; }
  // "Left arm (Emilia's)", "Left arm (Rem)": somebody else's.
  if (marked && names.length && /^\p{Lu}[\p{L}-]+(?: \p{Lu}[\p{L}-]+)?(?:['’]s)?$/u.test(marked[2]) && !names.some(own => fold(own).split(' ').includes(fold(marked[2].replace(/['’]s$/i, '')).split(' ')[0])) && !bodyParts(marked[2]).length && !levelOf(marked[2]) && !conditionsOf(marked[2]).length && !OF_PART.test(marked[2])) return [];
  const parts = bodyParts(name);
  if (parts.length || WHOLE.test(squash(name))) {
    const said = partSaid(rest);
    if (!said) return [];
    if (said.same) return [{ op: 'same' }];
    if (parts.length) return parts.map(part => ({ op: 'part', kind: part.kind, id: part.id, ...partOnly(said, name, part.id, rest) }));
    // The whole body: healed, every hurt part is well again; hurt, it is every part that was not hurt before.
    if (said.keep || said.stay || said.severity === 'lost') return [];
    return [...BODY_REGIONS.map(item => ['regions', item.id]), ...(said.severity === 'healthy' ? BODY_ORGANS.map(item => ['organs', item.id]) : [])].map(([kind, id]) => ({ op: 'part', kind, id, ...said, ...(said.severity === 'healthy' ? { note: '' } : {}), all: true }));
  }
  // "Condition: healthy | none | awake again" speaks of no part: it heals nothing and is no news.
  if (VAGUE.test(squash(name)) && levelOf(rest.split('|')[0]) === 'healthy') return [{ op: 'same' }];
  if (SAME.test(squash(rest.split('|')[0]))) return [{ op: 'same' }];
  // A resource on record: "Stamina: 40/100" or "Stamina: 40", whatever else the line says about it.
  const cells = rest.split('|').map(squash), [first, ...others] = squash(cells[0].replace(/[(（][^()（）]*(?:[)）]|$)/g, ' ')).split(NEXT_RESOURCE);
  const meter = meterOf(first) ?? meterSaid(first), note = !meter ? '' : resourceNote(cells.slice(1)) || (others.length ? '' : asideNote(cells[0]));
  return [...(meter ? [{ op: 'resource', label: squash(name), ...meter, ...(note ? { note } : {}) }] : []), ...others.flatMap(other => bodyOps(/^[^\d:]+:/.test(other) ? other : other.replace(/\s+(?=\d)/, ': '), names)),
    // "Mana: 40/100 | Stamina: 60/100"
    ...cells.slice(1).filter(cell => /^[^\d:]{1,40}:\s*[-+−]?\d[\d.,]*\s*(?:\/\s*\d[\d.,]*)?/.test(cell)).flatMap(cell => bodyOps(cell, names))];
}

// names: what the player is called, for lines that say whose body they mean.
export function parseBodyReply(text, { names = [] } = {}) {
  const located = locateHiddenBlocks(text);
  const found = located?.found.filter(item => item.name === 'Body_Update');
  if (!found?.length) return null;
  const blocks = [];
  for (const block of found) {
    let dropped = 0, other = false;
    const ops = [];
    for (const raw of String(block.body).split('\n')) {
      const line = plainRow(plainMarks(raw));
      // "Character: Emilia" above the lines: what follows is hers, not the player's.
      const whose = /^\W*(?:character|name|target|owner|subject|for|who(?:se body)?)\s*[:=]\s*([^|:]{1,40}?)\W*$/i.exec(line);
      if (whose) { other = names.length > 0 && !names.some(own => fold(own) === fold(whose[1])) && !/^(?:you|(?:the )?(?:player|user|protagonist|main character)|me|self)$/i.test(squash(whose[1])); continue; }
      if (other) continue;
      if (!line || saysNoNews(line) || NO_HARM.test(line) || TEMPLATE.test(line) || /^(?:treatment so far|protective gear)\s*:/i.test(line)) continue;
      const read = bodyOps(line, names);
      if (read.length) ops.push(...read.filter(op => op.op !== 'same')); else dropped++;
    }
    if (ops.length || dropped) blocks.push({ ops: ops.slice(0, LIMITS.ops), dropped, raw: located.source.slice(block.start, block.end) });
  }
  return blocks.length ? { blocks } : null;
}
export const bodyReplyKey = (message, raw) => replyKey('h', message, raw);
export function bodyReplyEntries(message, parsed, index) {
  const seen = new Map();
  return (parsed?.blocks || []).map(block => {
    const n = seen.get(block.raw) || 0;
    seen.set(block.raw, n + 1);
    return { key: bodyReplyKey(message, n ? `${block.raw}#${n}` : block.raw), index, ops: block.ops, dropped: block.dropped };
  });
}

// The author's stored body, from workspace values (a fresh chat is unassessed, with no resources).
export function storedBody(values = {}) {
  const v = values && typeof values === 'object' ? values : {};
  const read = kind => normalizeBodyValue(kind === 'trackers' ? chatTrackers(v) : Object.hasOwn(v, `bodyState.${kind}`) ? v[`bodyState.${kind}`] : (kind === 'regions' || kind === 'organs' ? unassessedBodyRecords(kind) : []), `bodyState.${kind}`, { nativeMode: true });
  return { regions: read('regions'), organs: read('organs'), trackers: read('trackers'), armor: read('armor') };
}

const slug = label => fold(label).replace(/[^a-z0-9 ]+/g, ' ').trim().replace(/ +/g, '_').slice(0, 40) || 'resource';
// The reply the author's last change took in, when it has since been swiped to
// another version: that version counts for nothing until the author's next change.
function replacedTail(list, tail) {
  const present = new Set(list.map(reply => reply?.key));
  const tailKeys = Array.isArray(tail?.keys) ? tail.keys.filter(key => typeof key === 'string') : [];
  return Number.isSafeInteger(tail?.index) && tailKeys.length && !tailKeys.some(key => present.has(key)) ? tail.index : -1;
}
// What a part's line comes to beside what the part was: a line that names no level keeps the one on
// record, "same" keeps its conditions, and "bleeding stopped" takes that one away.
const isHurt = record => !!record && !!record.severity && record.severity !== 'healthy' && record.severity !== UNASSESSED.id;
// The whole body made well closes the wound of a part that is gone, and gives back no part.
const skipsPart = (op, record) => op.all === true && (op.severity === 'healthy' ? !isHurt(record) : isHurt(record));
function partAfter(op, record) {
  if (op.all === true && op.severity === 'healthy' && record?.severity === 'lost') return { severity: 'lost', conditions: [] };
  const own = (Array.isArray(op.conditions) ? op.conditions : []).filter(id => Object.hasOwn(CONDITION, id)), before = record?.conditions ?? [], ends = op.ends ?? [];
  return { severity: op.keep && isHurt(record) ? record.severity : op.severity, conditions: op.stay ? [...new Set([...before, ...own])].filter(id => !ends.includes(id)) : own };
}
// A body that can be changed without touching the record it came from.
export const bodyCopy = base => ({
  regions: (base.regions || []).map(item => ({ ...item, conditions: [...item.conditions] })),
  organs: (base.organs || []).map(item => ({ ...item, conditions: [...item.conditions] })),
  trackers: (base.trackers || []).map(item => ({ ...item })), armor: (base.armor || []).map(item => ({ ...item })),
  lastUpdate: null, dropped: 0, events: [],
});
// Blood is counted in mL, whatever a reply counts it in: "4.2 L", "95" for 95%, and "300 | lost from the cut", which is what went.
function bloodAmount(op, blood) {
  const scale = op.litres && blood.max >= 1000 && op.value <= 20 ? 1000 : 1, given = { ...op, value: op.value * scale, max: op.max && op.max * scale };
  if (given.max || given.percent || given.change) return given;
  const went = /\b(?:lost|loss|spilled|shed)\b/i;
  if (went.test(op.label) || (/^(?:mL )?(?:lost|spilled|shed)\b/i.test(op.note ?? '') && given.value < blood.value / 2)) return { ...given, value: -given.value, change: true };
  return scale === 1 && given.value <= 100 && blood.max >= 1000 && given.value > 0 ? { ...given, percent: true } : given;
}
// What one reply does to a body (view); false when nothing in it counts. reply.minutes: the story time
// since the reply before it. Blood the reply says nothing of is taken off for the wounds that bleed.
export function applyBodyReply(view, reply) {
  const at = reply.index + 1, blood = bloodTracker(view), before = blood && partsNow(view);
  let changed = false, bloodSaid = reply.bloodSaid === true;
  for (let op of reply.ops) {
    if (op?.op === 'part') {
      const record = view[op.kind]?.find(item => item.id === op.id);
      if (!record || skipsPart(op, record)) continue;
      // What was said of a part while it was well, or once it was cared for, says nothing about its new wound.
      const now = partAfter(op, record), over = record.severity === 'healthy' || now.severity === 'healthy' || (RANK[now.severity] > RANK[record.severity] && careIn(record.note));
      record.severity = now.severity;
      record.conditions = now.conditions;
      record.note = op.note || (over ? '' : record.note);
      record.updatedAt = at;
      changed = true;
    } else if (op?.op === 'resource') {
      const bare = op.label.replace(/\s*[(（][^()（）]*[)）]\s*$/, ''), tracker = view.trackers.find(item => sameName(item.label, op.label)) ?? (bare && bare !== op.label ? view.trackers.find(item => sameName(item.label, bare)) : null);
      if (!tracker) { view.events.push({ kind: 'unknown-resource', at, name: op.label }); continue; }
      if (tracker === blood) { bloodSaid = true; op = bloodAmount(op, blood); }
      if (op.max && op.max > 0) tracker.max = Math.min(1e9, op.max);
      // A share of the most there is, or a change to what was there.
      const amount = op.percent ? op.value * tracker.max / 100 : op.value, now = op.change ? tracker.value + amount : amount;
      const left = tracker.value;
      tracker.value = Math.max(0, Math.min(tracker.max, op.percent || op.change ? Math.round(now * 100) / 100 : now));
      // What was said of another amount no longer fits.
      if (op.note) tracker.note = op.note; else if (tracker.value !== left) delete tracker.note;
      changed = true;
    } else if (op?.op === 'resource+') {
      const known = view.trackers.find(item => sameName(item.label, op.label));
      if (known) { known.max = Math.min(1e9, op.max); known.value = Math.max(0, Math.min(known.max, op.value)); if (op.note) known.note = op.note; else delete known.note; changed = true; continue; }
      if (view.trackers.length >= 12) { view.events.push({ kind: 'resources-full', at, name: op.label }); continue; }
      let id = slug(op.label);
      while (view.trackers.some(item => item.id === id)) id += '_2';
      view.trackers.push({ id, label: op.label.slice(0, 60), value: Math.max(0, Math.min(op.max, op.value)), max: Math.min(1e9, op.max), unit: id === 'blood' ? 'mL' : op.unit.slice(0, 20), color: '#9CC5FF', ...(op.note ? { note: op.note } : {}) });
      changed = true;
    }
  }
  if (!blood || bloodSaid) return changed;
  const lost = bloodLost(before, partsNow(view), reply.minutes, blood.max), left = Math.min(blood.value, Math.max(blood.max * BLOOD_FLOOR, blood.value - lost.amount));
  if (left === blood.value) return changed;
  blood.value = Math.round(left * 100) / 100;
  blood.note = `Estimated, bleeding: ${lost.from.map(id => LABEL[id]).join(', ')}`;
  return true;
}
// The replies that can be read, oldest first, each with whether it counts now: true, or 'taken' for
// one the author's record already holds, or false for a new version of the last of those.
export function countedReplies(replies, { absorbed = [], tail = null } = {}) {
  const list = Array.isArray(replies) ? replies : [], skip = takenIn(absorbed, list), replacedAt = replacedTail(list, tail);
  // Time that passed before the author's last change is in the record already.
  const last = Math.max(-1, ...list.filter(reply => skip.has(reply?.key)).map(reply => reply.index));
  for (const reply of list) if (reply?.onlyTime && reply.index < last) skip.add(reply.key);
  return list.filter(reply => reply && Array.isArray(reply.ops) && Number.isSafeInteger(reply.index) && reply.index >= 0).map(reply => ({ reply, counts: skip.has(reply.key) ? 'taken' : reply.index !== replacedAt }));
}
export function projectBody(stored, replies, { absorbed = [], tail = null } = {}) {
  const view = bodyCopy(stored && typeof stored === 'object' ? stored : storedBody({}));
  for (const { reply, counts } of countedReplies(replies, { absorbed, tail })) {
    if (counts === 'taken') continue;
    if (Number.isSafeInteger(reply.dropped) && reply.dropped > 0) view.dropped += reply.dropped;
    if (counts && applyBodyReply(view, reply)) view.lastUpdate = { at: reply.index + 1, index: reply.index };
  }
  return view;
}

// The injury history: what the story's replies reported for each body part,
// oldest first, from every reply in the active transcript (also the ones the
// author has since taken into the record), as the body counts them (absorbed and
// tail as for projectBody). Each entry says what the part was before (from, and
// its conditions in was): the last report, or for a reply not yet taken in, the
// author's record (stored). A report
// that repeats what the part already was adds nothing, a first report of a
// healthy part that was never hurt is no injury, and a part reported twice in one
// reply counts once, as it was left.
export const BODY_HISTORY_MAX = 60;
export function bodyHistory(replies, { limit = BODY_HISTORY_MAX, stored = null, absorbed = [], tail = null } = {}) {
  const list = Array.isArray(replies) ? replies : [];
  const skip = takenIn(absorbed, list);
  const replacedAt = replacedTail(list, tail);
  const record = (kind, id) => {
    const item = (kind === 'regions' || kind === 'organs') && Array.isArray(stored?.[kind]) ? stored[kind].find(entry => entry?.id === id) : null;
    return item && Object.hasOwn(LEVEL, item.severity) ? { severity: item.severity, conditions: Array.isArray(item.conditions) ? item.conditions.filter(c => Object.hasOwn(CONDITION, c)) : [], note: squash(item.note).slice(0, LIMITS.note) } : undefined;
  };
  const last = new Map(), out = [];
  for (const reply of list) {
    if (!reply || !Array.isArray(reply.ops) || !Number.isSafeInteger(reply.index) || reply.index < 0 || reply.index === replacedAt) continue;
    // The part as this reply left it: its last line for that part.
    const parts = new Map();
    for (const op of reply.ops) {
      if (op?.op !== 'part' || (op.kind !== 'regions' && op.kind !== 'organs') || !Object.hasOwn(LABEL, op.id) || !Object.hasOwn(LEVEL, op.severity)) continue;
      const key = `${op.kind}:${op.id}`;
      parts.delete(key);
      parts.set(key, op);
    }
    for (const [key, op] of parts) {
      // Your own record holds what the replies taken into it said and what you changed since, so the
      // first newer report on a part is compared with that.
      const said = last.get(key), old = skip.has(reply.key);
      const before = said && (old || !said.old) ? said : old ? undefined : record(op.kind, op.id) ?? said;
      if (skipsPart(op, before)) continue;
      const { severity, conditions } = partAfter(op, before), note = squash(op.note).slice(0, LIMITS.note);
      last.set(key, { severity, conditions, note, old });
      const unchanged = before ? before.severity === severity && before.conditions.join() === conditions.join() && before.note === note
        : severity === 'healthy' && !conditions.length;
      if (unchanged) continue;
      out.push({ at: reply.index + 1, kind: op.kind, id: op.id, label: LABEL[op.id], from: before?.severity ?? null, was: before ? [...before.conditions] : [], severity, conditions, note });
    }
  }
  return out.slice(-Math.max(1, Number(limit) || 1));
}

// Workspace values for a body view, as the author's own.
export function bodyValues(view) {
  const out = {};
  for (const kind of ['regions', 'organs', 'trackers', 'armor']) out[`bodyState.${kind}`] = normalizeBodyValue((view?.[kind] || []).map(({ updatedAt, ...item }) => item), `bodyState.${kind}`, { nativeMode: true });
  return out;
}

const partLine = item => {
  const level = LEVEL[item.severity]?.label ?? item.severity;
  const conditions = (item.conditions || []).map(id => CONDITION[id] ?? id).join(', ');
  return `${LABEL[item.id] ?? item.id}: ${level}${conditions ? ` | ${conditions}` : ''}${item.note ? ` | ${item.note}` : ''}`;
};
// What a story reply receives: the body on record and how to report a change.
export function bodyPrompt(view, { user = '', tracking = true } = {}) {
  const who = squash(user) || 'the player';
  const parts = [...(view?.regions || []), ...(view?.organs || [])];
  const hurt = parts.filter(item => (item.severity && !['healthy', UNASSESSED.id].includes(item.severity)) || item.conditions?.length);
  const trackers = view?.trackers || [];
  // What the player wrote down by hand; the story reads it and never changes it.
  const short = (value, max) => { const text = squash(value).replace(/[;|]+/g, ','); return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text; };
  const care = hurt.filter(item => squash(item.treatment)).slice(0, 8).map(item => `${LABEL[item.id] ?? item.id}: ${short(item.treatment, 120)}`);
  const gear = (view?.armor || []).filter(item => squash(item?.name)).slice(0, 12).map(item => {
    const share = item.max > 0 ? Math.round(Math.max(0, Math.min(1, item.condition / item.max)) * 100) : 100;
    return `${short(item.name, 80)} (${[LABEL[item.slot] ?? squash(item.slot).replaceAll('_', ' '), share < 100 ? share ? `${share}% intact` : 'broken' : '', short(item.notes, 100)].filter(Boolean).join('; ')})`;
  });
  const lines = [
    `Body State: ${who}'s body as the story has left it, carried between replies. It is a continuity record: keep the story consistent with it, and where it disagrees with events the chat has shown, those events win.`,
    '<Current_Body>',
    hurt.length ? hurt.map(partLine).join('\n') : `No injuries on record: ${who} is unhurt.`,
    ...(trackers.length ? [`Resources: ${trackers.map(item => `${item.label} ${Math.round(item.value)}/${Math.round(item.max)}${item.unit ? ` ${item.unit}` : ''}${item.note ? ` (${short(item.note, 80)})` : ''}`).join(', ')}`] : []),
    ...(care.length ? [`Treatment so far: ${care.join('; ')}`] : []), ...(gear.length ? [`Protective gear: ${gear.join(', ')}`] : []),
    '</Current_Body>',
  ];
  if (!tracking) return lines.join('\n');
  lines.push(
    `When this reply changes ${who}'s body (a blow or wound that lands, a burn, a fall, poison, a treatment, healing over time${trackers.length ? ', a resource spent or recovered' : ''}), add this ${BLOCK_PLACEMENT}, one line for each part${trackers.length ? ' or resource' : ''} that changed, with its complete new state:`,
    '<!--',
    '<Body_Update>',
    'Part: level | conditions | what it looks like now',
    ...(trackers.length ? ['Resource name: new value/max | why it changed and how that shows, in a few words'] : []),
    '</Body_Update>',
    '-->',
    'Parts: Head, Thorax, Abdomen, Right arm, Left arm, Right leg, Left leg, and the organs Brain, Right eye, Left eye, Right lung, Left lung, Heart, Liver, Stomach, Intestines, Right kidney, Left kidney. A hand, wrist or shoulder is its arm; a foot, knee or ankle is its leg; the face and neck are the Head; the chest, ribs and back are the Thorax.',
    'Levels: healthy, light, injured, severe, critical, lost. Conditions, any of: bleeding, fracture, infection, poisoned, burn, bandaged, treated, healing, or none.',
    ...(trackers.length ? ['Resource lines are for the resources listed above. A new one only when the story gives it: Resource+: Name value/max.', ...lossScale(trackers)] : []),
    `Only ${who}'s own body, and only what the story shows. Pain alone, a scare or a near miss changes nothing. A part that has fully recovered is written as healthy. Write no Body_Update when nothing changed; most replies have none. An OOC reply has none.`,
  );
  return lines.join('\n');
}
