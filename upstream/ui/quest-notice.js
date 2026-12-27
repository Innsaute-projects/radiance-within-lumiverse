// The notice under a reply in which you took on, completed or failed a quest: a small sheet of
// parchment, as fresh or as worn as the quest left it. It is read from the journal Quests keeps
// anyway (projectQuests' turns), so the story is asked for nothing more. What is only offered, moved
// on, given up, turned down or changed by hand is no news, and neither is a chore.
// Pure: no DOM, no host. host-character-state.js puts it under the reply.
import { esc } from './ui.js';

const SAYS = { accepted: 'You’ve accepted', completed: 'You’ve successfully completed', failed: 'You’ve failed' };

// turns: what one reply did, in its order.
export function renderQuestNotices(turns) {
  return (turns ?? []).filter(turn => turn.kind !== 'chore')
    .map(({ way, title }) => `<p class="radiance-quest-notice is-${way}"><span>${SAYS[way]} <b>${esc(title)}</b></span></p>`).join('');
}
