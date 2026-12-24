// The extension's page side: the drawer tab, the World State window and dock, the bar under each reply, and what keeps
// hidden updates out of sight. Everything reads from one client; setup() returns what takes all of it away again.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { icon } from '#up/ui/ui.js';
import { createClient } from './client.ts';
import { openWorkspace } from './workspace-window.ts';
import { attachCharacterBars } from './inchat/character-bar.ts';
import { createChatList } from './inchat/chat-list.ts';
import { createDock } from './inchat/dock.ts';
import { createDrawer } from './inchat/drawer.ts';
import { browserMemory } from './inchat/local.ts';
import { createReaders } from './inchat/readers.ts';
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
    const memory = browserMemory(), readers = later(createReaders(client));

    let workspace: { close(): void } | null = null;
    cleanups.push(() => workspace?.close());
    // The workspace opens over the chat, so the floating window makes way. The dock stays where it is.
    const openPage = (page: string | null) => { world.close(); workspace = openWorkspace(ctx, client, page ?? undefined); };

    async function turnOn(): Promise<string> {
      const { state } = await useRadiancePreset(ctx, client);
      if (!presetWorked(state)) return presetOutcome(state);
      const until = Date.now() + PRESET_WAIT;
      while (!readers.active() && Date.now() < until) await new Promise(done => setTimeout(done, 150));
      // Selected, and still another one in use: a preset bound to the chat, the character or the persona goes first.
      if (readers.hasChat() && !readers.active()) return `${presetOutcome(state)} This chat still uses “${readers.presetName() ?? 'another preset'}”, which is bound to the chat, the character or the persona. Change that binding in Lumiverse to use Radiance Within here.`;
      return presetOutcome(state);
    }

    const services: FrameServices = { readers, memory, view: panelView(), openPage, turnOn };
    const world = later(createWorldWindow(ctx, services, () => dock.place()));
    const dock = later(createDock(ctx, client, services, world));
    const bars = later(attachCharacterBars({ ctx, client, readers, memory, list, openPage }));
    const drawer = later(createDrawer({ ctx, client, dock, openWorld: at => world.open(at), openPage, turnOn }));

    const actions = [
      { id: 'world-state', label: 'World State', iconSvg: icon('globe'), run: () => world.open() },
      { id: 'workspace', label: 'Open Radiance Within workspace', iconSvg: icon('external'), run: () => openPage(null) },
    ];
    for (const { run, ...options } of actions) {
      const action = ctx.ui.registerInputBarAction(options);
      action.onClick(run);
      cleanups.push(() => action.destroy());
    }

    let chat = readers.chatId();
    cleanups.push(client.onChange(what => {
      if (what === 'chat' || what === 'context') {
        const now = readers.chatId();
        list.find();
        if (now !== chat) { chat = now; bars.chatChanged(); world.chatChanged(); dock.chatChanged(); }
      }
      // The first snapshot, and every settings change, may bring the dock.
      if (what !== 'messages' && what !== 'generating') { dock.place(); drawer.refresh(); }
      world.refresh(); dock.refresh(); bars.refresh();
    }));
    dock.place();
    return teardown;
  } catch (error) {
    teardown();
    throw error;
  }
}
