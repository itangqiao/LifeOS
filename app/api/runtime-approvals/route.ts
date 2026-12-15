import { json, localJsonRoute } from '@/src/server/http/local-json';
import { readApprovalSnapshot } from '@/src/supervisor/approval-query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = localJsonRoute(
  'GET',
  async () => json(await readApprovalSnapshot()),
  (error) => {
    console.error('Approval query failed', error);
    return json({ error: '审批记录暂不可读取，请检查本机审批目录。' }, 503);
  },
);
