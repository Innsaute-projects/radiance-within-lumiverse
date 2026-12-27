// Which replies have a Body State notice under them (ui/body-notice.js), how grave it is and what it
// says. It is told from the injuries the replies report anyway, compared before and after each reply,
// so the story is asked for nothing more. A notice comes with a wound that is new or worse, and comes
// back while a serious one stays untreated. A reply has one at most, for the worst wound.
// Pure: no DOM, no host. native-body.js reads the replies and calls it.
import { BODY_ORGANS, BODY_REGIONS, INJURY_LEVELS } from './body-state-model.js';
import { applyBodyReply, bodyCopy, countedReplies, storedBody } from './body-tracking.js';

// After how many replies an untreated wound is brought up again, by stage. The first stage is said once.
export const REMIND_AFTER = Object.freeze({ 2: 5, 3: 2 });
// How much blood is left, as a share of all of it, below which its loss alone counts as a stage.
export const BLOOD_BELOW = Object.freeze([[.6, 3], [.7, 2], [.85, 1]]);

const RANK = Object.fromEntries(INJURY_LEVELS.map((level, rank) => [level.id, rank]));
const PLACES = [...BODY_REGIONS.map(part => ({ ...part, kind: 'regions' })), ...BODY_ORGANS.map(part => ({ ...part, kind: 'organs' }))];
const HARM = ['bleeding', 'fracture', 'infection', 'poisoned', 'burn'], CARE = ['bandaged', 'healing', 'treated'];
// Nobody lives without one of these.
const VITAL = new Set(['head', 'thorax', 'stomach', 'brain', 'heart', 'liver', 'right_lung', 'left_lung']);
const INSIDE = /\binternal(?:ly)?\b[^.;]*\bbleed|\bbleed\w*\b[^.;]*\b(?:inside|internally)\b|\bha?emorrhag/i, OUT = /\bdislocat|\bout of (?:its |the |his |her |their |your )?(?:socket|joint|place)\b|\bpopped out\b/i;

// ------------------------------------------------------------------- stages --
// 0 nothing to tell, 1 worth knowing, 2 serious, 3 it can kill within days or hours.
export function woundStage({ kind, id, severity, conditions = [], note = '' }) {
  const has = condition => conditions.includes(condition);
  if (severity === 'critical') return 3;
  if (severity === 'lost') return VITAL.has(id) || has('bleeding') ? 3 : tended(conditions) ? 0 : 2;
  if (!(RANK[severity] > 0) || tended(conditions)) return 0;
  if (severity === 'severe' || ['fracture', 'infection', 'poisoned'].some(has)) return 2;
  if (severity === 'injured') return kind === 'organs' || INSIDE.test(note) ? 2 : 1;
  return kind === 'organs' ? 1 : 0;
}
// Looked after, and it does not bleed any more.
const tended = conditions => !conditions.includes('bleeding') && CARE.some(id => conditions.includes(id));
const bloodOf = view => { const blood = view.trackers.find(item => item.id === 'blood') ?? view.trackers.find(item => /^blood$/i.test(item.label?.trim() ?? '')); return blood?.max > 0 ? blood.value / blood.max : 1; };
const bloodStage = share => BLOOD_BELOW.find(([below]) => share < below)?.[1] ?? 0;
// Worse than it was: a graver level, or something new wrong with it. Tags of care that a reply leaves out make no wound worse.
const worse = (now, was) => (RANK[now.severity] ?? 0) > (RANK[was?.severity] ?? 0) || HARM.some(id => now.conditions.includes(id) && !was?.conditions.includes(id));

// ------------------------------------------------------------------ wording --
// Every wording, and what it needs: words that must all be true of the wound, with | between ways to meet it.
// {part} is the limb or organ, {joint} what is out of place, {move} what hurts a broken bone. A saying
// keeps its number: add at the end.
export const BODY_SAYINGS = Object.freeze({
  1: [['You can taste your own blood.', 'bleeding trunk'], ['You can feel your {part} trying to refuse your commands.', 'limb|organ'], ['You start to feel like your blood is in a place it isn’t supposed to be.', 'bleeding'],
    ['You’re starting to feel nauseous.', 'head|belly|poison|blood'], ['Your body starts to feel heavier.'], ['Something in your {joint} isn’t sitting where it should.', 'out'],
    ['Every breath comes a little shorter than the last.', 'chest'], ['Your vision blurs at the edges.', 'head|eye']],
  2: [['You can feel blood streaming out of your body.', 'bleeding'], ['You can feel your {part} starting to fail you.', 'limb|organ'], ['Your consciousness fades in and out; you find it hard to focus.', 'head|blood'],
    ['Your whole body feels like it’s about to collapse in on itself.'], ['The world around you starts to spin, and objects feel as if they could move.', 'head|poison|blood'], ['You feel like you could die at any moment.'],
    ['Bone grinds against bone every time you {move}.', 'bone'], ['Something foul is spreading through your veins.', 'poison|infection'], ['Each breath rattles, and none of them is enough.', 'chest']],
  3: [['You are dying.'], ['Your heart stumbles, and every beat comes later than the last.', 'chest|blood'], ['You can’t feel your {part} anymore.', 'limb'], ['All you can hear is your own blood leaving you.', 'bleeding'],
    ['Your sight narrows to a single point of light.', 'head|eye'], ['The poison has reached your heart.', 'poison'], ['The cold is already in your chest. There isn’t much time.']],
});
const JOINTS = { head: /\b(jaw|neck)\b/i, arm: /\b(shoulder|elbow|wrist|thumb|fingers?|hand)\b/i, leg: /\b(hip|knee|ankle|toes?|foot)\b/i };
const LIMB = /_(arm|leg)$/, nameOf = id => (PLACES.find(part => part.id === id)?.label ?? '').toLowerCase();
const PLAIN = { head: 'head', thorax: 'chest', stomach: 'belly' };
function saidOf(wound) {
  const { kind, id, conditions = [], note = '' } = wound, limb = LIMB.exec(id ?? '')?.[1], has = new Set(wound.blood ? ['blood'] : []);
  if (!id) return { has, words: {} };
  const joint = JOINTS[limb ?? id]?.exec(note)?.[1].toLowerCase(), area = { head: 'head', brain: 'head', thorax: 'chest', right_lung: 'chest', left_lung: 'chest', heart: 'chest' }[id] ?? (/_eye$/.test(id) ? 'eye' : limb ? 'limb' : 'belly');
  has.add(area); has.add(limb ? 'limb' : 'trunk');
  if (kind === 'organs') has.add('organ');
  for (const [condition, word] of [['bleeding', 'bleeding'], ['fracture', 'bone'], ['infection', 'infection'], ['poisoned', 'poison']]) if (conditions.includes(condition)) has.add(word);
  if (OUT.test(note) && (limb || joint)) has.add('out');
  const part = PLAIN[id] ?? nameOf(id);
  return { has, words: { part, joint: joint ?? part, move: limb ? `move your ${part}` : { head: 'move your head', thorax: 'breathe' }[id] ?? 'move' } };
}
const fits = (needs, has) => !needs || needs.split('|').some(way => way.split(' ').every(need => has.has(need)));
// The wording not heard for the longest; of those never heard, one that is about this wound before one that fits any.
function sayingFor(stage, wound, heard) {
  const { has, words } = saidOf(wound), at = say => heard.get(`${stage}:${say}`) ?? -1;
  const say = BODY_SAYINGS[stage].map((_, index) => index).filter(index => fits(BODY_SAYINGS[stage][index][1], has))
    .sort((a, b) => at(a) - at(b) || !BODY_SAYINGS[stage][a][1] - !BODY_SAYINGS[stage][b][1] || a - b)[0];
  heard.set(`${stage}:${say}`, heard.size ? Math.max(...heard.values()) + 1 : 0);
  return BODY_SAYINGS[stage][say][0].replace(/\{(\w+)\}/g, (_, word) => words[word]);
}

// -------------------------------------------------------------- the replies --
const key = ({ kind, id }) => `${kind}:${id}`;
const partsOf = view => [['regions', view.regions], ['organs', view.organs]].flatMap(([kind, list]) => list.map(({ id, severity, conditions, note }) => ({ kind, id, severity, conditions: [...conditions], note })));
// stored, replies, absorbed, tail: as for projectBody. written: the places in the chat of every reply, oldest first.
// Returns the notices by the number of the reply's message: { stage, text, again } (again: it was brought up before).
export function bodyAlerts(stored, replies, { absorbed = [], tail = null, written = [] } = {}) {
  const out = new Map(), counted = countedReplies(replies, { absorbed, tail }).filter(({ counts }) => counts);
  if (!counted.length) return out;
  // The replies the author's record already holds happened to a body told from them alone; the record goes on from there.
  const taken = counted.findLast(({ counts }) => counts === 'taken')?.reply.index ?? -1, byPlace = new Map();
  for (const { reply, counts } of counted) { if (!byPlace.has(reply.index)) byPlace.set(reply.index, []); byPlace.get(reply.index).push({ reply, counts }); }
  const now = bodyCopy(stored && typeof stored === 'object' ? stored : storedBody({})), heard = new Map(), told = new Set();
  let view = taken < 0 ? now : bodyCopy(storedBody({})), count = 0, last = 0;
  for (const index of [...new Set([...written, ...byPlace.keys()])].sort((a, b) => a - b)) {
    count++;
    if (index > taken) view = now;
    const news = byPlace.get(index), before = news && { parts: new Map(partsOf(view).map(part => [key(part), part])), blood: bloodOf(view) };
    for (const { reply, counts } of news ?? []) { if (view !== now) applyBodyReply(view, reply); if (counts === true) applyBodyReply(now, reply); }
    if (!news && !told.size) continue;
    const parts = partsOf(view), share = bloodOf(view), lost = bloodStage(share), open = parts.map(part => ({ ...part, stage: woundStage(part) })).filter(part => part.stage > 0);
    const fresh = news ? open.filter(part => worse(part, before.parts.get(key(part)))) : [], bled = !!news && lost > bloodStage(before.blood) && share < before.blood;
    for (const part of fresh) told.add(key(part));
    for (const id of told) if (!open.some(part => key(part) === id)) told.delete(id);
    // What a reply told of and nobody has looked after yet; a critical wound that is being treated needs no reminding.
    const left = open.filter(part => told.has(key(part)) && !tended(part.conditions)), bleeding = left.some(part => part.conditions.includes('bleeding'));
    const wounds = [...new Set([...fresh, ...left])].map(part => ({ ...part, blood: lost > 0 })).sort((a, b) => b.stage - a.stage || fresh.some(part => key(part) === key(b)) - fresh.some(part => key(part) === key(a)) || RANK[b.severity] - RANK[a.severity] || VITAL.has(b.id) - VITAL.has(a.id));
    const stage = Math.max(wounds[0]?.stage ?? 0, bled || bleeding ? lost : 0), due = !!last && count - last >= (REMIND_AFTER[stage] ?? Infinity);
    if (!stage || !(fresh.length || bled || due)) continue;
    // Where the loss of blood is graver than any wound, it is what the notice speaks of.
    const wound = wounds[0]?.stage === stage ? wounds[0] : { blood: true, ...(bleeding ? { conditions: ['bleeding'] } : {}) };
    out.set(index + 1, { stage, text: sayingFor(stage, wound, heard), again: !fresh.length && !bled });
    last = count;
  }
  return out;
}
