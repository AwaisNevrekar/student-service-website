import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/** Read per request: the build has no environment, so it cannot know the address of the site. */
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${env().APP_ORIGIN}/sitemap.xml`,
  };
}
