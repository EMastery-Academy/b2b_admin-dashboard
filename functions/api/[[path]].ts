import { handleApi, type ProxyEnv } from "../_lib/proxy.ts";

/** Every `/api/*` call goes through the shared proxy (see functions/_lib/proxy.ts). */
export const onRequest = ({ request, env }: { request: Request; env: ProxyEnv }): Promise<Response> => handleApi(request, env);
