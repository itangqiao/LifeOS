import { json, localJsonRoute } from '@/src/server/http/local-json';
import { readManagedSnapshot } from '@/src/supervisor/managed-query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = localJsonRoute(
  'GET',
  async () => json(await readManagedSnapshot()),
  (error) => {
    console.error('Managed query failed', error);
    return json({ error: '动态工具记录暂不可读取' }, 503);
  },
);
