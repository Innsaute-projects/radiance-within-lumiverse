// Stands in for src/frontend/inchat/use-preset.ts, which needs Lumiverse's own preset list.
export async function useRadiancePreset(_ctx: unknown, client: { call(method: string, ...args: unknown[]): Promise<{ state: string }> }, options: object = {}) {
  return client.call('useRelease', options);
}
