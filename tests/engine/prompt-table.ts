// The make-believe Lumiverse with the real preset, its blocks sent as the real one sends them.
import { Table } from './harness';
import { PRESET } from './fake-spindle';
import { convertPreset, shippedPresets } from '../../src/backend/preset';

export const COLORS = 'radiance-within-holo-dialogueColor';
export function table({ useSystemPrompt = true, colors = false, states = {} as Record<string, boolean> } = {}) {
  const made = new Table(), host = made.host as any, preset: any = { ...structuredClone(convertPreset(shippedPresets[PRESET], PRESET)), id: 'p-ours', cache_revision: 1 };
  preset.prompts.completionSettings.useSystemPrompt = useSystemPrompt;
  preset.prompt_order.find((block: any) => block.id === COLORS).enabled = colors;
  host.presets.set('p-ours', preset);
  // Lumiverse: profile states over the preset's switches, and no system messages when they are switched off (prompt-assembly.service.ts:2097, :7393).
  host.assemble = (chatId: string) => {
    const role = useSystemPrompt ? 'system' : 'user';
    const texts = (after: boolean) => preset.prompt_order.filter((block: any) => (block.position === 'post_history') === after && (states[block.id] ?? block.enabled) && block.content)
      .map((block: any) => ({ role, content: block.content.trim().replaceAll('{{user}}', 'Ari').replaceAll('{{char}}', 'Mira') }));
    const history = host.messages(chatId).filter((row: any) => row.content).map((row: any) => ({ role: row.is_user ? 'user' : 'assistant', content: row.content, __isChatHistory: true, sourceMessageId: row.id }));
    return [...texts(false), ...history, ...texts(true)];
  };
  host.blockStates.set('u1', states);
  return made;
}
export const warned = (made: Table) => made.host.toasts.filter(text => text.includes('release section'));
