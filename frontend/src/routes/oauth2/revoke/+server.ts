import { proxyApi } from '#lib/server/remote/proxy.ts';
import type { RequestHandler } from './$types';
export const POST: RequestHandler = (event) => proxyApi(event);
