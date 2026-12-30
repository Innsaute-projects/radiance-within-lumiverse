// The coming events of the arc the story is in, for Planted Seeds. Many lorebooks keep a timetable of
// the canon in an arc entry ("5. **The Village Errand (Day 5, ~10:00, Arlam Village):** …"). SillyTavern
// may leave that entry out of a reply (its keys were not said lately, or the lorebook budget is full), so the
// events that come next are read from it here. native-arc-lore.js brings the entries.
// Pure: no DOM, no host.
import { daysBetween, pointOf } from './story-due.js';
import { ARC_PHASES } from './world-model.js';

export const ARC_LIMITS = Object.freeze({ tables: 80, events: 60, least: 3, near: 5, names: 16, name: 90, when: 70, text: 190, detail: 700, messages: 6 });
const squash = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const clip = (value, max) => { const text = squash(value); return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text; };
const plain = value => squash(String(value ?? '').replace(/\*\*|__|`/g, ''));
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = value => plain(value).toLowerCase().replace(/[’‘]/g, "'");

// ------------------------------------------------------------ timetables --
// What an entry with the events of a story is called.
const PLOT = /\b(?:arcs?|chapters?|acts?|episodes?|sagas?|volumes?|scenarios?|campaigns?|timelines?|schedules?|calendars?|chronolog(?:y|ies)|storylines?|plot|main quests?|canon events?|story events?|prologue|epilogue)\b/i;
// The parts of such an entry that hold no events to come.
const ASIDE = /\b(?:before|context|secrets?|if\b.*\bthen|cast|next arc|optional|premises?|where everyone|loops?|lives|failure|roster|tone|themes?|triggers?|avoided|directive|rules?|overview|reward|aftermath of|background encounters)\b/i;
const CLOCK = /\b(?:clock|timeline|schedule|calendar|events?|chronology|day by day|order of)\b/i;
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const TIMED = new RegExp(`\\b(?:day|night|week|month|year|chapter)s?\\s*(?:of\\s+(?:day\\s*)?)?#?-?\\d|\\d{1,2}:\\d{2}|\\b${MONTH}\\s+\\d|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b|\\b(?:same|next|that|the following)\\s+(?:day|night|morning|afternoon|evening)\\b`, 'i');
// One line of a list, a heading, or a line that opens with its day.
const ITEM = /^( {0,1})(?:(#{2,5})\s+|(\d{1,3})[.)]\s+|[-*•]\s+)?(.+)$/;
const DAY_FIRST = /^(?:\*\*|__)?(?:(?:part\s+)?day|year|week|month|chapter)\s*#?-?\d/i;

// "The Village Errand (Day 5, ~10:00, Arlam Village): Rem goes…" -> its name, its time, its text.
function eventOf(body, listed) {
  const bold = /^(?:\*\*|__)(.+?)(?:\*\*|__)\s*(.*)$/.exec(body);
  let head = bold ? bold[1] : '', text = bold ? bold[2] : '';
  if (!bold) {
    const cut = /^((?:[^:=]|:(?=\d)){3,140}?)\s*(?::(?!\d)|=|\s[—–-]\s)\s*(.*)$/.exec(body);
    if (!cut) return null;
    [, head, text] = cut;
  }
  head = plain(head).replace(/\s*[:=—–-]+$/, ''); text = text.replace(/^\s*[:=—–-]+\s*/, '');
  const inside = /^(.*?)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*(.*)$/.exec(head);
  if (inside && inside[1] && TIMED.test(inside[2])) return { name: inside[1], when: inside[2], text };
  if (DAY_FIRST.test(head) || (TIMED.test(head) && /^[~\d]/.test(head))) {
    // "Day 5, 10:00 — The Village Errand": the name stands after the day, or opens the text.
    const named = /^(.*?\d[^—–]*?)\s*[—–]\s*(\p{L}.*)$/u.exec(head);
    if (named && !TIMED.test(named[2])) return { name: named[2], when: named[1], text };
    const first = plain(text).split(/(?<=[.!?])\s/)[0];
    return first ? { name: clip(first, ARC_LIMITS.name), when: head, text } : null;
  }
  // A step without a time of its own comes after the one before it.
  return listed && bold ? { name: head, when: '', text } : null;
}
// "(DAY ONE)" over an entry that gives only the hours.
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const opensOn = content => { const said = new RegExp(`\\bday\\s*#?(\\d{1,6}|${NUMBERS.join('|')})\\b`, 'i').exec(content.split(/\r?\n/).filter(line => /^#{1,3}\s/.test(line)).slice(0, 2).join('\n')); return said ? Number(said[1]) || NUMBERS.indexOf(said[1].toLowerCase()) + 1 : null; };
const relative = when => /\bpart day\b/i.test(when);
const countOf = when => { const day = /\bday\s*#?\s*(\d{1,6})\b/i.exec(when); return day ? Number(day[1]) : null; };
// "Evening" and "night" stand where the clock is not given; a night goes on past midnight.
const PARTS = [[/\b(?:before|until) (?:dawn|sunrise)\b/i, 180, 330], [/\b(?:dawn|sunrise|daybreak)\b/i, 300, 420], [/\bmorning\b/i, 420, 720], [/\b(?:noon|midday)\b/i, 720, 780], [/\bafternoon\b/i, 780, 1080], [/\b(?:evening|dusk|sunset)\b/i, 1080, 1380], [/\bmidnight\b/i, 1440, 1440], [/\bnight\b/i, 1260, 1740]];
const partOf = when => PARTS.find(([word]) => word.test(when));
const clocks = when => [...when.matchAll(/\b(\d{1,2}):(\d{2})\b/g)].map(match => Number(match[1]) * 60 + Number(match[2])).filter(minutes => minutes < 1440);

export function arcTable(entry) {
  const content = String(entry?.content ?? ''), title = squash(entry?.comment ?? entry?.title), keys = (Array.isArray(entry?.key) ? entry.key : []).filter(key => typeof key === 'string' && key.trim());
  if (!PLOT.test(title) && !keys.some(key => PLOT.test(key)) && !PLOT.test(content.slice(0, 200))) return null;
  if (!TIMED.test(content)) return null;
  const sections = [{ head: '', items: [] }];
  let open = null;
  for (const line of content.split(/\r?\n/)) {
    const [, , hashes, , body = ''] = ITEM.exec(line) ?? [];
    const listed = /^ {0,1}\d{1,3}[.)]\s/.test(line), bullet = /^ {0,1}[-*•]\s/.test(line);
    const found = body && (hashes || listed || bullet || DAY_FIRST.test(body)) ? eventOf(body, listed) : null;
    if (hashes && !(found && found.when)) { sections.push({ head: plain(body), items: [] }); open = null; continue; }
    if (found) { open = found; sections.at(-1).items.push(found); }
    else if (open && line.trim() && !/^-{3,}$/.test(line.trim())) open.text += ` ${line.trim().replace(/^[-*•]\s+/, '')}`;
  }
  const kept = sections.filter(section => section.items.length && !ASIDE.test(section.head)), clock = kept.filter(section => CLOCK.test(section.head));
  const items = (clock.length ? clock : kept).map(section => section.items);
  if (items.flat().filter(item => item.when).length < ARC_LIMITS.least) return null;
  const events = [], opens = opensOn(content);
  for (const list of items) {
    // A day stands until the next one is named; each clock of the entry starts anew.
    let at = opens === null ? null : { ...pointOf(''), count: opens }, loose = false, minutes = null, place = 0;
    for (const item of list) {
      const spoken = plain(item.when), count = countOf(spoken), part = partOf(spoken), times = clocks(spoken), days = [...spoken.matchAll(/\bday\s*#?\s*(\d{1,6})\b/gi)].map(match => Number(match[1]));
      if (relative(spoken)) { at = null; loose = true; }
      else if (count !== null) { at = { ...pointOf(''), count }; loose = false; }
      else if (spoken) { const point = pointOf(spoken); if (point.ofYear !== null) { at = point; loose = false; } }
      const late = /\bnight\b/i.test(spoken) ? minute => minute < 360 ? minute + 1440 : minute : minute => minute, from = times.length ? late(times[0]) : part ? part[1] : null;
      // "Day 39 – Day 41" and "10:00–12:30" are over with their last day and their last hour.
      const last = days.length > 1 && at ? Math.max(0, days.at(-1) - days[0]) : 0;
      if (from !== null) minutes = from; else if (count !== null) minutes = null;
      const until = last ? null : times.length > 1 ? Math.max(late(times.at(-1)), from) : times.length ? from : part ? part[2] : null;
      // The hours past midnight of "the night of Day 5" are those of Day 6.
      const when = loose || at?.count == null ? spoken : from >= 1440 ? `Day ${at.count + 1}, ${spoken.replace(/^(?:the\s+)?(?:night|small hours) of day\s*#?\d+[,:]?\s*|^day\s*#?\d+[,:]?\s*/i, '')} (the night of Day ${at.count})` : count === null ? `Day ${at.count}${spoken ? `, ${spoken}` : ''}` : spoken;
      // Where it stands in the order of days. One without a time stays behind the one before it.
      if (at?.count != null) place = minutes === null || (from === null && count === null) ? Math.max(place, at.count * 1440) : at.count * 1440 + minutes;
      events.push({ place, name: clip(plain(item.name).replace(/[:.]+$/, ''), ARC_LIMITS.name), when: clip(when, ARC_LIMITS.when), at: loose ? null : at, minutes, until, last, detail: clip(plain(item.text), ARC_LIMITS.detail) });
    }
  }
  // One order through all its clocks, where the days say so.
  if (events.every(event => event.at?.count != null)) events.sort((a, b) => a.place - b.place);
  return { book: entry.book ?? '', title: title.replace(/^\s*\[[^\]]*\]\s*/, '') || keys[0] || '', keys, constant: entry.constant === true, events: events.filter(event => event.name).slice(0, ARC_LIMITS.events) };
}
export const arcTables = entries => entries.filter(entry => entry && entry.disable !== true).map(arcTable).filter(Boolean).slice(0, ARC_LIMITS.tables);

// ------------------------------------------------------------ which arc --
// "Arc: Arc 2: A Week at the Mansion". The World State's own Arc line holds a phase, not a name.
const ARC_LINE = /^[\s*_>|#-]*(?:(?:current|story|active)\s+)?(?:arc|chapter|saga|episode)\b[^\n:|]{0,16}:\s*([^\n|]{2,160})/gim;
const PHASES = new Set(ARC_PHASES.map(phase => phase.toLowerCase()));
const arcLines = text => [...String(text).matchAll(ARC_LINE)].filter(match => !PHASES.has(fold(match[1]).replace(/[^a-z]+$/, ''))).map(match => match[0].trim());
// As SillyTavern reads a key: a pattern, or whole words. "Post-Arc 6" is not Arc 6.
function saidIn(key, text) {
  const pattern = /^\/(.+)\/([a-z]*)$/i.exec(key.trim());
  if (pattern) { try { return new RegExp(pattern[1], pattern[2].replace(/[gy]/g, '')).test(text); } catch { return false; } }
  if (!text.includes(fold(key))) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])(?<!\\b(?:post|pre|after|before|until)[\\s-]{1,2}(?:the\\s+)?)${escape(fold(key))}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}
const bestKey = (table, text) => table.keys.reduce((best, key) => key.length > best && saidIn(key, text) ? key.length : best, 0);
// texts: the latest messages, newest first. The arc a status line names counts before a word in passing.
export function currentArc(tables, texts) {
  const lines = texts.map(arcLines).find(found => found.length), text = fold(lines ? lines.join(' | ') : texts.join(' | '));
  let found = null, best = 0;
  for (const table of tables) {
    const score = bestKey(table, text) || (table.constant && !lines ? .5 : 0);
    if (score > best) { best = score; found = table; }
  }
  return found;
}

// ------------------------------------------------------------ what comes --
const nameKey = value => fold(value).replace(/^(?:the|a|an)\s+/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// The event a seed was planted from: its name opens what the seed says.
export function eventFor(events, seed) {
  // A name of one word ("The Journey") has to open it.
  const what = `${nameKey(seed?.what)} `;
  return events.find(event => { const name = nameKey(event.name); return name && (what.startsWith(`${name} `) || (name.includes(' ') && ` ${what}`.includes(` ${name} `))); }) ?? null;
}
// How far an event is from now: below zero once it is over, null when the two times cannot be compared.
function ahead(event, now) {
  const gap = now && event.at ? daysBetween(now, event.at) : null;
  if (gap === null) return null;
  const end = gap + event.last;
  // Now, in minutes of its last day: past midnight the night of the day before may still go on.
  const passed = now.minutes === null ? null : now.minutes - end * 1440;
  if (event.until !== null && passed !== null ? event.until < passed : end < 0) return -1;
  // Under way since an earlier day: it is not to come any more.
  return gap < 0 && event.last ? -1 : Math.max(0, gap);
}
// The next events for the story AI: of the arc the story is in, or, once its days are over, of the one that
// opens next in the same book. now: the story time as a point; its day count may come from a status line.
export function comingEvents(tables, texts, { now = null, seeds = [] } = {}) {
  const arc = currentArc(tables, texts);
  if (!arc) return null;
  const planted = events => new Set(seeds.map(seed => eventFor(events, seed)).filter(Boolean));
  const after = table => {
    const done = planted(table.events), left = table.events.filter(event => !done.has(event)), counted = left.map(event => [event, ahead(event, now)]);
    const next = counted.filter(([, days]) => days !== null && days >= 0).map(([event]) => event);
    return { table, next, uncounted: counted.filter(([, days]) => days === null).map(([event]) => event), done };
  };
  const here = after(arc), all = [...arc.events];
  if (here.next.length) return { title: arc.title, counted: true, next: here.next.slice(0, ARC_LIMITS.near), events: all };
  if (here.uncounted.length && !arc.events.some(event => ahead(event, now) !== null)) {
    // Nothing says where the story stands in it, so go on after the last one planted.
    const from = Math.max(-1, ...arc.events.map((event, index) => here.done.has(event) ? index : -1));
    const next = arc.events.slice(from + 1).slice(0, ARC_LIMITS.names);
    return next.length ? { title: arc.title, counted: false, next, events: all } : { title: arc.title, counted: false, next: [], events: all };
  }
  const later = tables.filter(table => table !== arc && table.book === arc.book && /\barc\b/i.test(table.title) === /\barc\b/i.test(arc.title)).map(after).filter(found => found.next.length && found.next.length + found.done.size === found.table.events.length)
    .sort((a, b) => daysBetween(now, a.next[0].at) - daysBetween(now, b.next[0].at))[0];
  return later ? { title: later.table.title, counted: true, next: later.next.slice(0, 3), events: [...all, ...later.table.events] } : { title: arc.title, counted: true, next: [], events: all };
}
// "Day: 30 | Date: May 30": the count of days a status line keeps, newest reply first. "Day 4 went by" is no such line.
export function dayCount(texts) {
  for (const text of texts) { const match = /^[\s*_>|#-]*day(?:\s*[:#]\s*#?(\d{1,6})\b|\s+(\d{1,6})\s*(?:$|[|·,(–—]))/im.exec(String(text)); if (match) return Number(match[1] ?? match[2]); }
  return null;
}
// What the entry tells of a seed's event, once its time is near: the day before, or while nothing says when.
export function toldOf(events, seed, now) {
  const event = eventFor(events, seed);
  if (!event?.detail) return null;
  const days = now && event.at ? daysBetween(now, event.at) : null;
  return days !== null && days > 1 ? null : { when: event.when, text: clip(event.detail, days === null ? ARC_LIMITS.text * 2 : ARC_LIMITS.detail) };
}
export const eventLine = event => `- ${event.when || 'after the one before it'} · ${event.name}`;
export const eventText = (event, max = ARC_LIMITS.text) => clip(event.detail, max);
