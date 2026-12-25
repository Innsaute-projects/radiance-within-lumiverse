// What the World State window and the dock read, from the view core. While a story reply is being written they show
// what that reply was told, not the half of it that has come in (upstream host-dock.js, heldReads).
import { heldReads } from '#up/host-dock.js';
import type { BackendMessage, RadianceClient } from '../../shared/contract.ts';

/** Generations that write the story. Others (a draft for you, a quiet question) change nothing here. */
const STORY = new Set(['normal', 'swipe', 'regenerate', 'continue']);
export const writesStory = (type: string): boolean => STORY.has(type || 'normal');

/** What the newest reply's bar would show: with the bonds of the people in the scene, and with everyone's. */
export interface PeoplePanel { here: string; all: string }

export interface Readers {
  world(): any; scene(): any; body(): any; quests(): any; layout(): any; abilities(): any;
  /** Everyone's dialogue color, by name. */
  colors(): ((name: string) => string | null) | null;
  /** Character State of the newest reply, while it is a tab of the window. */
  people(): PeoplePanel | null;
  values(): Record<string, any> | null;
  active(): boolean;
  presetName(): string | undefined;
  hasChat(): boolean;
  chatId(): string | null;
  /** A story reply is being written, and the readers show what it was told. */
  writing(): boolean;
  /** What kind of generation writes it; null while none does. */
  writingType(): string | null;
  /** Called when a story reply starts or ends. */
  onWriting(listener: () => void): () => void;
  dispose(): void;
}

const safely = <T>(read: () => T, fallback: T): T => { try { return read() ?? fallback; } catch (error) { console.warn('[Radiance Within] A panel could not be read.', error); return fallback; } };

/** `people`: what upstream's index.js passes as readPeople. */
export function createReaders(client: RadianceClient, { people = () => null }: { people?(): PeoplePanel | null } = {}): Readers {
  const core = () => client.core, services = () => client.core?.services;
  const listeners = new Set<() => void>();
  let type = 'normal', shown = false;
  const generating = () => core()?.snapshot.generating === true && writesStory(type);
  const held = heldReads({
    world: () => services()?.worldState.view() ?? null,
    scene: () => services()?.scene.view() ?? null,
    body: () => services()?.body.view() ?? null,
    quests: () => services()?.quests.view() ?? null,
    abilities: () => services()?.abilities.view() ?? null,
    colors: () => services()?.palette.speakers() ?? null,
    people,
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
      if (message.generating) type = message.generationType || 'normal';
      // The core may apply the message after this call.
      queueMicrotask(follow);
    }),
    client.onChange(what => { if (what === 'chat') { held.drop(); shown = false; } if (what === 'generating' || what === 'chat') follow(); }),
  ];
  const read = held.reads as Record<string, () => any>;
  return {
    world: () => safely(read.world!, null), scene: () => safely(read.scene!, null), body: () => safely(read.body!, null),
    quests: () => safely(read.quests!, null), abilities: () => safely(read.abilities!, null), layout: () => safely(read.layout!, null),
    colors: () => safely(read.colors!, null), people: () => safely(read.people!, null),
    values: () => safely(() => core()?.values() ?? null, null),
    active: () => core()?.snapshot.context.presetActive !== false,
    presetName: () => core()?.snapshot.context.presetName ?? undefined,
    hasChat: () => !!core()?.snapshot.context.chatId,
    chatId: () => core()?.snapshot.context.chatId ?? null,
    writing: () => held.active,
    writingType: () => held.active ? type : null,
    onWriting(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    dispose() { for (const stop of undo) stop(); listeners.clear(); held.drop(); },
  };
}
