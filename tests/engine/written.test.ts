// Waiting until a saved text is on disk (UserFiles.written), which the records of a new chat are saved with.
import { describe, expect, test } from 'bun:test';
import { keyFromParts } from '#up/host-state.js';
import { UserFiles } from '../../src/backend/files';
import type { SpindleAPI } from 'lumiverse-spindle-types';

const KEY = keyFromParts(['u1', 'character', 'mira', 'chat-9', 'persona-u1']);
const pause = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));

/** A disk whose writes can fail, or hang until they are let go. */
function disk() {
  const files = new Map<string, string>(), held: (() => void)[] = [];
  const state = { full: false, hanging: false };
  const userStorage = {
    exists: async (path: string) => files.has(path),
    read: async (path: string) => files.get(path)!,
    write: async (path: string, text: string) => {
      if (state.hanging) await new Promise<void>(resolve => held.push(resolve));
      if (state.full) throw new Error('ENOSPC');
      files.set(path, text);
    },
    move: async (from: string, to: string) => { files.set(to, files.get(from)!); files.delete(from); },
    delete: async (path: string) => { for (const name of [...files.keys()]) if (name === path || name.startsWith(`${path}/`)) files.delete(name); },
    list: async (prefix: string) => [...files.keys()].filter(name => name.startsWith(`${prefix}/`)).map(name => name.slice(prefix.length + 1)),
  };
  const log = { info() {}, warn() {}, error() {} };
  const told: (string | null)[] = [];
  const user = new UserFiles({ userStorage, log } as unknown as SpindleAPI, 'u1', (_, error) => told.push(error));
  return { files, state, user, told, free: () => { state.hanging = false; for (const go of held.splice(0)) go(); } };
}

describe('waiting for a saved text to be on disk', () => {
  test('true once it is there, false as soon as a try fails, and it goes on being tried', async () => {
    const { files, state, user } = disk();
    user.write(KEY, 'one', 1);
    expect(await user.written(KEY)).toBe(true);
    expect([...files.values()].join()).toContain('one');
    expect(await user.written(KEY)).toBe(true);
    state.full = true;
    user.write(KEY, 'two', 2);
    expect(await user.written(KEY)).toBe(false);
    state.full = false;
    await pause(400);
    expect([...files.values()].join()).toContain('two');
  });

  test('false when the key is removed or its chat is forgotten while somebody waits', async () => {
    for (const drop of [(user: UserFiles) => user.write(KEY, null, 2), (user: UserFiles) => void user.forget('chat-9')]) {
      const { files, state, user, free } = disk();
      state.hanging = true;
      user.write(KEY, 'one', 1);
      const there = user.written(KEY);
      await pause();
      drop(user);
      expect(await there).toBe(false);
      free();
      await pause(50);
      expect([...files.values()]).toEqual([]);
    }
  });

  test('false when the extension stops, and the write under way and the queued one go on as before', async () => {
    const { files, state, user, free } = disk();
    state.hanging = true;
    user.write(KEY, 'one', 1);
    const there = user.written(KEY);
    await pause();
    user.write(KEY, 'two', 2);
    user.stop();
    expect(await there).toBe(false);
    expect(await user.written(KEY)).toBe(false);
    free();
    await pause(50);
    expect([...files.values()].join()).toContain('two');
  });

  test('a write tried again later does not bring a forgotten chat’s records back', async () => {
    const { files, state, user } = disk();
    state.full = true;
    user.write(KEY, 'records', 1);
    expect(await user.written(KEY)).toBe(false);
    await user.forget('chat-9');
    state.full = false;
    await pause(1200);
    expect([...files.values()]).toEqual([]);
  });
});
