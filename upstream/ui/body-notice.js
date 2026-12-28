// The notice under a reply that hurt you: a heartbeat on a smear of ink that is the redder the graver the
// wound is, one line of how it feels, and a line that opens the Body State page. Which reply
// has one, and what it says, is told in ui/body-alerts.js; the pictures are in ui/assets.
// Pure: no DOM, no host. host-character-state.js puts it under the reply.
import { esc } from './ui.js';

const CHECK = { 1: 'Check Body State for more details.', 2: 'Check Body State. You’re at risk of dying.', 3: 'Check Body State now. You are dying.' };

// alert: what one reply did, as { stage, text }.
export function renderBodyNotice(alert) {
  if (!alert) return '';
  const { stage, text } = alert;
  return `<div class="radiance-body-notice is-${stage}"><i class="radiance-body-screen"></i><i class="radiance-body-heart"><i></i></i><span class="radiance-body-head" role="img" aria-label="Body State"><i><i></i></i></span><i class="radiance-body-wave"><i></i></i><p data-said="${esc(text)}">${esc(text)}</p><button type="button" data-nav="body">${CHECK[stage]}</button></div>`;
}
