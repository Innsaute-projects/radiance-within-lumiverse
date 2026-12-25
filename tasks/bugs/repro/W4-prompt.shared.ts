// Shared by C-2 and C-6: the make-believe Lumiverse with the real preset, its blocks sent as the real one sends them.
import { Table } from '../../../tests/engine/harness';
import { PRESET } from '../../../tests/engine/fake-spindle';
import { convertPreset, shippedPresets } from '../../../src/backend/preset';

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
  host.spindle.presets.getActive = async () => ({ preset_id: 'p-ours', source: 'chat', source_id: null, block_states: states });
  return made;
}
export const warned = (made: Table) => made.host.toasts.filter(text => text.includes('release section'));
