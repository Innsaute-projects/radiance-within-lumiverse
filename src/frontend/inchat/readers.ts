// What the World State window and the dock read, from the view core. With "Open in the Background" on they show what a
// story reply was told while it is being written (upstream host-dock.js, heldReads, and replyStarting in host-buttons.js).
import { heldReads } from '#up/host-dock.js';
import { dockSettings } from '#up/ui/world-dock.js';
import type { RadianceClient } from '../../shared/contract.ts';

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
  /** Something is being generated, for the story or not. */
  generating(): boolean;
  /** A story reply is being written, and the readers show what it was told. */
  writing(): boolean;
  /** Called when that begins or ends, or another reply begins. */
  onWriting(listener: () => void): () => void;
  dispose(): void;
}

const safely = <T>(read: () => T, fallback: T): T => { try { return read() ?? fallback; } catch (error) { console.warn('[Radiance Within] A panel could not be read.', error); return fallback; } };

/** people: what upstream's index.js passes as readPeople. starting: it is asked what a reply is told that begins now. */
export function createReaders(client: RadianceClient, { people = () => null }: { people?(starting: boolean): PeoplePanel | null } = {}): Readers {
  const core = () => client.core, services = () => client.core?.services;
  const listeners = new Set<() => void>();
  let shown = '', starting = false;
  /** The story reply that is being written, in words; '' while there is none. */
  const reply = () => { const running = core()?.snapshot.running; return running && writesStory(running.type) ? `${running.type}|${running.writing}` : ''; };
  const docked = () => dockSettings(core()?.dock() ?? null).on;
  const held = heldReads({
    world: () => services()?.worldState.view() ?? null,
    scene: () => services()?.scene.view() ?? null,
    body: () => services()?.body.view() ?? null,
    quests: () => services()?.quests.view() ?? null,
    abilities: () => services()?.abilities.view() ?? null,
    colors: () => services()?.palette.speakers() ?? null,
    people: () => people(starting),
    layout: () => services() ? { worldState: services()!.worldState.read(), rooms: services()!.rooms.read(), colors: services()!.palette.read() } : null,
  }, () => reply() !== '');
  const tell = () => { for (const listener of listeners) listener(); };

  function follow() {
    const now = reply();
    if (now === shown) return;
    shown = now;
    if (now && docked()) { starting = true; try { held.hold(); } finally { starting = false; } } else held.drop();
    tell();
  }
  const undo = [client.onChange(what => {
    if (what === 'chat') { held.drop(); shown = ''; }
    if (what === 'chat' || what === 'generating') follow();
    // Nothing is held for a window that no longer stands in the background.
    if (what === 'settings' && held.active && !docked()) { held.drop(); tell(); }
  })];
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
    generating: () => core()?.snapshot.generating === true,
    writing: () => held.active,
    onWriting(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    dispose() { for (const stop of undo) stop(); listeners.clear(); held.drop(); },
  };
}
