// Browser features a plugin's frames get through their `allow` attribute
// (Permissions Policy), each behind a permission the plugin declares.
//
// The microphone, the camera and screen sharing are given to privileged
// frames only. An untrusted frame is sandboxed without allow-same-origin, so
// its origin is opaque, and Chromium refuses getUserMedia there outright
// ("Invalid security origin"), whatever the frame's `allow` says. Rather than
// a permission that grants nothing, the manifest check refuses them for the
// untrusted tier (PRIVILEGED_ONLY_PERMISSIONS).
//
// A frame only gets a feature its parent document has: proxy.ts names the
// frames' origins in the page's Permissions-Policy header for the media
// features an enabled plugin declares (lib/admin/plugin-media-features.ts).

import type { InstalledPlugin, Permission } from '../plugin-types';
import { pluginHasPermission } from './permissions';

/** Each feature permission and the Permissions Policy feature it puts in the frame's `allow`. */
export const FRAME_FEATURE_PERMISSIONS = {
  'media:microphone': 'microphone',
  'media:camera': 'camera',
  'media:screen': 'display-capture',
  'ui:fullscreen': 'fullscreen',
} as const satisfies Partial<Record<Permission, string>>;

export type FrameFeaturePermission = keyof typeof FRAME_FEATURE_PERMISSIONS;

/** The features the page's own header turns off unless a plugin needs them. */
export type MediaFeature = 'microphone' | 'camera';

/** Permissions on the user's own devices: privileged tier only, and asked of the user. */
export const MEDIA_PERMISSIONS: readonly FrameFeaturePermission[] = ['media:microphone', 'media:camera', 'media:screen'];

/** Permissions only a privileged plugin may hold. */
export const PRIVILEGED_ONLY_PERMISSIONS: readonly string[] = ['keystore', ...MEDIA_PERMISSIONS];

/** Media features (as the header names them) a list of declared permissions asks for. */
export function mediaFeaturesOf(permissions: readonly unknown[]): MediaFeature[] {
  const out: MediaFeature[] = [];
  if (permissions.includes('media:microphone')) out.push('microphone');
  if (permissions.includes('media:camera')) out.push('camera');
  return out;
}

/**
 * The `allow` attribute of one of the plugin's frames. Copy buttons always
 * work (writing only). A privileged frame on the plugin origin is cross-origin
 * to the page, so WebAuthn (unlocking a key with a passkey) has to be passed
 * down by name; on the webmail's own origin the frame has it anyway. Then
 * each feature the plugin was granted, media ones only for a privileged frame.
 */
export function pluginFrameAllow(
  plugin: InstalledPlugin,
  { privileged, separateOrigin }: { privileged: boolean; separateOrigin: boolean },
): string {
  const features: string[] = ['clipboard-write'];
  if (separateOrigin) features.push('publickey-credentials-get', 'publickey-credentials-create');
  for (const [permission, feature] of Object.entries(FRAME_FEATURE_PERMISSIONS) as [FrameFeaturePermission, string][]) {
    if (!privileged && MEDIA_PERMISSIONS.includes(permission)) continue;
    if (pluginHasPermission(plugin, permission)) features.push(feature);
  }
  return features.join('; ');
}
