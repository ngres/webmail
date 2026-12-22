/**
 * The microphone and the camera that enabled plugins declare, for the page's
 * Permissions-Policy header (proxy.ts). The header turns both off; a frame
 * gets a feature only while the page has it too, whatever the frame's `allow`
 * says, so the proxy names the plugin frames' origins for each feature an
 * enabled plugin may use.
 *
 * Only privileged plugins count: browsers refuse the media features to an
 * untrusted frame's null origin (lib/plugin-sandbox/frame-features.ts), and the
 * manifest check refuses them there. The header grants nothing by itself: a
 * frame still needs the feature in its `allow`, which the client sets only
 * once the user said yes (ALWAYS_ASK_USER).
 *
 * Cached like the frame origins (csp-frame-origins.ts), on globalThis so the
 * proxy's copy of this module drops it too, and dropped when the plugins, the
 * config or the policy change.
 */

import { getPluginRegistry } from './plugin-registry';
import { onSharedChange } from '@/lib/shared-store/changes';
import { pluginRefusedByDevicePolicy } from '@/lib/desktop/server-policy';
import { mediaFeaturesOf, type MediaFeature } from '@/lib/plugin-sandbox/frame-features';

interface MediaFeaturesCache {
  at: number;
  features: MediaFeature[];
  generation: number;
}
const CACHE_KEY = Symbol.for('bulwark.admin.pluginMediaFeatures');
const CACHE_TTL_MS = 5_000;

function cache(): MediaFeaturesCache {
  const g = globalThis as typeof globalThis & { [CACHE_KEY]?: MediaFeaturesCache };
  return (g[CACHE_KEY] ??= { at: 0, features: [], generation: 0 });
}

for (const area of ['plugins', 'config', 'policy']) onSharedChange(area, () => invalidatePluginMediaFeaturesCache());

/**
 * The media features any enabled privileged plugin declares. Empty on any
 * failure, so a broken registry only ever narrows the header.
 */
export async function getEnabledPluginMediaFeatures(): Promise<MediaFeature[]> {
  const c = cache();
  const now = Date.now();
  if (now - c.at < CACHE_TTL_MS) return c.features;
  const generation = c.generation;
  const remember = (features: MediaFeature[]) => {
    if (c.generation !== generation) return;
    c.features = features;
    c.at = now;
  };

  try {
    const registry = await getPluginRegistry();
    const { listDevPlugins } = await import('./plugin-dev');
    const devPlugins = (await listDevPlugins()).map((e) => e.plugin);
    const out = new Set<MediaFeature>();
    for (const plugin of [...registry.plugins, ...devPlugins]) {
      if (!plugin.enabled || plugin.tier !== 'privileged' || pluginRefusedByDevicePolicy(plugin.id)) continue;
      if (!Array.isArray(plugin.permissions)) continue;
      for (const feature of mediaFeaturesOf(plugin.permissions)) out.add(feature);
    }
    const features = [...out].sort();
    remember(features);
    return features;
  } catch {
    remember([]);
    return [];
  }
}

/** Force the next call (in every module copy) to re-read the registry. */
export function invalidatePluginMediaFeaturesCache(): void {
  const c = cache();
  c.at = 0;
  c.features = [];
  c.generation++;
}
