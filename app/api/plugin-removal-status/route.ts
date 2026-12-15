import { localJsonRoute, json } from '@/src/server/http/local-json';
import { localCatalogRemoval } from '@/src/supervisor/catalog-removal-coordinator';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = localJsonRoute(
  'GET',
  async () => {
    const observed = await localCatalogRemoval().status();
    // The local CLI alone exposes the recovery token. Web only displays
    // advisory progress, never a token, raw journal, root path or write action.
    const { state, outerLocked, journalLocked, advisory } = observed;
    if (state === 'pending' && 'steps' in observed)
      return json({
        state,
        outerLocked,
        journalLocked,
        advisory,
        operationId: observed.operationId,
        target: observed.target,
        checkpointed: observed.checkpointed,
        total: observed.total,
        steps: observed.steps,
        data: observed.data,
      });
    return json({ state, outerLocked, journalLocked, advisory });
  },
  (e) => {
    return json({ error: '事务状态暂不可读取，请在本机核查日志与遗留锁。' }, 503);
  },
);
