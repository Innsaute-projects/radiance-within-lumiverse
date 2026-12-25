// The extension's page side, wired as upstream's index.js does it: the buttons at the message box, the World State
// window and dock, Character State under each reply or in that window, dialogue colors, the drawer tab, and what keeps
// hidden updates out of sight. Everything reads from one client; setup() returns what takes all of it away again.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { createClient } from './client.ts';
import { openWorkspace, workspaceOpen } from './workspace-window.ts';
import { createButtons } from './inchat/buttons.ts';
import { attachCharacterBars } from './inchat/character-bar.ts';
import { createChatList } from './inchat/chat-list.ts';
import { attachDialogueColors } from './inchat/dialogue.ts';
import { createDock } from './inchat/dock.ts';
import { createDrawer } from './inchat/drawer.ts';
import { createLayer } from './inchat/layer.ts';
import { browserMemory } from './inchat/local.ts';
import { createReaders, type Readers } from './inchat/readers.ts';
import { presetOutcome, presetWorked, useRadiancePreset } from './inchat/use-preset.ts';
import { attachVeil } from './inchat/veil.ts';
import type { FrameServices } from './inchat/world-frame.ts';
import { panelView } from './inchat/world-panel.ts';
import { createWorldWindow } from './inchat/world-window.ts';

/** How long Lumiverse may take to use the preset it was just told to select. */
const PRESET_WAIT = 2500;

export function setup(ctx: SpindleFrontendContext): () => void {
  // In the order they were made; taken away in reverse.
  const cleanups: (() => void)[] = [];
  const later = <T extends { dispose(): void }>(part: T): T => { cleanups.push(() => part.dispose()); return part; };
  function teardown() {
    for (const cleanup of cleanups.splice(0).reverse()) try { cleanup(); } catch (error) { console.warn('[Radiance Within] A part did not close cleanly.', error); }
    ctx.dom.cleanup();
  }
  try {
    const client = later(createClient(ctx));
    const list = later(createChatList(ctx));
    // First: a chat may be on the page already.
    cleanups.push(attachVeil(ctx, client, list));
    const dialogue = later(attachDialogueColors(ctx, client, list));
    const memory = browserMemory(), layer = later(createLayer(ctx));
    const readers: Readers = later(createReaders(client, { people: starting => bars.panel(starting) }));

    let workspace: { close(): void } | null = null;
    cleanups.push(() => workspace?.close());
    // The workspace opens over the chat, so the menu and the large window make way. The dock stays where it is.
    function openPage(page: string | null, from?: HTMLElement | null) {
      buttons.closeMenu({ focus: false });
      world.close({ focus: false });
      workspace = openWorkspace(ctx, client, page ?? undefined, from);
    }

    async function usePreset(): Promise<{ text: string; good: boolean }> {
      const { state } = await useRadiancePreset(ctx, client), text = presetOutcome(state), good = state === 'added' || state === 'selected';
      if (!presetWorked(state)) return { text, good };
      const until = Date.now() + PRESET_WAIT;
      while (!readers.active() && Date.now() < until) await new Promise(done => setTimeout(done, 150));
      // Selected, and still another one in use: a preset bound to the chat, the character or the persona goes first.
      if (readers.hasChat() && !readers.active()) return { good: false, text: `The Radiance Within preset is selected, but this chat still uses “${readers.presetName() ?? 'another preset'}”, which is bound to the chat, the character or the persona. Change that binding in Lumiverse to use Radiance Within here.` };
      return { text, good };
    }
    async function turnOn(): Promise<void> {
      const { text, good } = await usePreset();
      await client.call('toast', { kind: good ? 'success' : 'warning', text }).catch(() => console.info(`[Radiance Within] ${text}`));
    }

    // From the window, the focus goes back to the World State button, as in upstream.
    const services: FrameServices = { readers, memory, view: panelView(), openPage: page => openPage(page, buttons.world()), turnOn };
    const world = later(createWorldWindow(ctx, services, {
      toggled() { dock.place(); buttons.worldShown(world.isOpen); },
      docked: () => client.core?.dock()?.on === true,
      button: () => buttons.world(),
    }));
    const dock = later(createDock(ctx, client, layer, services, world));
    const buttons = later(createButtons({ ctx, layer, readers, toggleWorld: () => world.toggle(), openPage, turnOn }));
    const bars = later(attachCharacterBars({ ctx, client, memory, list, openPage }));
    const drawer = later(createDrawer({ ctx, client, toggleWorld: from => world.toggle(from), openPage, turnOn: async () => (await usePreset()).text }));

    // A save that Lumiverse could not write yet. The open workspace shows that itself; closed, it is said once, until
    // everything is saved again. The words are upstream's.
    let unsavedSaid = false;
    cleanups.push(client.onBackendMessage(() => queueMicrotask(() => {
      const unsaved = !!client.core?.snapshot.unsaved?.length;
      if (unsaved && !unsavedSaid && !workspaceOpen()) void client.call('toast', { kind: 'warning', text: 'Your latest changes could not be saved. Export a copy in Settings to keep them.' }).catch(() => {});
      unsavedSaid = unsaved;
    })));

    let chat = readers.chatId(), scope = client.core?.currentScope() ?? null;
    cleanups.push(client.onChange(what => {
      if (what === 'chat' || what === 'context') {
        const now = readers.chatId(), owner = client.core?.currentScope() ?? null;
        list.find();
        if (now !== chat) { chat = now; bars.chatChanged(); }
        // Another chat, or another persona in it: the window and the menu close, and the dock shows the new one.
        if (owner !== scope) {
          scope = owner;
          buttons.closeMenu({ focus: false });
          world.close({ focus: false });
          dock.chatChanged();
        }
      }
      // The first snapshot, and every settings change, may bring the dock.
      if (what !== 'messages' && what !== 'generating') { dock.place(); drawer.refresh(); }
      dialogue.refresh(); world.refresh(what === 'settings'); dock.refresh(); bars.refresh();
    }));
    dock.place();
    return teardown;
  } catch (error) {
    teardown();
    throw error;
  }
}
