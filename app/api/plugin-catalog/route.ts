import { localJsonRoute, json } from '@/src/server/http/local-json';
import { readUnifiedCatalog } from '@/src/supervisor/unified-catalog';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = localJsonRoute(
  'GET',
  async () => {
    return json(await readUnifiedCatalog());
  },
  (e) => {
    console.error('Unified plugin catalog failed', e);
    return json({ error: '插件目录暂不可读取，请核查注册表、依赖关系或遗留锁。' }, 503);
  },
);
