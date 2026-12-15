import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { packDirectory, type PluginPackage } from '../../packages/plugin-sdk/src/package.ts';
import { WEBDECK_ID } from '../modules/webdeck-entry.ts';
import type { ActivationSnapshot } from './filesystem.ts';
import { RequestError } from './web-policy.ts';

// Only this fixed, stateless marker is versioned. It is not the running service.
async function readRegistration() {
  const pkg = await packDirectory(resolve('plugins/webdeck/host-package'));
  const m = pkg.manifest;
  if (m.id !== WEBDECK_ID || m.version !== '0.1.1' || m.kind !== 'native' || m.parent ||
      m.dependencies.length || m.capabilities.length || m.resources.length ||
      Object.keys(m.entrypoints).length !== 1 || m.entrypoints.ui !== 'dist/index.html' ||
      pkg.files.length !== 1 || pkg.files[0].path !== m.entrypoints.ui) {
    throw new RequestError(409, '内置插件清单与可信入口契约不符');
  }
  return pkg;
}

function image(pkg: PluginPackage, rollback: boolean) {
  const manifest = rollback ? {...pkg.manifest, version: '0.1.0'} : pkg.manifest;
  const bytes = Buffer.from(JSON.stringify({...pkg, manifest}));
  return {bytes, sha256: createHash('sha256').update(bytes).digest('hex')};
}

export async function previewWebdeck(snapshot: ActivationSnapshot) {
  const pkg = await readRegistration();
  const installedVersion = snapshot.plugins.find(m => m.id === WEBDECK_ID)?.version ?? null;
  const canRollback = installedVersion === pkg.manifest.version;
  // Both previews describe the same bytes. A write still reopens the package.
  return {
    id: WEBDECK_ID, availableVersion: pkg.manifest.version, installedVersion,
    canUpgrade: installedVersion === '0.1.0', canRollback,
    rollbackSha256: canRollback ? image(pkg, true).sha256 : null,
    token: snapshot.token, sha256: image(pkg, false).sha256,
  };
}

export async function verifiedWebdeck(sha256: string, rollback = false) {
  const pkg = image(await readRegistration(), rollback);
  if (pkg.sha256 !== sha256) throw new RequestError(409, '内置包已变化，请刷新');
  return pkg.bytes;
}
