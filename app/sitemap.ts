import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/** Read per request: the build has no environment, so it cannot know the address of the site. */
export const dynamic = "force-dynamic";

/** The pages that say something to a person who has no account. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/privacy", "/terms", "/signup"].map((path) => ({ url: `${env().APP_ORIGIN}${path}` }));
}
