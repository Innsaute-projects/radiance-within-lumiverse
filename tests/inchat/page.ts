// The test page's script: src/frontend/index.ts on the make-believe Lumiverse. browser.ts drives it through `lab`.
import { setup } from '../../src/frontend/index.ts';
import { inspectDialogue } from '../../src/frontend/inchat/dialogue.ts';
import type { Snapshot } from '../../src/shared/contract.ts';
import { chatView, ctx, emit, host, interceptors } from './lumiverse.ts';
import { prepare, type TestBackend } from './stand-in-client.ts';
import * as story from './story.ts';

const opened: (string | null)[] = [];
let stop: (() => void) | null = null;
const lab = {
  ctx, host, chatView, emit, story, opened, interceptors, painted: inspectDialogue, workspaceOpen: false,
  back: null as unknown as TestBackend,
  start(change: Partial<Snapshot> = {}, connect = true) {
    lab.back = prepare(change);
    stop = setup(ctx);
    if (connect) lab.back.connect();
    if (connect && lab.back.core.snapshot.context.chatId) chatView.show(lab.back.chat());
  },
  stop() { stop?.(); stop = null; },
  /** The backend's messages and the page's, as after a reply, an edit or a swipe. */
  put(from: number, messages: ReturnType<typeof story.story>) { lab.back.messages(from, messages); chatView.show(lab.back.chat()); },
};
export type Lab = typeof lab;
declare global { interface Window { rwLab: Lab } }
window.rwLab = lab;
