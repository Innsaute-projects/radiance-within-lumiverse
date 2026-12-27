// The green notice under a reply that made people think better of you: one polished pane with
// everything that reply did (ui/infamy.js), below the red one when a reply did both. A bounty that
// criminals or enemies put on you stands here too, only hinted at.
// Pure: no DOM, no host. host-character-state.js puts it under the reply.
import { paneOf } from './infamy-notice.js';

const mark = (name, emoji) => `<span class="radiance-fame-${name}" aria-hidden="true">${emoji}</span>`;

// turn: what one reply did, as { key, lines }.
export function renderFameNotice(turn) {
  const lines = (turn?.lines ?? []).filter(line => line.good);
  return lines.length ? `<div class="radiance-fame-notice">${mark('sparkle', '✨')}${paneOf(lines, { start: 'Due to your recent goodwill,', sees: 'recognize you as', highest: 'Renowned',
    ending: highest => highest ? 'There is hardly anybody left who does not look up to you.' : 'Resume your actions, and people will look up to you even more.' })}${mark('sparkle', '✨')}${mark('shield', '🛡️')}${mark('shine', '')}</div>` : '';
}
