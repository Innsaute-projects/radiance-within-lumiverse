// Planted Seeds for story replies. While Planted Seeds is switched on for the
// chat, each story reply receives the seeds in play (events already set in
// motion, with when they come, what can change them and whether the player
// knows of them) and the rules that keep them off screen. A reply may plant a
// seed, report that the player learned of one inside the story, or end one, in
// a hidden <Seeds_Update> block. Nothing is written back here: the workspace
// reads the active transcript, so swipes, edits and deleted replies count as shown.
import { parseSeedsReply, projectSeeds, seedsPrompt, seedsReplyEntries } from './ui/seeds-model.js';
import { storyTime } from './native-story-time.js';
import { hiddenMark, isStoryReply } from './ui/reply-blocks.js';
import { attachStorySlot } from './native-story-slot.js';
import { sinceLast } from './ui/last-reply.js';
import { ARC_LIMITS, comingEvents, dayCount, toldOf } from './ui/arc-events.js';
import { pointOf } from './ui/story-due.js';
import { createArcReader } from './native-arc-lore.js';

const SLOT = 'radiance-within:seeds';

// Every reply version that carries a Planted Seeds update, oldest first.
export function createSeedsReader() {
  const cache = new WeakMap();
  return function read(chat, { skip = -1 } = {}) {
    const replies = [];
    if (!Array.isArray(chat)) return replies;
    for (let index = 0; index < chat.length; index++) {
      const message = chat[index];
      if (index === skip || !isStoryReply(message) || typeof message.mes !== 'string' || message.mes.length > 100000) continue;
      let cached = cache.get(message);
      if (!cached || cached.text !== message.mes || cached.swipe !== message.swipe_id) {
        const parsed = /Seeds_Update|Planted_Seeds/i.test(message.mes) ? parseSeedsReply(message.mes) : null;
        cached = { text: message.mes, swipe: message.swipe_id, entries: parsed ? seedsReplyEntries(message, parsed, 0) : [] };
        cache.set(message, cached);
      }
      for (const entry of cached.entries) replies.push({ ...entry, index, ...hiddenMark(message) });
    }
    return replies;
  };
}

// Whether a chat uses Planted Seeds at all, and whether the story may plant new ones.
export const seedsOn = values => !!values && typeof values === 'object' && values['seeds.enabled'] !== false;
export const seedsPlanting = values => seedsOn(values) && values['seeds.planting'] !== false;
export const absorbedTail = values => ({ index: Number.isSafeInteger(values?.['seeds.tailIndex']) ? values['seeds.tailIndex'] : -1, keys: Array.isArray(values?.['seeds.tailKeys']) ? values['seeds.tailKeys'] : [] });
// While planting is paused, only replies already there then may still plant.
export const seedsPauseKeys = values => Array.isArray(values?.['seeds.pauseKeys']) ? values['seeds.pauseKeys'] : [];
export const seedsFloor = values => Number.isSafeInteger(values?.['seeds.floor']) && values['seeds.floor'] > 0 ? values['seeds.floor'] : 1;
export const seedsNext = values => Number.isSafeInteger(values?.['seeds.next']) && values['seeds.next'] > 0 ? values['seeds.next'] : 1;

export function attachSeeds({ getContext, currentScope, storage, isReleaseSelected, importWorldInfo }) {
  const read = createSeedsReader(), arcs = createArcReader(getContext, importWorldInfo);
  function values(scope) {
    if (!scope || currentScope() !== scope) return null;
    try { const v = JSON.parse(storage.getItem(scope))?.values; return v && typeof v === 'object' ? v : null; } catch { return null; }
  }
  const enabled = scope => seedsOn(values(scope));
  const userName = () => { const name = getContext().name1; return typeof name === 'string' ? name.trim().slice(0, 80) : ''; };
  // What the lorebook's arc entry says comes next, and what it tells of the canon seeds in play.
  function canonOf(tables, texts, day, time, seeds) {
    if (!tables.length) return null;
    const said = pointOf(time), now = { ...said, count: said.count ?? day }, found = comingEvents(tables, texts, { now, seeds });
    return found && { ...found, tell: seed => toldOf(found.events, seed, now) };
  }
  // The seeds as this reply should see them. A swipe or regeneration replaces
  // the last reply, so that reply's own update does not count yet.
  async function promptFor(scope, type) {
    if (!enabled(scope)) return null;
    const tables = await arcs.read();
    let v = values(scope);
    if (!seedsOn(v)) return null;
    const chat = getContext().chat;
    const last = Array.isArray(chat) ? chat.length - 1 : -1;
    const skip = ['swipe', 'regenerate'].includes(type) && chat?.[last]?.is_user === false ? last : -1;
    const user = userName(), told = read(chat, { skip });
    v = sinceLast(v, 'seeds', told);
    const time = storyTime(v, chat, skip, user);
    const view = projectSeeds(v['seeds.items'] ?? [], told, { absorbed: v['seeds.absorbed'], tail: absorbedTail(v), next: seedsNext(v), floor: seedsFloor(v), planting: seedsPlanting(v), pauseKeys: seedsPauseKeys(v), timeAt: time.timeAt, swiping: skip });
    const latest = Array.isArray(chat) ? (skip >= 0 ? skip : chat.length) : null;
    const texts = (Array.isArray(chat) ? chat : []).map((message, index) => index === skip || typeof message?.mes !== 'string' ? '' : message.mes.slice(0, 100000)).slice(-ARC_LIMITS.messages).reverse(), day = dayCount(texts);
    return seedsPrompt(view, { user, now: time.now, latest, planting: seedsPlanting(v), day, canon: canonOf(tables, texts, day, time.now, view.items) });
  }
  const slot = attachStorySlot({ getContext, currentScope, isReleaseSelected, name: SLOT, isOn: enabled, write: promptFor });
  return {
    // Planted Seeds updates in the active transcript, for the workspace to keep.
    // `times` holds the story time at each reply that changed a seed.
    read() {
      const chat = getContext().chat, replies = read(chat), v = values(currentScope()), times = {};
      if (seedsOn(v)) {
        const timeAt = storyTime(v, chat, -1, userName()).timeAt;
        for (const reply of replies) if (Number.isSafeInteger(reply?.index) && !(reply.index in times)) times[reply.index] = timeAt(reply.index);
      }
      return { replies, latest: Array.isArray(chat) ? chat.length : 0, user: userName(), times };
    },
    refresh: slot.refresh,
    dispose() { arcs.dispose(); slot.dispose(); },
  };
}
