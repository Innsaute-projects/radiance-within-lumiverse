// The extension's page side, wired as upstream's index.js does it: the buttons at the message box, the World State
// window and dock, Character State under each reply or in that window, dialogue colors, the drawer tab, and what keeps
// hidden updates out of sight. Everything reads from one client; setup() returns what takes all of it away again.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { createClient } from './client.ts';
import { scopeParts } from '#up/host-state.js';
import { openWorkspace, workspaceOpen, workspaceShows } from './workspace-window.ts';
import { createButtons } from './inchat/buttons.ts';
import { attachCharacterBars } from './inchat/character-bar.ts';
import { createChatList } from './inchat/chat-list.ts';
import { attachDialogueColors } from './inchat/dialogue.ts';
import { createDock } from './inchat/dock.ts';
import { createDrawer } from './inchat/drawer.ts';
import { createLayer } from './inchat/layer.ts';
import { browserMemory } from './inchat/local.ts';
import { attachMegumin } from './inchat/megumin.ts';
import { createReaders, type Readers } from './inchat/readers.ts';
import { boundPresetGoesFirst, presetInUse, presetOutcome, presetWorked, useRadiancePreset } from './inchat/use-preset.ts';
import { attachTagsNotice, tagsNote } from './inchat/tags-notice.ts';
import { attachVeil } from './inchat/veil.ts';
import type { FrameServices } from './inchat/world-frame.ts';
import { panelView } from './inchat/world-panel.ts';
import { createWorldWindow } from './inchat/world-window.ts';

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
      // Still another one in use: a bound preset goes first, or Lumiverse did not switch in time. With no chat open there is none to ask.
      if (!await presetInUse(client) && (!client.core || readers.hasChat())) return { good: false, text: client.core?.snapshot.context.presetBound ? boundPresetGoesFirst(readers.presetName()) : presetOutcome('not-selected') };
      return { text, good };
    }
    async function turnOn(): Promise<void> {
      const { text, good } = await usePreset();
      await client.call('toast', { kind: good ? 'success' : 'warning', text }).catch(() => console.info(`[Radiance Within] ${text}`));
    }

    // From the window, the focus goes back to the World State button, as in upstream.
    const services: FrameServices = { readers, presetNote: () => tagsNote(client), memory, view: panelView(), openPage: page => openPage(page, buttons.world()), turnOn };
    const world = later(createWorldWindow(ctx, services, {
      toggled() { dock.place(); buttons.worldShown(world.isOpen); },
      docked: (): boolean => dock.on,
      button: () => buttons.world(),
    }));
    const dock = later(createDock(ctx, client, layer, services, world));
    const buttons = later(createButtons({ ctx, layer, readers, toggleWorld: () => world.toggle(), openPage, turnOn }));
    // Your answer in a rival's notice. With the workspace open, that has the say.
    function answerRival(id: string, accepted: boolean): boolean {
      const core = client.core, scope = core?.currentScope();
      if (!core || !scope || workspaceOpen() || !core.services.rivals.answer(id, accepted)) return false;
      client.byHand(scope);
      core.refresh();
      return true;
    }
    const bars = later(attachCharacterBars({ ctx, client, memory, list, openPage, answerRival }));
    cleanups.push(attachMegumin(ctx, client, () => { world.refresh(); dock.refresh(); }));
    const drawer = later(createDrawer({ ctx, client, toggleWorld: from => world.toggle(from), openPage, turnOn: async () => (await usePreset()).text }));
    cleanups.push(attachTagsNotice(client, () => { drawer.refresh(); world.refresh(); dock.refresh(); }));

    // A save that Lumiverse could not write yet. The open workspace shows that itself; closed, it is said once, until
    // everything is saved again. The words are upstream's.
    let unsavedSaid = false;
    cleanups.push(client.onBackendMessage(() => queueMicrotask(() => {
      if (!client.core) return;
      const keys = client.core.snapshot.unsaved ?? [], unsaved = keys.length > 0;
      if (unsaved && !unsavedSaid && !keys.some(workspaceShows)) void client.call('toast', { kind: 'warning', text: 'Your latest changes could not be saved. Export a copy in Settings to keep them.' }).catch(() => {});
      unsavedSaid = unsaved;
    })));

    // A save of the workspace that somebody else's came before, told after its window closed. The text and the settings
    // of one save are two, said once.
    let refusedAt = 0;
    cleanups.push(client.onRefused(key => {
      // A chat's own, or settings that every chat or the next new one goes by.
      if (workspaceShows(key) || !(scopeParts(key) || client.core?.sharing() || client.core && !client.core.snapshot.context.chatId)) return;
      if (Date.now() - refusedAt < 2000) return;
      refusedAt = Date.now();
      void client.call('toast', { kind: 'warning', text: 'Your latest changes in the workspace were not saved, because the same workspace was changed somewhere else first.' }).catch(() => {});
    }));

    let chat = readers.chatId(), scope = client.core?.currentScope() ?? null, left = false;
    /** The window and the menu close, and the dock and the bars forget what they showed. */
    function leave() {
      buttons.closeMenu({ focus: false });
      world.close({ focus: false });
      dock.chatChanged();
    }
    cleanups.push(client.onChange(what => {
      // Another chat is open and its story is not here yet (upstream changedOwner: it closes at once).
      if (what === 'chat' && !client.core) {
        left = true;
        leave();
        bars.chatChanged();
      } else if (what === 'chat') {
        const now = readers.chatId(), owner = client.core?.currentScope() ?? null;
        list.find();
        if (now !== chat) { chat = now; bars.chatChanged(); }
        // Another chat, or another persona in it. What was opened while the chat was on its way is the new chat's.
        if (owner !== scope && !left) leave();
        scope = owner; left = false;
      }
      // The first snapshot, and every settings change, may bring the dock.
      if (what !== 'messages' && what !== 'generating') dock.place();
      // A window opened during the wait draws the chat as it comes, also one that is writing a reply.
      dialogue.refresh(); world.refresh(what === 'settings' || what === 'chat'); dock.refresh(); bars.refresh();
    }));
    dock.place();
    return teardown;
  } catch (error) {
    teardown();
    throw error;
  }
}
