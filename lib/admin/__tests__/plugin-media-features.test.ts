// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// The microphone and camera the proxy allows plugin frames in the page's
// Permissions-Policy header: only what an enabled privileged plugin declares,
// and the cache dropped at once when a plugin is switched off.

vi.mock('../plugin-dev', () => ({ listDevPlugins: vi.fn(async () => []) }));

const PLUGIN = {
  id: 'calls', name: 'Calls', version: '1.0.0', author: 'a', description: '', type: 'hook', tier: 'privileged',
  permissions: ['crypto:full', 'media:microphone', 'media:camera', 'media:screen'], entrypoint: 'index.js', enabled: true, installedAt: 'x', updatedAt: 'x',
};

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'bw-media-features-'));
  vi.stubEnv('ADMIN_CONFIG_DIR', dir);
  vi.stubEnv('PLUGIN_SIGNING_KEY_FILE', '');
  vi.stubEnv('PLUGIN_SIGNING_PQ_KEY_FILE', '');
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('bulwark.admin.pluginMediaFeatures')];
  vi.resetModules();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

async function modules() {
  return {
    media: await import('../plugin-media-features'),
    registry: await import('../plugin-registry'),
  };
}

describe('getEnabledPluginMediaFeatures', () => {
  it('names the microphone and camera an enabled privileged plugin declares', async () => {
    const { media, registry } = await modules();
    await registry.savePlugin({ ...PLUGIN }, 'code()');
    expect(await media.getEnabledPluginMediaFeatures()).toEqual(['camera', 'microphone']);
  });

  it('leaves out an untrusted plugin, whose frames could not use them', async () => {
    const { media, registry } = await modules();
    await registry.savePlugin({ ...PLUGIN, tier: undefined }, 'code()');
    expect(await media.getEnabledPluginMediaFeatures()).toEqual([]);
  });

  it('forgets a plugin as soon as it is switched off', async () => {
    const { media, registry } = await modules();
    await registry.savePlugin({ ...PLUGIN }, 'code()');
    expect(await media.getEnabledPluginMediaFeatures()).toEqual(['camera', 'microphone']);
    await registry.updatePluginMeta(PLUGIN.id, { enabled: false });
    expect(await media.getEnabledPluginMediaFeatures()).toEqual([]);
  });
});
