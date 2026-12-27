// The rivals as this chat has them, the stored ones with the replies' reports on top, and what a
// change of the player's own writes. The Rivals page (rivals.js) and the notice under a reply
// (rival-notice.js) answer a proposal with the same rules.
// state: { nativeMode, values, host: { rivals, family } }, as the workspace has it. No DOM.
import { familyValues } from './family-tracking.js';
import { forget, takeReplies } from './last-reply.js';
import { RIVAL_FAMILY_PARTNER, acceptRivalProposal, declineRivalProposal, dismissStoryMarks, findRivalByName, isExistingRival } from './rival-model.js';
import { RIVALS_ABSORBED_MAX, rivalsOf, rivalsView, storyMarks } from './rivals-tracking.js';
import { systemOn } from './systems.js';

const list = value => Array.isArray(value) ? value : [];
export const enabled = state => systemOn(state.values, 'rivals');
export const tracking = state => state.values?.['rivalState.tracking'] !== false;
export const userOf = host => typeof host?.user === 'string' ? host.user.trim() : '';
export const repliesOf = (state, host = state.host?.rivals) => state.nativeMode && enabled(state) && tracking(state) ? list(host?.replies) : [];
// The rivals as shown: the stored ones plus this chat's story reports.
const known = (state, host) => !!state.nativeMode && enabled(state) && tracking(state) && Array.isArray(host?.replies);
export function projected(state, host = state.host?.rivals, replies = repliesOf(state, host)) {
  const at = (map, index) => typeof map?.[index] === 'string' ? map[index] : '';
  return rivalsOf(familyValues(state), replies, { known: known(state, host), user: userOf(host), timeAt: index => at(host?.times, index), placeAt: (index, name) => at(host?.places, `${index}|${name}`) || at(host?.places, index) });
}
export const viewOf = (state, story = projected(state)) => rivalsView(familyValues(state), story);
// What an own edit starts from: everything the story reported so far is taken
// into the stored rivals. Those replies then count once, even after a swipe.
export function takenIn(state) {
  const host = state.host?.rivals, replies = repliesOf(state, host), patch = { 'rivalState.data': projected(state, host).data };
  return { ...takeReplies(state.values, 'rivalState', known(state, host) ? replies : null, some => ({ 'rivalState.data': projected(state, host, some).data }), RIVALS_ABSORBED_MAX), ...patch };
}
// Writes one change of your own. A change the rules refuse writes nothing.
export function store(state, change) {
  const taken = takenIn(state);
  Object.assign(state.values, taken, { 'rivalState.data': change(taken['rivalState.data']) });
  Object.assign(state.values, forget(state.values, 'rivalState'));
}
// Someone of the story you declined is not suggested by it again. Only an opaque mark is kept, never a name.
function dismissStory(data, record) {
  if (!isExistingRival(record) || !record.profile?.name) return data;
  // A reply may have suggested the same person while the draft was open.
  const again = findRivalByName(data.proposals, record.profile.name);
  if (again?.origin === 'story' && isExistingRival(again)) data = declineRivalProposal(data, again.id);
  return dismissStoryMarks(data, storyMarks(record.profile.name));
}
// Your answer to a proposal; it throws when the rules refuse it.
export function answerProposal(state, id, accepted) {
  const record = viewOf(state).proposals.find(item => item.id === id);
  if (accepted && record?.issues.includes(RIVAL_FAMILY_PARTNER)) throw new TypeError(RIVAL_FAMILY_PARTNER);
  store(state, data => accepted ? acceptRivalProposal(data, id) : dismissStory(declineRivalProposal(data, id), record));
}
