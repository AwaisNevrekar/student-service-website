import { issueCsrfToken } from "@/lib/http/csrf";
import { reply, route } from "@/lib/http/route";

/**
 * No limit: it reads nothing and costs one HMAC. A limit by address would let one person stop every save on a
 * shared network.
 */
export const GET = route({ auth: "none", limit: "none" }, ({ request }) => {
  const { token, cookie } = issueCsrfToken(request);
  return reply({ token }, { cookies: cookie ? [cookie] : [] });
});
