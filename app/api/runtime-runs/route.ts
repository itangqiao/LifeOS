import { json, localJsonRoute } from '@/src/server/http/local-json';
import { readRunSnapshot } from '@/src/supervisor/run-query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = localJsonRoute(
  'GET',
  async () => json(await readRunSnapshot()),
  (error) => {
    console.error('Run receipt query failed', error);
    return json({ error: '运行记录暂不可读取，请检查本机收据。' }, 503);
  },
);
