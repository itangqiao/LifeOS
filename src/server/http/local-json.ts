import type { NextRequest } from 'next/server';
import { checkLocalRequest, readBoundedBody, RequestError } from '../../supervisor/web-policy.ts';

export function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export async function readLocalJson(request: Request, limit: number): Promise<unknown> {
  const bytes = await readBoundedBody(request, limit, 'application/json');
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new RequestError(400, 'JSON 无效');
  }
}

export function localJsonRoute(
  method: 'GET' | 'POST',
  handle: (request: NextRequest) => Promise<Response>,
  onError: (error: unknown) => Response,
) {
  return async (request: NextRequest) => {
    try {
      checkLocalRequest(request.headers, method === 'POST');
      return await handle(request);
    } catch (error) {
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      return onError(error);
    }
  };
}
