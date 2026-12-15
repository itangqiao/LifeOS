import { localJsonRoute, json, readLocalJson } from '@/src/server/http/local-json';
import { resolve } from 'node:path';
import {
  readDelivery,
  saveDelivery,
  fetchDeliveryGithub,
  DeliveryInvalid,
  DeliveryConflict,
} from '@/src/supervisor/plugin-delivery';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const root = () => resolve(process.env.LIFEOS_PLUGIN_HOME ?? '.lifeos/plugin-store');
function fail(e: unknown) {
  if (e instanceof DeliveryInvalid) return json({ error: e.message }, 400);
  if (e instanceof DeliveryConflict) return json({ error: e.message }, 409);
  return json({ error: '交付数据暂不可用，请检查本机记录或 GitHub 连通性。' }, 503);
}
export const GET = localJsonRoute(
  'GET',
  async (req) => {
    const p = req.nextUrl.searchParams;
    if (!p.size) return json(await readDelivery(root()));
    const pr = p.get('pr');
    if (p.size !== 1 || !pr || !/^\d{1,7}$/.test(pr)) throw new DeliveryInvalid('需要准确 PR 编号');
    return json(await fetchDeliveryGithub(Number(pr)));
  },
  fail,
);
export const POST = localJsonRoute(
  'POST',
  async (req) => {
    if (req.nextUrl.searchParams.size) throw new DeliveryInvalid('参数无效');
    return json(await saveDelivery(root(), await readLocalJson(req, 16384)));
  },
  fail,
);
