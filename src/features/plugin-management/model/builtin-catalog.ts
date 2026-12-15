import { builtinApps, businessAppRecipes } from '../../../modules/plugin-apps.ts';
import type { ActivationSnapshot } from '../../../supervisor/filesystem.ts';

export type BuiltinPlan = {id:string; token:string; sha256:string};
type Preview = BuiltinPlan & {
  installedVersion:string|null;
  availableVersion:string;
  canUpgrade:boolean;
  canRollback:boolean;
  rollbackSha256:string|null;
};
export type BuiltinCatalog = {token:string; previews:Preview[]; manualIds:string[]};

const digest = (value:unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const object = (value:unknown): value is Record<string,unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

// The server may deliberately omit a *package* for an optional adapter. Only
// its explicit manual fallback is safe; a missing row is not a fallback.
export function readBuiltinCatalog(value:unknown, snapshot:ActivationSnapshot): BuiltinCatalog|null {
  const {token, plugins} = snapshot;
  if (!object(value) || !digest(token) || value.token !== token || !Array.isArray(value.entries)) return null;
  const rows = value.entries;
  const previews:Preview[] = [];
  for (const app of Object.values(builtinApps)) {
    const matches = rows.filter(row => object(row) && row.id === app.id);
    if (matches.length !== 1) return null;
    const row:Record<string,unknown> = matches[0];
    const installedVersion = plugins.find(m => m.id === app.id)?.version ?? null;
    if (row.installedVersion !== installedVersion) return null;
    if (app.optionalInCatalog && row.mode === 'operator-generated') continue;
    if (row.mode !== 'trusted-local-package' || row.token !== token || !digest(row.sha256) ||
        typeof row.availableVersion !== 'string' || !row.availableVersion) return null;
    const versioned = app.id === builtinApps.webdeck.id && installedVersion !== null;
    const canUpgrade = versioned && row.canUpgrade === true && installedVersion !== row.availableVersion;
    const canRollback = versioned && row.canRollback === true && installedVersion === row.availableVersion;
    const rollbackSha256 = canRollback && digest(row.rollbackSha256) ? row.rollbackSha256 : null;
    if ((row.canUpgrade && !canUpgrade) || (row.canRollback && !rollbackSha256)) return null;
    previews.push({id:app.id, token, sha256:row.sha256, installedVersion,
      availableVersion:row.availableVersion, canUpgrade, canRollback, rollbackSha256});
  }
  const manualIds = businessAppRecipes.filter(({id}) =>
    rows.some(row => object(row) && row.id === id && row.mode === 'operator-generated')
  ).map(({id}) => id);
  return {token, previews, manualIds};
}
