import { z } from "zod";

// Zod builds faster checks with `new Function`, and tries first whether it may. Our Content-Security-Policy forbids it,
// so each page with a form reported a violation. Every schema gets `z` from here, so this runs before the first check.
z.config({ jitless: true });

export { z };
