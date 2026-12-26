// A user at a Lumiverse with the extension running, for the end-to-end tests.
import { startBackend, type Backend } from '../../src/backend/backend';
import { createClient } from '../../src/frontend/client';
import type { RadianceClient, ViewCore } from '../../src/shared/contract';
import { FakeLumiverse } from './fake-spindle';

export const hidden = (...blocks: [tag: string, lines: string][]) => `\n\n<!--\n${blocks.map(([tag, lines]) => `<${tag}>\n${lines}\n</${tag}>`).join('\n')}\n-->`;
export const world = (lines: string) => hidden(['World_Update', lines]);

export class Table {
  host = new FakeLumiverse();
  backend: Backend = startBackend(this.host.spindle);
  /** The instruction the trackers put into a prompt. */
  static told(prompt: any[]): string { return prompt.filter(item => item.role === 'system' && /<(?:World_|Current_|Author_|Bonds_|Player_|Seeds_|Planted_|Quests_|NPC_|Inventory_)/.test(item.content)).map(item => item.content).join('\n====\n'); }

  async view(chatId: string | null, user = 'u1') {
    const page = this.host.page(user, chatId), client = createClient(page.ctx);
    await this.host.settle(60);
    return { page, client, get core(): ViewCore { return client.core!; }, dispose: () => { client.dispose(); page.close(); } };
  }
  /** Stops the extension the way Lumiverse does, and starts it again on the same files. */
  async restart(): Promise<void> {
    await this.host.settle();
    this.host.crash();
    this.backend.dispose();
    this.backend = startBackend(this.host.spindle);
    this.host.started();
    await this.host.settle();
  }
  async play(chatId: string, says: string, text: string) {
    this.host.say(chatId, says);
    const result = await this.host.generate(chatId, 'normal', { text });
    await this.host.settle();
    return { ...result, told: Table.told(result.prompt) };
  }
  async redo(chatId: string, type: 'swipe' | 'regenerate' | 'continue', text: string, options = {}) {
    const result = await this.host.generate(chatId, type, { text, ...options });
    await this.host.settle();
    return { ...result, told: Table.told(result.prompt) };
  }
  /** What the next reply would be told, without writing one. */
  async peek(chatId: string, options = {}): Promise<string> { const { prompt } = await this.host.generate(chatId, 'normal', { dry: true, ...options }); await this.host.settle(); return Table.told(prompt); }
  errors(): string[] { return this.host.logs.filter(line => /^error|^queue|^interceptor/.test(line)); }
}
export const change = async (client: RadianceClient, host: FakeLumiverse, edit: (values: Record<string, any>) => void) => {
  const core = client.core!, scope = core.workspaceScope()!, state = JSON.parse(core.storage.getItem(scope)!);
  edit(state.values);
  core.storage.setItem(scope, JSON.stringify(state));
  await host.settle();
};
