// The notice under a reply in which somebody set out to become your rival, with your answer in it.
// It stands above every other notice until you gave one, here or on the Rivals page. It is read from
// the proposals Rivals keeps anyway, so the story is asked for nothing more.
// Pure: no DOM, no host. host-character-state.js puts it under the reply and takes the answer.
import { esc } from './ui.js';

const sword = '<svg class="radiance-rival-sword" viewBox="0 0 24 72" aria-hidden="true"><path d="M12 2l3.2 6v39H8.8V8z"/><path d="M12 9v35"/><path d="M3 47.5h18v3.5H3z"/><path d="M10.3 51h3.4v13h-3.4z"/><circle cx="12" cy="67" r="3"/></svg>';
const answer = (id, value, text) => `<button type="button" data-rival="${esc(id)}" data-answer="${value}">${text}</button>`;

// waiting: the proposals one reply made that you have not answered, as { id, name }.
export function renderRivalNotices(waiting) {
  return (waiting ?? []).map(({ id, name }) => `<div class="radiance-rival-notice">${sword}<div><p><b>${esc(name)}</b> would like to become your rival. Will you accept their proposal?</p><div class="radiance-rival-answers">${answer(id, 'accept', 'Accept')}${answer(id, 'deny', 'Deny')}</div><small>Check the Rivals Tab for more details</small></div>${sword}</div>`).join('');
}
