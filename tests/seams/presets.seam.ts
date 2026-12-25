// useRelease({ name }): asked by the workspace (task 3), answered by the backend; the chat page and the core go by the name (tasks 1 and 2).
import { expect, test } from 'bun:test';
import { RELEASES } from '#up/release/contract.js';
import { Table } from '../engine/harness';

test('every shipped preset can be asked for by name, and the trackers run with it', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  for (const { name } of RELEASES) {
    const { presetId } = await view.client.call('useRelease', { name });
    expect(host.presets.get(presetId!)?.name).toBe(name);
    host.set('u1', 'activeLoomPresetId', presetId); await host.settle(400);
    expect((await table.play(chat, 'One.', 'A.')).told).toContain('World');
  }
});
