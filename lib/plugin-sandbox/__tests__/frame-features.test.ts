import { describe, it, expect } from 'vitest';
import type { InstalledPlugin } from '../../plugin-types';
import { mediaFeaturesOf, pluginFrameAllow } from '../frame-features';

// The `allow` of a plugin's frames: copy buttons always, WebAuthn on the
// plugin origin, and each browser feature the plugin holds. The microphone,
// camera and screen only for a privileged frame: Chromium refuses them to an
// untrusted frame's null origin ("Invalid security origin").

const plugin = (overrides: Partial<InstalledPlugin> = {}): InstalledPlugin => ({
  id: 'calls', name: 'Calls', version: '1.0.0', author: 'a', description: '', type: 'hook',
  permissions: [], entrypoint: 'index.js', enabled: true, status: 'enabled', installedAt: 'x', updatedAt: 'x',
  ...overrides,
} as InstalledPlugin);

const ALL = ['crypto:full', 'media:microphone', 'media:camera', 'media:screen', 'ui:fullscreen'];

describe('pluginFrameAllow', () => {
  it('gives copy buttons to every frame, and nothing else unasked', () => {
    expect(pluginFrameAllow(plugin(), { privileged: false, separateOrigin: false })).toBe('clipboard-write');
  });

  it('passes WebAuthn down to a frame on the plugin origin', () => {
    expect(pluginFrameAllow(plugin(), { privileged: true, separateOrigin: true }))
      .toBe('clipboard-write; publickey-credentials-get; publickey-credentials-create');
  });

  it('gives a privileged frame each device the user said yes to', () => {
    const calls = plugin({ tier: 'privileged', managed: true, permissions: ALL, grantedPermissions: ['media:microphone', 'media:screen'] });
    expect(pluginFrameAllow(calls, { privileged: true, separateOrigin: false }))
      .toBe('clipboard-write; microphone; display-capture; fullscreen');
  });

  it('gives no device before the user said yes, even for an admin\'s plugin', () => {
    const calls = plugin({ tier: 'privileged', managed: true, permissions: ALL });
    expect(pluginFrameAllow(calls, { privileged: true, separateOrigin: false })).toBe('clipboard-write; fullscreen');
  });

  it('gives an untrusted frame full screen but never a device', () => {
    const embed = plugin({ permissions: ALL, grantedPermissions: ALL });
    expect(pluginFrameAllow(embed, { privileged: false, separateOrigin: false })).toBe('clipboard-write; fullscreen');
  });

  it('needs the permission declared, not only granted', () => {
    const embed = plugin({ permissions: [], grantedPermissions: ['ui:fullscreen'] });
    expect(pluginFrameAllow(embed, { privileged: false, separateOrigin: false })).toBe('clipboard-write');
  });
});

describe('mediaFeaturesOf', () => {
  it("names the header's features for the media permissions", () => {
    expect(mediaFeaturesOf(ALL)).toEqual(['microphone', 'camera']);
    expect(mediaFeaturesOf(['media:screen', 'ui:fullscreen'])).toEqual([]);
  });
});
