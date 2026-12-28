import { issueCsrfToken } from "@/lib/http/csrf";
import { reply, route } from "@/lib/http/route";

export const GET = route({ auth: "none", limit: "anon" }, ({ request }) => {
  const { token, cookie } = issueCsrfToken(request);
  return reply({ token }, { cookies: cookie ? [cookie] : [] });
});
