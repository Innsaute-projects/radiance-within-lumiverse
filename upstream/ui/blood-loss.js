// What an open wound costs in blood. The story AI is told the scale (bodyPrompt) and writes the amounts
// itself; when a reply says nothing of the blood while a wound bleeds, applyBodyReply takes it off by the
// same scale. All of it is a share of the most blood there is, so it fits a tracker of 5000 mL or of 100.
// Pure: no DOM, no host.
import { clockLine, splitTime, clockMinutes } from './world-clock.js';

// Of 5000 mL: 20, 100, 400 and 800 as the wound lands, then 0, 10, 40 and 100 each minute it stays open.
export const BLOOD_AT_ONCE = Object.freeze({ light: .004, injured: .02, severe: .08, critical: .16, lost: .16 });
export const BLOOD_A_MINUTE = Object.freeze({ light: 0, injured: .002, severe: .008, critical: .02, lost: .02 });
// One reply counts no more minutes than this: a wound nobody mentions through a long night has closed.
export const MINUTES_MAX = 10;
// After so many replies without a word of the wound or the blood, it is taken to have stopped.
export const QUIET_MAX = 5;
// The extension never takes the blood below this share. Whether you die is for the story to say.
export const BLOOD_FLOOR = .3;

const TENDED = ['bandaged', 'treated', 'healing'];
const AREA = { brain: 'head', right_eye: 'head', left_eye: 'head', heart: 'thorax', right_lung: 'thorax', left_lung: 'thorax' };
export const bloodTracker = view => view?.trackers?.find(item => item.id === 'blood') ?? view?.trackers?.find(item => /^blood$/i.test(item.label?.trim() ?? ''));
export const bleedsOpen = record => record?.conditions?.includes('bleeding') === true && !record.conditions.some(id => TENDED.includes(id)) && Object.hasOwn(BLOOD_AT_ONCE, record.severity);
// An eye bleeds like a wound of the flesh around it, however badly it is hurt.
const rateOf = (id, severity) => /_eye$/.test(id) && severity !== 'light' ? 'injured' : severity;
const amount = (max, share) => Math.round(max * share * 100) / 100;

// Every part as it stands, to compare with what a reply makes of it.
export const partsNow = view => new Map([...(view?.regions ?? []), ...(view?.organs ?? [])].map(item => [item.id, { severity: item.severity, conditions: item.conditions ?? [] }]));
// The blood lost between two such views in so many minutes, and the parts it came from. A wound of an
// organ and of the part around it is one wound: the greater of the two counts.
export function bloodLost(before, after, minutes, max) {
  const areas = new Map();
  for (const [id, now] of after) {
    if (!bleedsOpen(now)) continue;
    const was = before.get(id), hurt = Object.hasOwn(BLOOD_AT_ONCE, was?.severity), open = bleedsOpen(was), seen = hurt && (open || was.conditions.some(item => TENDED.includes(item)));
    const level = rateOf(id, now.severity), last = hurt ? rateOf(id, was.severity) : null;
    const lands = Math.max(0, BLOOD_AT_ONCE[level] - (seen ? BLOOD_AT_ONCE[last] : 0)), runs = open ? Math.min(BLOOD_A_MINUTE[last], BLOOD_A_MINUTE[level]) : 0;
    const share = lands + runs * Math.min(MINUTES_MAX, Math.max(0, minutes || 0)), area = AREA[id] ?? (/_(?:arm|leg)$|^(?:head|thorax)$/.test(id) ? id : 'stomach');
    if (share > (areas.get(area)?.share ?? 0)) areas.set(area, { share, id });
  }
  return { amount: amount(max, [...areas.values()].reduce((sum, item) => sum + item.share, 0)), from: [...areas.values()].map(item => item.id) };
}

// The time of day a reply gives, in minutes; null when it names none or only a part of the day.
export function replyMinute(text) {
  const said = [...String(text ?? '').matchAll(/(?:^|[\n|])[^\n|:]{0,24}\b(?:time|clock)\b[^\n|:]{0,8}:\s*([^\n|]{1,40})/gi)].map(match => splitTime(clockLine(match[1]))).findLast(found => found.clock && !found.part);
  return said ? clockMinutes(said.clock) : null;
}

// The scale in words, for the resources there are.
export function lossScale(trackers) {
  const blood = bloodTracker({ trackers }), named = word => trackers.find(item => item.id === word || item.label?.trim().toLowerCase() === word), stamina = named('stamina'), mana = named('mana'), lines = [];
  if (blood) {
    const of = table => ['light', 'injured', 'severe', 'critical'].filter(level => table[level]).map(level => `${level} ${amount(blood.max, table[level])}`).join(', ');
    lines.push(`Blood a bleeding wound costs as it lands: ${of(BLOOD_AT_ONCE)}${blood.unit ? ` ${blood.unit}` : ''}; then each minute it stays open: ${of(BLOOD_A_MINUTE)}. While one is open, every reply has a Blood line.`);
  }
  if (stamina) lines.push(`Stamina: a short effort costs about ${amount(stamina.max, .1)}, a hard fight, long run or bad wound ${amount(stamina.max, .3)} or more; rest gives it back.`);
  if (stamina || mana) lines.push(`Write ${stamina && mana ? 'Stamina and Mana' : stamina ? 'Stamina' : 'Mana'} whenever ${[stamina && 'effort', mana && 'a spell'].filter(Boolean).join(', ')} or rest changes ${stamina && mana ? 'them' : 'it'}, even when no part changed.`);
  if (lines.length) lines.push('When a death is undone or time turns back, the resources go back too.');
  return lines;
}
