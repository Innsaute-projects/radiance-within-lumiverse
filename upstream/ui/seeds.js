// Planted Seeds, a sealed section of the World State page. Seeds are events already set in motion that the
// story plays out when their time comes: a threat, a promise someone is
// waiting on, a canon event. They are hidden from the player, so until the author
// opens them this page shows nothing of a seed in play, not even how many there are: a count that
// moves after a reply would give a new seed away. Opened, each can be changed, marked as happened or
// removed, and new ones planted. The author may also open the past seeds, stop new planting, or
// forget every seed in the chat. See seeds-model.js and docs/seeds.md.
import { icon, esc, card, get } from './ui.js';
import { OFF_TEXT, systemOn, systemRow } from './systems.js';
import { SEED_ID_MAX, SEED_KINDS, SEED_KIND_NAMES, SEED_LIMITS, SEEDS_ABSORBED_MAX, formatSeedId, normalizeSeed, projectSeeds, seedCounts, seedsValues, storyTimeline } from './seeds-model.js';
import { dueStands, pointOf, seedDue } from './story-due.js';
import { worldView } from './world-panels.js';
import { sinceLast, takeReplies } from './last-reply.js';

const btn = (label, action, extra = '', className = 'btn') => `<button type="button" class="${esc(className)}" data-action="${esc(action)}" ${extra}>${label}</button>`;
const note = (text, tone = '') => `<div class="s-note ${esc(tone)}">${icon('info')}<span>${text}</span></div>`;
const footer = (label, action, extra = '') => btn('Cancel', 'close-modal', '', 'btn secondary') + btn(label, action, extra, 'btn primary');
const dialogOf = el => el.closest('dialog') || document.querySelector('dialog[open]') || el.closest('[role="dialog"]') || document;
const read = (root, name) => String(root.querySelector(`[name="${esc(name)}"]`)?.value ?? '').slice(0, 65536);
const focusAttr = key => `data-focus-key="seeds:${esc(key)}"`;
// Focus goes back to the control the action came from, or to the page.
function settleFocus(key) {
  const doc = globalThis.document;
  if (!doc?.querySelector) return;
  const active = doc.activeElement;
  if (active && active !== doc.body && active.isConnected && !active.closest?.('dialog')) return;
  const node = key ? doc.querySelector(`#app [data-focus-key="seeds:${key}"]`) : null;
  if (node && !node.disabled && node.getClientRects?.().length) { node.focus(); return; }
  doc.getElementById('page-content')?.focus({ preventScroll: true });
}
function changed(api, message, focus = '') { api.changed(); api.render(); settleFocus(focus); if (message) api.toast(message); }

// ------------------------------------------------------------------ view --
const enabled = state => systemOn(state.values, 'seeds');
const planting = state => get(state, 'seeds.planting', true) !== false;
function seedReplies(state) {
  if (!state.nativeMode || !enabled(state)) return [];
  const replies = state.host?.seeds?.replies;
  return Array.isArray(replies) ? replies : [];
}
// null while nothing is counted: a paused tracker keeps what it has.
const told = (state, replies) => state.nativeMode && enabled(state) && Array.isArray(state.host?.seeds?.replies) ? replies : null;
// The story time at each message: as the chat worked it out (status block and
// running clock included), else from its World State updates.
function timeline(state) {
  const replies = state.host?.worldState?.replies, times = state.host?.seeds?.times;
  const fallback = storyTimeline(Array.isArray(replies) && systemOn(state.values, 'world') ? replies : []);
  return index => (times && typeof times === 'object' && typeof times[index] === 'string' && times[index]) || fallback(index);
}
function storyNow(state) { if (!systemOn(state.values, 'world')) return ''; try { const time = worldView(state).scene.time; return typeof time === 'string' ? time : ''; } catch { return ''; } }
const latestMessage = state => Number.isSafeInteger(state.host?.seeds?.latest) ? state.host.seeds.latest : null;
// The seeds as the story stands: stored ones plus this chat's story reports.
export function seedsView(state, replies = seedReplies(state)) {
  state = { nativeMode: state.nativeMode, host: state.host, values: sinceLast(state.values, 'seeds', told(state, replies)) };
  return projectSeeds(get(state, 'seeds.items', []), replies, { absorbed: get(state, 'seeds.absorbed', []), next: get(state, 'seeds.next', 1), floor: get(state, 'seeds.floor', 1), planting: planting(state), pauseKeys: get(state, 'seeds.pauseKeys', []), timeAt: timeline(state),
    tail: { index: get(state, 'seeds.tailIndex', -1), keys: get(state, 'seeds.tailKeys', []) } });
}
// The author's own change takes what the story reported so far into the stored
// list, so those replies count once. With keepLast, the newest message stays
// out: a swipe of it still replaces its seeds. Returns the stored part and the
// whole view; ids for new seeds come from the whole view.
export function absorb(api, { keepLast = false } = {}) {
  const all = seedReplies(api.state), latest = latestMessage(api.state), v = api.state.values;
  const replies = keepLast && latest !== null ? all.filter(reply => reply.index !== latest - 1) : all;
  const full = seedsView(api.state, all), stored = replies.length === all.length ? full : seedsView(api.state, replies);
  Object.assign(v, takeReplies(v, 'seeds', told(api.state, replies), list => seedsValues(seedsView(api.state, list)), SEEDS_ABSORBED_MAX), replies.length ? seedsValues(stored) : null);
  if (replies.length) v['seeds.next'] = stored.next;
  return { stored, full };
}

// ------------------------------------------------------------- rendering --
function plantingRow(state) {
  const on = planting(state);
  return `<div class="setting-row"><div class="setting-copy"><span class="setting-label">Let the story plant new seeds</span><p>When the story sets something in motion, such as a threat, a promise or a coming canon event, it plants a seed and keeps it hidden. Switched off, the seeds already planted still play out.</p></div><button type="button" class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="Let the story plant new seeds" data-action="seeds:planting" ${focusAttr('planting')}><span></span></button></div>`;
}
function status(state) {
  if (!state.host) return note('In a chat with the Radiance Within preset selected, each story reply receives the seeds in play. This page shows sample seeds.');
  if (state.host.releaseStatus?.state === 'not-selected') return note('Planted Seeds is on, but the Radiance Within preset is not selected in SillyTavern, so story replies do not receive it yet.');
  return note((planting(state) ? 'Story replies receive the seeds in play, may plant new ones, and report when you learn of one in the story or one ends.'
    : 'Story replies receive the seeds in play and report when you learn of one in the story or one ends. Nothing new is planted.') +
    (systemOn(state.values, 'world') ? '' : ' World State is off, so the AI judges from the story itself when a seed is due.'));
}
// Seeds in play are sealed: nothing about them shows, not even how many there are, until the author opens them.
const opened = state => get(state, 'seeds.openShown', false) === true;
function openRow(seed) {
  const id = `data-id="${esc(seed.id)}"`, short = seed.what.length > 60 ? `${seed.what.slice(0, 57)}…` : seed.what, planted = when(seed.plantedAt, seed.plantedTime);
  const act = (label, name, action, className = 'btn secondary') => btn(label, `seeds:${action}`, `${id} aria-label="${esc(`${name}: ${short}`)}" ${focusAttr(`${action}-${seed.id}`)}`, className);
  return `<article class="sd-past" aria-label="${esc(`${SEED_KIND_NAMES[seed.kind]}: ${short}`)}">
    <header class="sd-past-head"><span class="sd-kind">${esc(SEED_KIND_NAMES[seed.kind])}</span><span class="sd-kind">${esc(seed.when || 'No time given')}</span>${seed.known ? '<span class="sd-kind">Your character knows</span>' : ''}${seed.source === 'you' ? '<span class="sd-kind">Planted by you</span>' : ''}</header>
    <p class="sd-what">${esc(seed.what)}</p>
    <p class="sd-how"><span>What can change it</span>${esc(seed.changes || 'Nothing so far')}</p>
    <p class="sd-dates">${icon('clock')}<span>${planted ? `Planted ${esc(planted)}` : 'Planted earlier'}</span></p>
    <div class="s-card-actions">${act('Edit', 'Edit', 'edit')}${act('It happened', 'It happened', 'happened')}${act('Remove', 'Remove', 'remove', 'btn text-danger')}</div>
  </article>`;
}
// Soonest first, as the story AI gets them.
function openSeeds(state, view) {
  const now = pointOf(storyNow(state)), left = seed => dueStands(seedDue(seed), now).left ?? Infinity;
  return view.items.filter(item => item.status === 'open').map(seed => [seed, left(seed)]).sort((a, b) => a[1] === b[1] ? 0 : a[1] - b[1]).map(([seed]) => seed);
}
function vault(state, view) {
  if (opened(state)) {
    const list = openSeeds(state, view);
    return `<div class="sd-open"><h3>Seeds in play · ${list.length}</h3><p class="w-hint">What is on its way in the story. Once you save, a change you make here holds from the next reply on.</p>
      ${list.length ? `<div class="sd-past-list">${list.map(openRow).join('')}</div>` : '<p class="w-empty">Nothing is planted now.</p>'}
      <div class="s-card-actions">${btn(`${icon('plus')} Plant a seed`, 'seeds:new', focusAttr('new'), 'btn secondary')}${btn(`${icon('lock')} Hide them again`, 'seeds:open-hide', focusAttr('open'), 'btn secondary')}</div></div>`;
  }
  return `<div class="sd-vault"><span class="sd-vault-icon" aria-hidden="true">${icon('lock')}</span><div><strong>Seeds in play: sealed until the story brings them</strong><p>Until you open them, this page shows neither what they are nor how many, so a new one cannot be spotted after a reply. The story plays each seed out when its time comes, whether you are ready or not. You learn of one only inside the story: a warning, a rumour, a knock at the door. ${planting(state) ? '' : 'New planting is off; seeds already planted still come.'}</p><div class="s-card-actions">${btn(`${icon('eye')} Open and edit them`, 'seeds:open-show', focusAttr('open'), 'btn secondary')}</div></div></div>`;
}
function canonPart(state) {
  return `<div class="sd-canon"><h3>Canon events</h3><p class="w-hint">Events from the canon your story follows, such as a novel, anime or game. When a lorebook of this chat has an entry with the arc’s events and their days, the story plants the next ones from it by itself, in their order. You can also write one yourself. It is sealed like every other seed, and happens at its time unless the story changes what causes it.</p>
    ${opened(state) ? '' : `<div class="s-card-actions">${btn(`${icon('plus')} Add a canon event`, 'seeds:new', focusAttr('new'), 'btn secondary')}</div>`}</div>`;
}
const ended = view => view.items.filter(item => item.status !== 'open').slice().reverse();
function when(at, time) {
  const parts = [Number.isSafeInteger(at) ? at < 0 ? 'the chat before' : `message ${at}` : '', time].filter(Boolean);
  return parts.join(' · ');
}
function pastRow(seed) {
  const planted = when(seed.plantedAt, seed.plantedTime), endedAt = when(seed.endedAt, seed.endedTime);
  return `<article class="sd-past" aria-label="${esc(`${SEED_KIND_NAMES[seed.kind]}, ${seed.status}`)}">
    <header class="sd-past-head"><span class="sd-kind">${esc(SEED_KIND_NAMES[seed.kind])}</span><span class="sd-outcome is-${esc(seed.status)}">${seed.status === 'attended' ? 'Attended' : 'Dismissed'}</span>${seed.source === 'you' ? '<span class="sd-kind">Planted by you</span>' : ''}</header>
    <p class="sd-what">${esc(seed.what)}</p>
    ${seed.outcome ? `<p class="sd-how"><span>How it ended</span>${esc(seed.outcome)}</p>` : ''}
    ${seed.known && seed.knownHow ? `<p class="sd-how"><span>How you learned of it</span>${esc(seed.knownHow)}</p>` : ''}
    <p class="sd-dates">${icon('clock')}<span>${planted ? `Planted ${esc(planted)}` : 'Planted earlier'}${endedAt ? ` · Ended ${esc(endedAt)}` : ''}${seed.when ? ` · Was due ${esc(seed.when)}` : ''}</span></p>
  </article>`;
}
function pastCard(state, view) {
  const list = ended(view), shown = get(state, 'seeds.pastShown', false) === true;
  let body;
  // Closed, the page does not even say whether any seed has ended.
  if (!shown) body = `<div class="sd-closed">${icon('lock')}<span>Past seeds stay closed until you open them. Some may hold what your character never learned, such as who sent an attack that was stopped.</span></div><div class="s-card-actions">${btn(`${icon('eye')} Show past seeds`, 'seeds:past-show', focusAttr('past'), 'btn secondary')}</div>`;
  else body = `${list.length ? `<div class="sd-past-list">${list.map(pastRow).join('')}</div>` : '<p class="w-empty">No seed has ended yet.</p>'}<div class="s-card-actions">${btn(`${icon('lock')} Hide past seeds`, 'seeds:past-hide', focusAttr('past'), 'btn secondary')}</div>`;
  const forget = `<div class="sd-forget"><p class="w-hint">Starting a new story in this chat? Every seed, in play and past, can leave it, and the story stops following them. Replies already written are not read again.</p><div class="s-card-actions">${btn(`${icon('trash')} Forget every seed`, 'seeds:forget', focusAttr('forget'), 'btn text-danger')}</div></div>`;
  return card(shown ? `Past seeds · ${list.length}` : 'Past seeds', 'Seeds that already ended: attended when they came to pass, dismissed when they no longer will.', body + forget);
}
// The section the World State page shows, after the people in the scene.
export function renderSeedsSection(state) {
  const on = enabled(state), view = on ? seedsView(state) : null;
  const meta = `<div class="s-world-meta sd-meta"><span>${icon(opened(state) ? 'eye' : 'lock')}${opened(state) ? 'Open to you' : 'Sealed while in play'}</span><span>${icon(planting(state) ? 'check' : 'close')}New planting ${planting(state) ? 'on' : 'off'}</span></div>`;
  const main = card('Planted seeds', 'Events already in motion, out of sight: a threat on its way, a promise someone is waiting on, a canon event of this world. Your character learns of one only inside the story.',
    systemRow(state, 'seeds') + (on ? meta + plantingRow(state) + status(state) + vault(state, view) + canonPart(state) : note(OFF_TEXT)), 'sd-section');
  return on ? main + pastCard(state, view) : main;
}
export const renderSeeds = renderSeedsSection;

// --------------------------------------------------------------- editor --
const field = (label, input, hint = '') => `<label class="s-modal-field"><span>${label}</span>${input}${hint ? `<small class="sd-field-hint">${hint}</small>` : ''}</label>`;
const option = (value, label, chosen) => `<option value="${esc(value)}"${chosen ? ' selected' : ''}>${esc(label)}</option>`;
// A new canon event, or with the seeds open any seed: a new one, or the one given.
function editor(api, seed = null) {
  const open = opened(api.state), kind = seed?.kind ?? 'canon';
  api.modal({
    title: seed ? 'Edit this seed' : open ? 'Plant a seed' : 'Add a canon event',
    size: 'wide',
    body: `<div class="s-modal-form sd-form" data-guard-changes>
      ${open ? field('Kind', `<select name="sd-kind">${SEED_KINDS.map(id => option(id, SEED_KIND_NAMES[id], id === kind)).join('')}</select>`) : ''}
      ${field('What happens', `<textarea name="sd-what" maxlength="${SEED_LIMITS.what}" rows="3" placeholder="A mana disaster sweeps the whole region away, scattering everyone in it across the world.">${esc(seed?.what ?? '')}</textarea>`)}
      ${field('When it comes', `<input name="sd-when" maxlength="${SEED_LIMITS.when}" value="${esc(seed?.when ?? '')}" placeholder="Day 40, within two weeks, the spring after the festival…">`, 'Use the story’s own time. A day such as “Day 40”, “12 May” or “within two weeks” lets the AI count the days.')}
      ${field('What can change it', `<textarea name="sd-changes" maxlength="${SEED_LIMITS.changes}" rows="2" placeholder="Leave empty if nothing in the story can stop it.">${esc(seed?.changes ?? '')}</textarea>`)}
      ${field('Does your character know it is coming?', `<select name="sd-known">${option('no', 'No', !seed?.known)}${option('yes', 'Yes', !!seed?.known)}</select>`)}
      ${open ? '' : `<div class="s-note">${icon('lock')}<span>Once planted, this event is sealed: it is not shown unless you open the seeds in play. It happens in the story when its time comes, unless what you wrote under What can change it happens first.</span></div>`}</div>`,
    footer: seed ? footer('Save', 'seeds:save', `data-id="${esc(seed.id)}"`) : footer(open ? 'Plant' : 'Plant and seal', 'seeds:plant'),
  });
}
// What the form says, or nothing after telling what is missing.
function written(api, d) {
  const line = name => read(d, name).replace(/\s+/g, ' ').trim(), what = line('sd-what'), when = line('sd-when'), kind = read(d, 'sd-kind');
  if (!/\p{L}/u.test(what)) { api.toast('Write what happens.', { error: true }); return null; }
  if (!when) { api.toast('Say when it comes.', { error: true }); return null; }
  return { kind: SEED_KINDS.includes(kind) ? kind : 'canon', what, when, changes: line('sd-changes'), known: read(d, 'sd-known') === 'yes' };
}
const dropKeys = (item, ...keys) => Object.fromEntries(Object.entries(item).filter(([key]) => !keys.includes(key)));
// The author's own change to one seed in play. Its reports so far are taken in first, so none of them undoes it.
function rewrite(api, id, change) {
  const { full } = absorb(api), seed = full.items.find(item => item.id === id && item.status === 'open');
  if (!seed) { api.closeModal(); changed(api, 'That seed is not in play any more.', 'open'); return false; }
  const next = normalizeSeed(change(seed));
  if (!next) { api.toast('That seed could not be saved.', { error: true }); return false; }
  const items = full.items.map(item => item === seed ? next : item);
  api.state.values['seeds.items'] = [...items.filter(item => item.status === 'open'), ...items.filter(item => item.status !== 'open' && item !== next), ...(next.status === 'open' ? [] : [next])].map(item => ({ ...item }));
  return true;
}

// --------------------------------------------------------------- actions --
export async function handleSeedsAction(action, el, api) {
  if (!action.startsWith('seeds:')) return false;
  const a = action.slice(6);
  const v = api.state.values;
  if (a === 'planting') {
    // Pausing keeps what the replies already there planted, and leaves out
    // plants from any reply written or swiped after it. Planting again takes
    // in everything, so nothing written while paused plants later.
    if (planting(api.state)) {
      const absorbed = new Set(get(api.state, 'seeds.absorbed', []));
      v['seeds.planting'] = false;
      v['seeds.pauseKeys'] = seedReplies(api.state).map(reply => reply.key).filter(key => !absorbed.has(key)).slice(-SEEDS_ABSORBED_MAX);
    } else { absorb(api); v['seeds.planting'] = true; v['seeds.pauseKeys'] = []; }
    changed(api, v['seeds.planting'] ? 'The story can plant new seeds again.' : 'The story plants no new seeds now. Seeds in play still come.', 'planting');
  } else if (a === 'new') {
    if (seedCounts(seedsView(api.state)).yours >= SEED_LIMITS.canon) { api.toast(`You already have ${SEED_LIMITS.canon} canon events waiting to come. Add another after one of them comes.`); return true; }
    editor(api);
  } else if (a === 'plant') {
    const d = dialogOf(el);
    const said = written(api, d);
    if (!said) return true;
    const { stored, full } = absorb(api, { keepLast: true });
    if (seedCounts(full).yours >= SEED_LIMITS.canon) { api.toast(`You already have ${SEED_LIMITS.canon} canon events waiting to come. Add another after one of them comes.`, { error: true }); return true; }
    if (full.next > SEED_ID_MAX) { api.toast('This chat has used every seed id. Forget every seed to start over.', { error: true }); return true; }
    const at = latestMessage(api.state), number = Math.max(full.next, stored.next);
    const seed = normalizeSeed({ id: formatSeedId(number), ...said, status: 'open', source: 'you',
      plantedTime: storyNow(api.state), ...(at === null ? {} : { plantedAt: at, ...(said.known ? { knownAt: at } : {}) }) });
    if (!seed) { api.toast('That event could not be planted.', { error: true }); return true; }
    // Seeds in play come before the ones that ended.
    const open = stored.items.filter(item => item.status === 'open');
    v['seeds.items'] = [...open, seed, ...stored.items.filter(item => item.status !== 'open')].map(item => ({ ...item }));
    v['seeds.next'] = number + 1;
    api.closeModal();
    changed(api, opened(api.state) ? 'The seed is planted.' : 'The canon event is planted and sealed.', 'new');
  } else if (a === 'open-show') {
    api.modal({ title: 'Open the seeds in play?', body: '<p>This spoils the story: it shows every threat, promise and event on its way, with its time, also those your character knows nothing of. They stay open until you hide them again.</p>', footer: footer('Open them', 'seeds:open-show-confirm') });
  } else if (a === 'open-show-confirm' || a === 'open-hide') {
    v['seeds.openShown'] = a !== 'open-hide';
    if (a !== 'open-hide') api.closeModal();
    changed(api, '', 'open');
  } else if (a === 'edit') {
    const seed = opened(api.state) && seedsView(api.state).items.find(item => item.id === el.dataset.id && item.status === 'open');
    if (seed) editor(api, seed); else changed(api, 'That seed is not in play any more.', 'open');
  } else if (a === 'save') {
    const said = written(api, dialogOf(el)), at = latestMessage(api.state), id = el.dataset.id;
    if (!said) return true;
    // Another time counts from today: "within 3 days" is three days from now.
    const done = rewrite(api, id, seed => ({ ...dropKeys(seed, ...(said.known ? [] : ['knownAt', 'knownHow'])), ...said, ...(said.known && !seed.known && at !== null ? { knownAt: at } : {}), ...(said.when === seed.when ? {} : { plantedTime: storyNow(api.state) || seed.plantedTime, ...(at === null ? {} : { plantedAt: at }) }) }));
    if (done) { api.closeModal(); changed(api, 'The seed is changed.', `edit-${id}`); }
  } else if (a === 'happened' || a === 'remove') {
    // It ends as if the story had said so, which also keeps it from being planted again.
    const at = latestMessage(api.state), happened = a === 'happened';
    if (rewrite(api, el.dataset.id, seed => ({ ...seed, status: happened ? 'attended' : 'dismissed', outcome: happened ? 'You marked it as happened.' : 'You removed it.', endedTime: storyNow(api.state), ...(at === null ? {} : { endedAt: at }) }))) changed(api, happened ? 'The seed has happened. The story follows it no more.' : 'The seed is removed.', 'open');
  } else if (a === 'past-show') {
    api.modal({ title: 'Show past seeds?', body: '<p>Past seeds are events that already ended. Some may hold what your character never learned in the story, such as who sent an attack that was stopped. They stay open until you hide them again.</p>', footer: footer('Show past seeds', 'seeds:past-show-confirm') });
  } else if (a === 'past-show-confirm') {
    v['seeds.pastShown'] = true;
    api.closeModal();
    changed(api, '', 'past');
  } else if (a === 'past-hide') {
    v['seeds.pastShown'] = false;
    changed(api, '', 'past');
  } else if (a === 'forget') {
    api.modal({ title: 'Forget every seed?', body: '<p>Every seed in this chat, in play and past, is forgotten. The story stops following them, and they cannot be brought back. Replies already written are not read again.</p>', footer: footer('Forget every seed', 'seeds:forget-confirm') });
  } else if (a === 'forget-confirm') {
    const { full } = absorb(api);
    v['seeds.items'] = [];
    v['seeds.next'] = full.next;
    // Every id used so far stays retired.
    v['seeds.floor'] = full.next;
    v['seeds.pastShown'] = false;
    api.closeModal();
    changed(api, 'Every seed is forgotten.', 'forget');
  } else return false;
  return true;
}
