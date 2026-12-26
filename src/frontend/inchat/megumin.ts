// Beside Megumin Suite for Lumiverse, as far as upstream's host-buttons.js and host.css go beside Megumin Suite: the
// World State window says that it is switched on too, and its cards under replies make way, choices aside. Unlike there,
// only while a Radiance Within preset is in use, and its floating button stays. Nothing of Megumin Suite is called or
// changed: its button and its cards on the page are looked at, and the cards are styled away.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import host from '#up/host.css' with { type: 'text' };
import type { RadianceClient } from '../../shared/contract.ts';

// The box Megumin Suite hangs a reply's card in. SillyTavern's `#chat .mes` is not on this page, and the card in
// Megumin's own window, which is only a preview, hangs in no such box.
const UNDER_REPLIES = '.meg-blocks-inject';
// Upstream's HUD_CARD and MEGUMIN_LAUNCHER.
const HUD_CARD = `${UNDER_REPLIES} .meg-blocks:not(.meg-blocks-empty)`, MEGUMIN_LAUNCHER = 'prompt-slot-fixed-btn';

/** Upstream's rules for the cards under replies, for where they are here. */
export const CARD_RULES: string = (host.match(/^body\.radiance-hud-popup #chat \.mes .*$/gm) ?? []).join('\n')
  .replaceAll('body.radiance-hud-popup #chat .mes', UNDER_REPLIES);

// Set by attachMegumin: whether the open chat has this message, and which one an element stands under.
let inChat = (_id: string): boolean => false, messageOf = (_card: Element): string | null => null;
/** Megumin's power switch marks its launcher ps-suite-off while the suite is off. */
export const meguminRunning = (): boolean => {
  const launcher = document.getElementById(MEGUMIN_LAUNCHER);
  return !!launcher && !launcher.classList.contains('ps-suite-off');
};
// The message a card was last seen under. SillyTavern keeps the loaded replies in the page; Lumiverse keeps only those near
// the view, and the answer must not come and go as the reader scrolls. So a card counts for as long as its message is in the
// open chat, and one that is still on the page from the last chat does not count.
let carded: string | null = null;
const look = (): boolean => {
  const launcher = document.getElementById(MEGUMIN_LAUNCHER), cards = [...document.querySelectorAll(HUD_CARD)];
  carded = cards.map(card => messageOf(card) ?? '').find(inChat)
    // Without the launcher the extension is gone, and its cards with it.
    ?? (launcher && carded && inChat(carded) ? carded : null);
  return carded !== null || meguminRunning();
};
// What the panel was last told, so that a change of it is known.
let told = false;
/** Upstream's meguminPresent, asked when the World State window or the dock is drawn. */
export const meguminPresent = (): boolean => told = look();

/** changed: what the window said of Megumin Suite no longer holds. */
export function attachMegumin(ctx: SpindleFrontendContext, client: RadianceClient, changed: () => void): () => void {
  let show: (() => void) | null = null;
  function follow() {
    // While another chat is on its way nothing is known of it, and the cards stay as they are.
    if (!client.core) return;
    const inUse = client.core.snapshot.context.presetActive;
    if (inUse && !show) show = ctx.dom.addStyle(CARD_RULES);
    else if (!inUse && show) { show(); show = null; }
  }
  const stop = client.onChange(follow);
  messageOf = card => ctx.dom.getMessageId(card);
  inChat = id => client.core?.snapshot.messages.some(message => message.lumiId === id) === true;
  follow();
  // Megumin Suite says nothing when it is switched on or off, or draws a card: the page is looked at.
  const watch = setInterval(() => { if (client.core && look() !== told) changed(); }, 1000);
  return () => { stop(); clearInterval(watch); carded = null; inChat = () => false; messageOf = () => null; show?.(); show = null; };
}
