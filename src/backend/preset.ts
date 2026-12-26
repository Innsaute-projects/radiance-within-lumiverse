// Installing, finding and checking the Radiance Within presets.
//
// Upstream ships SillyTavern Chat Completion presets. convertPreset turns one into what Lumiverse's
// own "import preset" stores (frontend/src/lib/loom/service.ts: importFromSTPreset, then
// marshalPreset), so an installed preset and one imported by hand look the same, except for one block: the card's
// post-history instructions. Lumiverse's import leaves a text of its own there, which is empty and sends nothing,
// and puts the card's text at the very end of the request. SillyTavern puts it where that block stands.
//
// A backend cannot choose the active preset. installPreset returns the preset id and the frontend
// selects it with the host action `switch_preset`.
import type { PromptBlockDTO, SpindleAPI, UserPresetCreateDTO, UserPresetDTO } from 'lumiverse-spindle-types';
import { frameName } from '#up/release/frame.js';
import { inspectMessages, olderReleaseNames, releaseName, releaseNames, releaseOptional, releaseSections } from '#up/release/contract.js';
import fullPreset from '#up/release/Radiance Within Holo Alpha 1.json';
import raysPreset from '#up/release/Radiant Rays V3.4.json';
import experimentalPreset from '#up/release/Radiance Within Holo Alpha 1 Experimental.json';
import manifest from '../../spindle.json';
import { IDENTIFIER } from '../shared/contract';

/** The shipped SillyTavern presets, by release name. */
export const shippedPresets: Readonly<Record<string, any>> = Object.freeze({
  'Radiance Within Holo Alpha 1': fullPreset,
  'Radiant Rays V3.4': raysPreset,
  'Radiance Within Holo Alpha 1 Experimental': experimentalPreset,
});

const names = releaseNames as readonly string[];
const olderNames = olderReleaseNames as readonly string[];
const optional = releaseOptional as ReadonlySet<string>;

// Lumiverse's ST_IDENTIFIER_TO_MARKER, with the name it gives a marker that has none.
const MARKERS: Record<string, [marker: string, name: string]> = {
  chatHistory: ['chat_history', 'Chat History'],
  worldInfoBefore: ['world_info_before', 'World Info (Before)'],
  worldInfoAfter: ['world_info_after', 'World Info (After)'],
  charDescription: ['char_description', 'Char Description'],
  charPersonality: ['char_personality', 'Char Personality'],
  personaDescription: ['persona_description', 'User Persona'],
  scenario: ['scenario', 'Scenario'],
  dialogueExamples: ['dialogue_examples', 'Example Messages'],
  main: ['main_prompt', 'Main Prompt'],
  enhanceDefinitions: ['enhance_definitions', 'Enhance Definitions'],
  jailbreak: ['post_history_instructions', 'Post-History Instructions'],
  nsfw: ['nsfw_prompt', 'NSFW Prompt'],
};
/** Markers whose content the host takes from elsewhere. The others keep their own text. */
const STRUCTURAL = new Set(['chat_history', 'world_info_before', 'world_info_after', 'char_description',
  'char_personality', 'persona_description', 'scenario', 'dialogue_examples', 'post_history_instructions']);

// Lumiverse's defaults for a Loom preset.
const SAMPLERS = { enabled: true, maxTokens: null, contextSize: null, temperature: null, topP: null, minP: null,
  topK: null, frequencyPenalty: null, presencePenalty: null, repetitionPenalty: null, streaming: true };
const BEHAVIOR = {
  continueNudge: '[Continue your last message without repeating its original content.]',
  emptySendNudge: '[Write the next reply only as {{char}}.]',
  impersonationPrompt: '[Write your next reply from the point of view of {{user}}, using the chat history so far as a guideline for the writing style of {{user}}. Don\'t write as {{char}} or system. Don\'t describe actions of {{char}}.]',
  groupNudge: '[Write the next reply only as {{char}}.]',
  newChatPrompt: '[Start a new Chat]',
  newGroupChatPrompt: '[Start a new group chat. Group members: {{group}}]',
  sendIfEmpty: '',
};
/** SillyTavern's root-level prompt fields and Lumiverse's names for them. */
const BEHAVIOR_FIELDS: [st: string, loom: keyof typeof BEHAVIOR][] = [
  ['continue_nudge_prompt', 'continueNudge'], ['impersonation_prompt', 'impersonationPrompt'],
  ['group_nudge_prompt', 'groupNudge'], ['new_chat_prompt', 'newChatPrompt'],
  ['new_group_chat_prompt', 'newGroupChatPrompt'], ['send_if_empty', 'sendIfEmpty'],
];
const COMPLETION = { assistantPrefill: '', reasoningPrefill: '', assistantImpersonation: '', continuePrefill: false,
  continuePostfix: ' ', namesBehavior: 0, squashSystemMessages: false, useSystemPrompt: true, enableWebSearch: false,
  sendInlineMedia: true, enableFunctionCalling: true, includeUsage: false };
/** The completion settings that put text into a request: these belong to the release. */
const PROMPT_COMPLETION = ['assistantPrefill', 'assistantImpersonation', 'continuePrefill'] as const;
const ADVANCED = { seed: -1, customStopStrings: [] as string[], collapseMessages: false, trimIncompleteWords: false };

export function convertPreset(stPreset: any, name: string): UserPresetCreateDTO {
  const byId = new Map<string, any>(stPreset.prompts.map((prompt: any) => [prompt.identifier, prompt]));
  const rows: { identifier: string; enabled?: boolean }[] = stPreset.prompt_order[0].order;
  const enabled = new Map(rows.map(row => [row.identifier, row.enabled !== false]));
  const sequence = [...new Set([...rows.map(row => row.identifier), ...byId.keys()])].filter(id => byId.has(id));
  const inOrder = new Set(rows.map(row => row.identifier));

  let afterHistory = false;
  const blocks: PromptBlockDTO[] = sequence.map(identifier => {
    const prompt = byId.get(identifier);
    const marker = Object.hasOwn(MARKERS, identifier) ? MARKERS[identifier] : undefined;
    const block: PromptBlockDTO = {
      id: marker ? crypto.randomUUID() : identifier,
      name: prompt.name || marker?.[1] || 'Untitled',
      content: marker && STRUCTURAL.has(marker[0]) ? '' : prompt.content || '',
      // A marker's role and place come from the host, not from the SillyTavern entry.
      role: marker ? 'system' : prompt.role || 'system',
      enabled: enabled.get(identifier) ?? prompt.enabled !== false,
      position: !marker && afterHistory && inOrder.has(identifier) ? 'post_history' : 'pre_history',
      depth: 0,
      marker: marker?.[0] ?? null,
      isLocked: marker ? STRUCTURAL.has(marker[0]) : false,
      color: null,
      injectionTrigger: [...(prompt.injection_trigger ?? [])],
      characterTagTrigger: [],
      group: null,
      categoryMode: null,
    };
    if (!marker && prompt.injection_position === 1 && typeof prompt.injection_depth === 'number') {
      block.position = 'in_history';
      block.depth = prompt.injection_depth;
    }
    if (identifier === 'chatHistory') afterHistory = true;
    return block;
  });

  const behavior = { ...BEHAVIOR };
  for (const [st, loom] of BEHAVIOR_FIELDS) if (stPreset[st] != null) behavior[loom] = stPreset[st];
  const now = Date.now();
  return {
    name,
    provider: 'loom',
    parameters: { samplerOverrides: { ...SAMPLERS }, customBody: { enabled: false, rawJson: '{}' } },
    prompt_order: blocks,
    prompts: {
      promptBehavior: behavior,
      completionSettings: { ...COMPLETION },
      advancedSettings: { ...ADVANCED, customStopStrings: [] },
    },
    metadata: {
      source: { type: 'st_import', slug: null, importedVersion: null, importedName: name, importedAt: now },
      modelProfiles: {},
      schemaVersion: 1,
      description: `Imported from legacy preset "${name}"`,
      coverUrl: null,
      isDefault: false,
      lastProfileKey: null,
      _lumiverse_install_source: 'local',
      promptVariables: {},
      [IDENTIFIER]: { release: name, version: manifest.version },
    },
  };
}

/** As upstream: a preset is one of ours by its name, whatever is in it. A renamed copy is not. */
export function isRadiancePreset(preset: { name: string } | null): boolean {
  return !!preset && (names.includes(preset.name) || olderNames.includes(preset.name));
}
/** A preset whose text the original fills in: one with Megumin's tags, by upstream's own sign (megumin-preset.js), or Dev mode's. */
export const madeOfTags = (preset: { name: string; prompt_order?: { content?: string }[] }): boolean =>
  preset.name === frameName || (preset.prompt_order ?? []).some(block => block.content?.includes('[[prompt1]]'));
/** What convertPreset leaves on a preset. It only counts where the name cannot be read. */
export const carriesMark = (metadata: any): boolean => typeof metadata?.release === 'string';

/** The shipped release a preset goes by, or null (not ours, or from an earlier version). */
const releaseOf = ({ name }: { name: string }): string | null => names.includes(name) ? name : null;

// What a request would be made of. Names, ids, colors, locks, groups and whatever else the host
// adds are not text. An optional card may be switched on or off, as upstream allows.
function fingerprint(preset: { prompt_order?: any[]; prompts?: any }): string {
  const text = (value: unknown) => String(value ?? '').replace(/\r\n?/g, '\n');
  const blocks = (preset.prompt_order ?? []).map((block: any) => {
    // The older form of the post-history block, which Lumiverse's import and earlier versions of this port leave,
    // is empty and sends nothing. With a text of its own it is somebody's edit.
    const marker = block.marker === 'jailbreak' && !block.content ? 'post_history_instructions' : block.marker ?? null;
    return [
      marker,
      marker && STRUCTURAL.has(marker) ? '' : text(block.content),
      marker ? '' : block.role ?? 'system',
      optional.has(block.id) ? 'optional' : block.enabled !== false,
      // Where a marker sits is its place in the list.
      marker ? '' : block.position ?? 'pre_history',
      block.position === 'in_history' ? block.depth ?? 0 : 0,
      block.injectionTrigger ?? [],
      // A block limited to some characters is left out for all the others.
      block.characterTagTrigger ?? [],
    ];
  });
  const behavior = { ...BEHAVIOR, ...preset.prompts?.promptBehavior };
  const completion = { ...COMPLETION, ...preset.prompts?.completionSettings };
  return JSON.stringify([
    blocks,
    (Object.keys(BEHAVIOR) as (keyof typeof BEHAVIOR)[]).map(key => text(behavior[key])),
    PROMPT_COMPLETION.map(key => completion[key]),
  ]);
}

const shippedFingerprints = new Map<string, string>();
export function differs(preset: UserPresetDTO): boolean {
  const release = releaseOf(preset);
  // There is no shipped copy of an earlier version to compare with.
  if (!release) return false;
  let shipped = shippedFingerprints.get(release);
  if (shipped === undefined) {
    shipped = fingerprint(convertPreset(shippedPresets[release], release));
    shippedFingerprints.set(release, shipped);
  }
  return fingerprint(preset) !== shipped;
}

export async function presetEdited(spindle: SpindleAPI, userId: string, presetId: string): Promise<boolean> {
  const preset = await spindle.presets.get(presetId, userId);
  return !!preset && isRadiancePreset(preset) && differs(preset);
}

/** How Lumiverse sends a preset: a profile's switches go over its own, and it may send no system messages. */
export function sentAs(preset: { prompt_order?: any[]; prompts?: any } | undefined, states: Record<string, boolean> = {}) {
  return {
    system: preset?.prompts?.completionSettings?.useSystemPrompt === false ? 'user' as const : 'system' as const,
    order: (preset?.prompt_order ?? []).map((block: any) => ({ identifier: block.id, enabled: states[block.id] ?? block.enabled !== false })),
  };
}

/**
 * Upstream's check of a story request (release-runtime.js): every section of the shipped preset has to be in it once
 * and in order. states: the switches of a profile. Null when there is nothing to compare with.
 */
export function checkRequest(preset: UserPresetDTO, messages: readonly unknown[], user: string, char: string, states: Record<string, boolean> = {}): { state: 'complete' | 'incomplete'; ok: boolean; fieldsChecked: number; failed: string[]; mode: 'release' } | null {
  const release = releaseOf(preset);
  if (!release) return null;
  const { system, order } = sentAs(preset, states);
  // Lumiverse sends every block without the empty lines around it (normalizePromptBlockText).
  const sections = releaseSections(shippedPresets[release], { prompt_order: [{ order }] }).map((section: any) => ({
    ...section, content: section.content.trim(), role: section.role === 'user' || section.role === 'assistant' ? section.role : system,
  }));
  const checked = inspectMessages(messages, sections, user, true, char);
  return { state: checked.ok ? 'complete' : 'incomplete', ...checked, mode: 'release' };
}

async function listAll(spindle: SpindleAPI, userId: string): Promise<UserPresetDTO[]> {
  const all: UserPresetDTO[] = [];
  for (;;) {
    const { data, total } = await spindle.presets.list({ limit: 200, offset: all.length, userId });
    all.push(...data);
    if (!data.length || all.length >= total) return all;
  }
}

export interface InstallResult {
  /** upstream useRelease's states. 'selected': it was already there, unedited, ready to be selected. */
  state: 'added' | 'selected' | 'changed' | 'unavailable';
  /** The preset for the frontend to select. Absent when unavailable. */
  presetId?: string;
}
export interface InstallOptions {
  restore?: boolean;
  /** Release name. Without one, as upstream's useRelease: the shipped preset in use, or else the default. */
  name?: string;
  /** The preset to prefer among several copies, normally the one the chat uses. */
  presetId?: string;
}

/**
 * A copy nobody edited, from Lumiverse's import or an earlier version, has the post-history block in its older form.
 * Only that block is rewritten; it keeps its id, which profiles go by.
 */
async function bringUpToDate(spindle: SpindleAPI, userId: string, preset: UserPresetDTO): Promise<void> {
  if (!preset.prompt_order.some(block => block.marker === 'jailbreak')) return;
  try {
    await spindle.presets.update(preset.id, {
      expected_cache_revision: preset.cache_revision,
      // Read and written back: whatever else the host keeps on a block stays with it.
      prompt_order: preset.prompt_order.map(block => block.marker === 'jailbreak' ? { ...block, marker: 'post_history_instructions', isLocked: true } : block) as PromptBlockDTO[],
    }, userId);
  } catch (error) {
    // Saved elsewhere meanwhile, or refused: the copy works as it is, and the next press tries again.
    spindle.log.warn(`Could not bring the preset up to date: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function install(spindle: SpindleAPI, userId: string, { restore, name, presetId }: InstallOptions): Promise<InstallResult> {
  const all = await listAll(spindle, userId), used = all.find(preset => preset.id === presetId);
  const release = name && names.includes(name) ? name : (used && releaseOf(used)) ?? releaseName as string;
  const copies = all
    .filter(preset => releaseOf(preset) === release)
    .sort((a, b) => b.updated_at - a.updated_at);
  const preferred = copies.find(preset => preset.id === presetId);
  const fresh = convertPreset(shippedPresets[release], release);

  if (!copies.length) {
    const created = await spindle.presets.create(fresh, userId);
    return { state: 'added', presetId: created.id };
  }
  if (!restore) {
    const found = preferred ?? copies.find(preset => !differs(preset)) ?? copies[0]!;
    if (differs(found)) return { state: 'changed', presetId: found.id };
    await bringUpToDate(spindle, userId, found);
    return { state: 'selected', presetId: found.id };
  }

  const target = preferred ?? copies[0]!;
  // Preset profiles remember which blocks are on by block id, so markers keep theirs.
  const markerIds = new Map((target.prompt_order ?? []).filter(block => block.marker).map(block => [block.marker, block.id]));
  const prompts = target.prompts as Record<string, any>;
  const completion = { ...COMPLETION, ...prompts.completionSettings };
  for (const key of PROMPT_COMPLETION) Object.assign(completion, { [key]: COMPLETION[key] });
  // No `parameters`: samplers stay.
  await spindle.presets.update(target.id, {
    expected_cache_revision: target.cache_revision,
    prompt_order: fresh.prompt_order!.map(block => ({
      ...block, id: (block.marker && (markerIds.get(block.marker) ?? (block.marker === 'post_history_instructions' ? markerIds.get('jailbreak') : undefined))) || block.id,
    })),
    prompts: {
      advancedSettings: ADVANCED,
      ...prompts,
      promptBehavior: (fresh.prompts as Record<string, any>).promptBehavior,
      completionSettings: completion,
    },
    metadata: { ...target.metadata, [IDENTIFIER]: (fresh.metadata as Record<string, any>)[IDENTIFIER] },
  }, userId);
  return { state: 'added', presetId: target.id };
}

// One install at a time per user, so two clicks never add two copies.
const queues = new Map<string, Promise<unknown>>();

/**
 * Adds the preset if it is missing. A copy that is there is only rewritten when `restore` is set.
 * Samplers and connections are never touched. Selecting it is the frontend's job.
 */
export function installPreset(spindle: SpindleAPI, userId: string, options: InstallOptions = {}): Promise<InstallResult> {
  const result = (queues.get(userId) ?? Promise.resolve()).then(() => install(spindle, userId, options))
    .catch((error: unknown): InstallResult => {
      spindle.log.warn(`Could not install the preset: ${error instanceof Error ? error.message : String(error)}`);
      return { state: 'unavailable' };
    });
  queues.set(userId, result);
  return result;
}
