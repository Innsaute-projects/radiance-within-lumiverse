// The notice under a reply that changed a title of Standing: "Your standing with Mira has changed
// to Familiar". It is read from the history Bonds keeps anyway, so the story is asked for nothing
// more. Points alone, a first impression and a number set by hand are no news.
// Pure: no DOM, no host. host-character-state.js puts it under the reply.
import { valueOf } from './bonds-model.js';
import { titleIndex, titleOf } from './standing.js';
import { esc } from './ui.js';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const round1 = number => Math.round(number * 10) / 10;

// Where one reply took a person from and to, back through what their history says of it; null when it
// did not move them. at: the number of that reply's message; what came later is set by hand, or by a
// reply that is gone.
function movedBy(person, field, at) {
  let value = valueOf(person, field), to = null;
  const moves = [], own = entry => entry.field === field.label, first = entry => entry.kind === 'known' && String(entry.text ?? '').split(', ').some(part => part.startsWith(`${field.label} `) && finite(Number(part.slice(field.label.length + 1))));
  for (const entry of person.log.filter(entry => entry.at >= at).reverse()) {
    if (first(entry)) break;
    if (entry.kind === 'edit' && own(entry)) { if (to !== null) break; value = entry.from; }
    else if (entry.kind === 'change' && own(entry) && finite(entry.applied)) {
      if (!finite(value)) break;
      if (entry.at === at) { to ??= value; moves.push(entry); }
      value = round1(value - entry.applied);
    }
  }
  return to === null || !finite(value) ? null : { from: value, to, reason: moves.find(entry => entry.applied > 0 === to > value)?.reason ?? '' };
}
// Everybody whose title a reply changed. people: Bonds as that reply left them.
export function titleChanges({ people = [], fields = [] } = {}, at) {
  const field = fields.find(item => item.type === 'standing');
  if (!field) return [];
  return people.flatMap(person => {
    const moved = movedBy(person, field, at);
    if (!moved) return [];
    const from = titleOf(moved.from, field.titles), to = titleOf(moved.to, field.titles);
    return from === to ? [] : [{ name: person.name, from, to, up: titleIndex(moved.to) > titleIndex(moved.from), reason: moved.reason }];
  });
}

const mark = (x, y, r, up) => `M${x - r} ${y}h${r * 2}${up ? `M${x} ${y - r}v${r * 2}` : ''}`;
// Three signs of falling size, the largest at the border; the right side is the left one mirrored.
const signs = (up, side) => `<svg class="radiance-notice-signs is-${side}" viewBox="0 0 42 26" aria-hidden="true"><path d="${mark(10, 13, 6, up)}"/><path d="${mark(24, 7.5, 3.5, up)}"/><path d="${mark(33.5, 17, 2.5, up)}"/></svg>`;
const listed = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
// Whoever came to the same title from the same side shares one notice.
export function renderStandingNotices(changes) {
  const groups = [];
  for (const change of changes) {
    const group = groups.find(item => item.up === change.up && item.to === change.to);
    if (group) group.all.push(change); else groups.push({ up: change.up, to: change.to, all: [change] });
  }
  return groups.map(({ up, to, all }) => {
    const before = all.map(({ name, from, reason }) => `${all.length > 1 ? `${name}: was ${from}` : `Was ${from}`}.${reason ? ` ${reason}` : ''}`).join('\n');
    return `<p class="radiance-notice ${up ? 'is-up' : 'is-down'}" title="${esc(before)}">${signs(up, 'left')}<span class="radiance-notice-text">Your standing with ${listed(all.map(({ name }) => `<b>${esc(name.replace(/^The\s/, 'the '))}</b>`))} has changed to <strong>${esc(to)}</strong></span>${signs(up, 'right')}</p>`;
  }).join('');
}
