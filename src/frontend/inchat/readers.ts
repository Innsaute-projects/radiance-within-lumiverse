// What the World State window and the dock read, from the view core. While a story reply is being written they show
// what that reply was told, not the half of it that has come in (upstream host-dock.js, heldReads).
import { heldReads } from '#up/host-dock.js';
import type { BackendMessage, RadianceClient } from '../../shared/contract.ts';

/** Generations that write the story. Others (a draft for you, a quiet question) change nothing here. */
const STORY = new Set(['normal', 'swipe', 'regenerate', 'continue']);
export const writesStory = (type: string): boolean => STORY.has(type || 'normal');

export interface Readers {
  world(): any; scene(): any; body(): any; quests(): any; layout(): any; abilities(): any;
  values(): Record<string, any> | null;
  active(): boolean;
  presetName(): string | undefined;
  hasChat(): boolean;
  chatId(): string | null;
  /** A story reply is being written, and the readers show what it was told. */
  writing(): boolean;
  /** Called when a story reply starts or ends. */
  onWriting(listener: () => void): () => void;
  dispose(): void;
}

const safely = <T>(read: () => T, fallback: T): T => { try { return read() ?? fallback; } catch (error) { console.warn('[Radiance Within] A panel could not be read.', error); return fallback; } };

export function createReaders(client: RadianceClient): Readers {
  const core = () => client.core, services = () => client.core?.services;
  const listeners = new Set<() => void>();
  let story = true, shown = false;
  const generating = () => core()?.snapshot.generating === true && story;
  const held = heldReads({
    world: () => services()?.worldState.view() ?? null,
    scene: () => services()?.scene.view() ?? null,
    body: () => services()?.body.view() ?? null,
    quests: () => services()?.quests.view() ?? null,
    abilities: () => services()?.abilities.view() ?? null,
    layout: () => services() ? { worldState: services()!.worldState.read(), colors: services()!.palette.read() } : null,
  }, generating);

  function follow() {
    const now = generating();
    if (now === shown) return;
    shown = now;
    if (now) held.hold(); else held.drop();
    for (const listener of listeners) listener();
  }
  const undo = [
    client.onBackendMessage((message: BackendMessage) => {
      if (message.type !== 'rw:generating') return;
      if (message.generating) story = writesStory(message.generationType);
      // The core may apply the message after this call.
      queueMicrotask(follow);
    }),
    client.onChange(what => { if (what === 'chat') { held.drop(); shown = false; } if (what === 'generating' || what === 'chat') follow(); }),
  ];
  const read = held.reads as Record<string, () => any>;
  return {
    world: () => safely(read.world!, null), scene: () => safely(read.scene!, null), body: () => safely(read.body!, null),
    quests: () => safely(read.quests!, null), abilities: () => safely(read.abilities!, null), layout: () => safely(read.layout!, null),
    values: () => safely(() => core()?.values() ?? null, null),
    active: () => core()?.snapshot.context.presetActive !== false,
    presetName: () => core()?.snapshot.context.presetName ?? undefined,
    hasChat: () => !!core()?.snapshot.context.chatId,
    chatId: () => core()?.snapshot.context.chatId ?? null,
    writing: () => held.active,
    onWriting(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    dispose() { for (const stop of undo) stop(); listeners.clear(); held.drop(); },
  };
}
