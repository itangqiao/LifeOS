import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import type { NextRequest } from 'next/server';
import { json as response, localJsonRoute, readLocalJson } from './local-json';
import { repairDecision } from '@/src/server/http/builtin-ui-repair';
import {
  BuiltinUiRepairConflict,
  FilesystemSupervisor,
  ReadingLifecycleConflict,
  ReadingRuntimeUnavailable,
} from '@/src/supervisor/filesystem';
import { decodePackage, LIMITS } from '@/packages/plugin-sdk/src/package';
import {
  RequestError,
  readBoundedBody,
  parseDecision,
  parseActivation,
} from '@/src/supervisor/web-policy';
import { checkStaticHealth, storeIdentity } from '@/src/supervisor/service-health';
import { webdeckControl } from '@/src/supervisor/webdeck-control';
import { webdeckEnabled } from '@/src/modules/webdeck-entry';
import { applyBuiltin, builtinCatalog, previewBuiltin } from '@/src/supervisor/builtin-catalog';
const pluginHome = () => process.env.LIFEOS_PLUGIN_HOME ?? resolve('.lifeos/plugin-store');
const manager = () => new FilesystemSupervisor(pluginHome(), undefined, undefined, 500);
function failure(e: unknown) {
  if (e instanceof ReadingLifecycleConflict || e instanceof ReadingRuntimeUnavailable)
    return response({ error: e.message }, 409);
  // Only expose expected domain errors; filesystem details stay in the server log.
  const message = e instanceof Error ? e.message : '';
  if (
    /^(plugin already installed|plugin not installed|missing parent:|missing dependency:|dependent plugins block uninstall:|stale uninstall plan;|retained data requires compatible|unsupported runtime, capability|static HTML entrypoint required|store locked;|second confirmation required|stale activation state;|inactive dependencies:|plugin inactive|plugin has no static page|WebDeck upgrade )/.test(
      message,
    )
  )
    return response({ error: message }, 409);
  console.error('Plugin management error', e);
  return response({ error: '插件操作失败：请检查安装包、事务状态和服务日志。' }, 400);
}
async function repairResponse(req: NextRequest) {
  const input = await repairDecision(req);
  if (!input) return null;
  const { id, activationRevision } = input;
  try {
    if (req.method === 'GET')
      return response({ repairable: await manager().canRepairBuiltinUi(id, activationRevision) });
    const { repaired } = await manager().repairBuiltinUi(id, activationRevision);
    return response({ repaired });
  } catch (error) {
    if (error instanceof BuiltinUiRepairConflict) return response({ error: error.message }, 409);
    if (error instanceof Error && error.message.startsWith('store locked;'))
      return response({ error: '插件状态正在更新，请刷新后重试。' }, 409);
    return response({ error: '修复服务暂不可用，请稍后重试。' }, 503);
  }
}
export const getPlugins = localJsonRoute(
  'GET',
  async (req) => {
    const repair = await repairResponse(req);
    if (repair) return repair;
    if (req.nextUrl.searchParams.get('health') === 'static')
      return response(await checkStaticHealth(await storeIdentity(pluginHome())));
    if (req.nextUrl.searchParams.get('health') === 'webdeck')
      return response(await webdeckControl());
    const builtin = req.nextUrl.searchParams.get('builtin');
    if (builtin === 'catalog') return response(await builtinCatalog(manager()));
    if (builtin !== null) return response(await previewBuiltin(manager(), builtin));
    const id = req.nextUrl.searchParams.get('plan');
    if (id !== null) {
      if (id.length > 96) throw new RequestError(400, '插件 ID 无效');
      return response(await manager().plan(id));
    }
    const view = req.nextUrl.searchParams.get('view');
    if (view !== null) {
      if (view.length > 96) throw new RequestError(400, '插件 ID 无效');
      return response(await manager().preview(view));
    }
    return response(await manager().status());
  },
  failure,
);
export const postPlugins = localJsonRoute(
  'POST',
  async (req) => {
    const repair = await repairResponse(req);
    if (repair) return repair;
    const action = req.nextUrl.searchParams.get('action');
    if (action === 'inspect' || action === 'install') {
      return handlePackage(req, action);
    }
    if (action === 'webdeck-start' || action === 'webdeck-stop') {
      return handleWebdeck(req, action);
    }
    if (
      action === 'builtin-install' ||
      action === 'builtin-upgrade' ||
      action === 'builtin-rollback'
    ) {
      const input = await readLocalJson(req, 1024);
      return response(
        await applyBuiltin(manager(), action, input),
        action === 'builtin-install' ? 201 : 200,
      );
    }
    if (action === 'activate') {
      const { id, enabled, token } = parseActivation(
        await readBoundedBody(req, 16 * 1024, 'application/json'),
      );
      return response(await manager().setEnabled(id, enabled, token));
    }
    if (action === 'uninstall') {
      const { id, ...decision } = parseDecision(
        await readBoundedBody(req, 16 * 1024, 'application/json'),
      );
      return response(await manager().uninstall(id, decision));
    }
    throw new RequestError(400, '未知插件操作');
  },
  failure,
);

async function handlePackage(req: NextRequest, action: 'inspect' | 'install') {
  const bytes = await readBoundedBody(req, LIMITS.documentBytes, 'application/octet-stream');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (action === 'inspect') {
    const p = decodePackage(bytes);
    return response({
      manifest: p.manifest,
      files: p.files.length,
      bytes: p.files.reduce((n, f) => n + f.bytes, 0),
      sha256,
    });
  }
  if (req.headers.get('x-lifeos-package-sha256') !== sha256)
    throw new RequestError(409, '安装包与预览不一致，请重新检查');
  return response(await manager().install(bytes), 201);
}

async function handleWebdeck(req: NextRequest, action: 'webdeck-start' | 'webdeck-stop') {
  const v = await readLocalJson(req, 1024);
  if (
    !v ||
    typeof v !== 'object' ||
    Array.isArray(v) ||
    Object.keys(v).length !== 1 ||
    !('id' in v) ||
    v.id !== 'webdeck.bookmarks'
  )
    throw new RequestError(400, '服务操作参数无效');
  if (action === 'webdeck-start' && !webdeckEnabled(await manager().status()))
    throw new RequestError(409, '请先安装并启用网页收藏');
  const result = await webdeckControl(action === 'webdeck-start' ? 'start' : 'stop');
  if (['unmanaged', 'configuration-required', 'unavailable'].includes(result.state))
    return response({ error: '服务托管未就绪，请检查运行配置' }, 409);
  return response(result);
}
