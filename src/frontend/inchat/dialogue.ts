// Dialogue Colors on the page: a reply that is one bare quotation by a card with a color of its own gets that color.
// Upstream's attachDialogue does it, and it looks for SillyTavern's page: this shows it Lumiverse's messages that way.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { attachDialogue, soleSpeech } from '#up/native-dialogue.js';
import type { RadianceClient, StMessage } from '../../shared/contract.ts';
import type { ChatList } from './chat-list.ts';

/** One painted reply, for the Dialogue Colors page. `before` is the color it had, when the page said one. */
export interface PaintedReply { assignment: string; index: number; color: string; before: string | null }
export interface DialogueColors { refresh(): void; dispose(): void }

// What the chat page has painted now. The workspace asks for it from outside this folder.
let inspect: () => PaintedReply[] = () => [];
/** What upstream's inspectDialogue() tells the workspace: the replies in the open chat that are painted now. */
export const inspectDialogue = (): PaintedReply[] => inspect();

// Upstream's rule in host.css, for the element Lumiverse draws a quotation in.
const CSS = '[data-component="MessageContent"] .radiance-card-dialogue { color: var(--radiance-card-color) !important; }';
// Lumiverse draws every kind of quotation mark straight.
const straight = (text: string) => text.replace(/[“”„‟«»]/g, '"').replace(/[‘’‚‛]/g, "'").trim();

export function attachDialogueColors(ctx: SpindleFrontendContext, client: RadianceClient, list: ChatList): DialogueColors {
  const chat = (): StMessage[] => client.core?.getContext().chat ?? [];
  // `#chat .mes[mesid]` and the `.mes_text q` in one, as far as upstream looks at them.
  function replies() {
    const places = new Map(chat().map((message, index) => [message.lumiId, index]));
    return list.rows().flatMap(({ id, row }) => places.has(id) ? [{ index: places.get(id)!, row }] : []).map(({ index, row }) => ({
      getAttribute: () => String(index),
      querySelectorAll: () => [...row.querySelectorAll<HTMLElement>('[data-component="MessageContent"] [class*="proseDialogue"]')].map(node => {
        const said = chat()[index]?.mes ?? '';
        return { node, classList: node.classList, style: node.style, textContent: soleSpeech(said) && straight(said) === straight(node.textContent ?? '') ? said.trim() : node.textContent };
      }),
    }));
  }
  const page = { querySelectorAll: replies, defaultView: { getComputedStyle: ({ node }: { node: Element }) => getComputedStyle(node) } };
  const dialogue = attachDialogue({ document: page, getContext: () => client.core?.getContext() ?? {}, currentScope: () => client.core?.currentScope() ?? null,
    storage: { getItem: (key: string) => client.core?.storage.getItem(key) ?? null }, enabledForContext: () => client.core?.snapshot.context.presetActive === true });

  const removeStyle = ctx.dom.addStyle(CSS);
  inspect = () => dialogue.inspect();
  // Upstream paints once a reply is drawn, not while it is written; many changes at one moment are painted once.
  let frame = 0;
  const refresh = () => { frame ||= requestAnimationFrame(() => { frame = 0; if (client.core && !client.core.snapshot.generating) dialogue.refresh(); }); };
  const stop = list.onChange(refresh);
  refresh();
  return { refresh, dispose() { cancelAnimationFrame(frame); stop(); dialogue.dispose(); removeStyle(); inspect = () => []; } };
}
