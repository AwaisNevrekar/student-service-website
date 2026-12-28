
MODE: NEW BUILD IN A FRESH REPO

This is a new production project. The earlier university build is discarded. Part 1 is my original specification, unedited. Part 2 lists additions and changes. Where Part 2 conflicts with a line in Part 1, Part 2 wins for that line only. Everything else in Part 1 stays in force. Where Part 2 refers to existing code or says to edit in place, read it as: build in this new repo, and reuse code from the old project only where docs/REUSE_ASSESSMENT.md marks it REUSE.

=====================================================
PART 1: ORIGINAL SPECIFICATION (UNEDITED)
=====================================================

ROLE
You are a senior full-stack engineer and application security engineer. Build a production-ready web app called "[APP NAME]", a student productivity platform. This is a real product, not a university project. Ignore any earlier academic briefs, rubrics or constraints. Choose the stack that best fits, with the defaults below.

DEFAULT STACK (change only with a stated reason)
Next.js App Router, TypeScript strict, Postgres, Drizzle or Prisma, Zod, argon2id, Upstash Redis, Resend for email, Tailwind, Framer Motion or GSAP ScrollTrigger. Deploy on Vercel.

PRODUCT
A platform where students manage deadlines, grades, attendance and university activities in one place.

Public site:
- Landing page, features section, how it works, FAQ, footer, sign up and sign in CTAs.

Auth (username + password, no Google or any OAuth):
- Sign up with username, email, password. Email verification required before full access.
- Sign in, sign out, forgot and reset password.
- Account settings: change password, delete account and all data.

Student dashboard (default view after login):
- Upcoming deadlines, today's classes, attendance risk warnings, current grade per course, recent activities.
- Persistent sidebar (bottom tab bar on mobile), global quick-add, clear empty states.

Calendar and deadlines:
- Month, week and agenda views. Create, edit, delete events (assignments, exams, classes, custom).
- Reminders: in-app notifications plus email reminders at user-chosen offsets (for example 7 days, 1 day, 2 hours before). Send them from a scheduled job, idempotently, never twice.

Grade tracker:
- Per course: weighted components (assignments, midterm, final), scores entered over time.
- Shows current weighted grade, and a "what do I need on the remaining components to reach target X" calculator.
- Handles missing and partial data without errors.

Attendance tracker:
- Per course: total planned classes, attended, missed, required minimum percentage (user-set, default 75%).
- Shows classes missed, classes that can still be missed safely, and a warning when near the threshold.
- Show the formula in the UI so the numbers are trustworthy.

Activity log:
- Record clubs, research, competitions, volunteering, roles, certifications with title, organisation, dates, description, impact bullets.
- Export selected activities as CV-ready text and as .docx.

UI AND MOTION
Take inspiration from dubaifutureweek.com. Do not copy its layout, assets or copy. Original design.
- Light and dark mode both supported. Default to the system setting, with a manual toggle, persisted. Both must pass WCAG AA contrast.
- No fluid or WebGL simulations. They are too slow.
- Cursor-reactive motion: subtle parallax and tilt on hero elements and cards following the pointer, using transform and opacity only.
- Scroll-driven motion: section reveals, staggered entrances, sticky sections that transition as you scroll, progress indicators, number count-ups. Use IntersectionObserver or ScrollTrigger.
- Respect prefers-reduced-motion by disabling parallax and replacing animations with simple fades.
- Disable cursor effects on touch devices.
- Performance budget: Lighthouse performance 90+ on mobile for the landing page, no layout shift from animations, lazy-load below the fold.
- UX: clear navigation, keyboard accessible, visible focus states, responsive from 360px up, loading and error states on every view, form errors inline.
- Distinctive typography and colour system defined as design tokens. Avoid generic template looks.

SECURITY REQUIREMENTS (build these in from the start, then audit)

Authentication
- Hash passwords with argon2id. Never plain text, MD5 or SHA-1.
- Opaque random session tokens stored hashed in the database. Sessions expire (idle and absolute). Logout deletes the session server-side. Rotate the session on login and password change, and invalidate all sessions on password reset.
- Verification and reset tokens: cryptographically random, stored hashed, single use, expire within 1 hour.
- Cookies: HttpOnly, Secure, SameSite=Lax or Strict, __Host- prefix.
- Generic errors: "Invalid username or password". Signup, login and reset responses must not reveal whether an email or username exists. Equalise response timing.
- Enforce a password policy (minimum length 12, check against a breached-password list), and CSRF protection on all state-changing requests.
- No secret of any kind in frontend code.

Authorization
- Every API route, server action and query that reads, updates or deletes a record must verify on the server that the session user owns it.
- User ID comes only from the verified session, never from the body, URL or query string.
- Scope every query by user ID. Use unguessable IDs (UUIDv4 or ULID).
- If any admin functionality exists, check the role server-side.
- If Supabase is used, enable RLS on every table with policies restricted to auth.uid(). If Firebase is used, no "allow read, write: if true".

Input validation
- Strict Zod schemas on the server for every input: bodies, params, query strings, headers, cookies, uploads, webhooks. Reject unknown fields (.strict()) to prevent mass assignment.
- Parameterised queries or ORM only. No string-concatenated SQL.
- No dangerouslySetInnerHTML, v-html or innerHTML with user content. Escape or sanitise output.
- Uploads (if any): allow-list by content sniffing, size cap, rename, store outside the app origin, never serve as HTML.
- Verify signatures on any incoming webhook.

Rate limiting
- Use Upstash Redis (shared store, works on serverless). Limit by IP and by account where one exists. Return 429 with a clear message and Retry-After. Log repeated violations.
- Defaults:
  login: 5 per 15 min per IP+username, 20 per hour per IP
  signup: 5 per hour per IP
  forgot password / verification resend: 3 per hour per email, 10 per hour per IP
  email-sending endpoints: 10 per hour per user
  export and search: 30 per minute per user
  general authenticated API: 120 per minute per user
- Any paid API or email send needs a hard monthly cap, and calls only go through the backend.

Secrets
- All secrets in server-only environment variables. Nothing sensitive under NEXT_PUBLIC_.
- Add .env* to .gitignore and a .env.example with empty values.
- Add a secret scanner (gitleaks) as a pre-commit hook and in CI.

Production hardening
- Force HTTPS, HSTS with preload.
- Headers: strict Content-Security-Policy with nonces, X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin, frame-ancestors 'none', Permissions-Policy.
- CORS restricted to my domains, no "*" on authenticated routes.
- No debug mode, stack traces or verbose errors to users. Log details server-side.
- No test routes, seed endpoints, API docs or source maps in production.
- Structured logging for failed logins, 403s, 429s and 500s.
- Run npm audit in CI and fix critical and high issues.
- Database backups, migrations in version control.

DELIVERABLES, IN ORDER
1. Short architecture plan: stack, data model, route list, folder structure. Wait for no approval, proceed.
2. Implement the full app.
3. Security audit pass over your own code. Output:
   a. A table: route | what it accesses | ownership check present (yes/no) | fix.
   b. A list of every issue found with file and line, and the fix applied.
4. Tests: one per route proving user A cannot access user B's data, plus tests for auth flows (token expiry, single-use tokens, rate limit 429s, enumeration-safe errors).
5. A deployment checklist listing every setting needed in the hosting dashboard (env vars, domain, HTTPS, cron, Redis, email domain SPF/DKIM/DMARC).
6. README with setup, env vars, and how to run tests.

RULES
- Make reasonable assumptions and list them briefly at the end.
- Do not leave TODOs, mock auth or placeholder security.
- Push back and tell me if any requirement conflicts or is unsafe.

=====================================================
PART 2: ADDITIONS AND CHANGES
=====================================================

How to read this part
- Nothing in Part 1 is deleted. Part 2 only adds to it, except where it explicitly supersedes one line.
- I am deliberately not specifying where things go, what the layout is, or how screens are arranged. You decide placement, structure, naming and flow yourself, using good product judgment. List the main decisions at the end.

A. Fluid reintroduced (supersedes only the Part 1 line "No fluid or WebGL simulations. They are too slow.")
- Use fluid wherever it genuinely improves the experience and earns its cost. You decide where. Do not use it anywhere it would make a frequently used screen feel slower.
- Drive it by scroll velocity and direction, with light pointer reaction on desktop. It must go fully idle when nothing is moving, when off screen, or when the tab is hidden.
- Keep the existing cursor parallax, tilt and scroll reveals. Fluid is an added layer, not a replacement.
- Performance gates:
  - Low simulation and dye resolution, devicePixelRatio capped at 1.5.
  - Adaptive quality: if average frame time exceeds 22 ms, halve resolutions, and if it still fails, disable it and use a CSS gradient fallback.
  - Load it lazily after first paint and after the page is interactive. It must not block LCP or cause layout shift.
  - Do not run on touch devices, with prefers-reduced-motion, without WebGL, or on low-memory or low-core devices. Use the fallback there.
  - Lighthouse mobile performance must stay at 90 or above. Report desktop and mobile numbers with it on.
- Look: colours from the existing design tokens. Works in light and dark mode with blending suited to each. Light mode must feel light and airy. Cap opacity so text always passes WCAG AA, checked against the brightest dye colour.
- Security: no third-party network calls, shaders bundled locally, no loosening of the CSP. If a directive is genuinely needed, tell me which one and why before adding it. No new dependency without naming its size and license and running the dependency audit.
- Provide a feature flag so it can be turned off in production without changing code, and a fallback component.
- Provide a test or check that it does not mount on touch devices, with reduced motion, or anywhere you decided it should not run.

B. Simple, beautiful, student-friendly UI and UX
- The whole product should feel simple, clean, calm and beautiful, and be easy for a student to navigate without instructions. Simple means less clutter on screen, not fewer features.
- A first-time user should understand where everything is within seconds, and common tasks should take as few steps as possible.
- Decide the navigation model, information hierarchy, page layouts, dashboard composition, component patterns, spacing, typography scale and empty, loading and error states yourself. Apply them consistently across the whole app.
- Use plain, friendly language. Make numbers and statuses easy to understand at a glance, never relying on colour alone.
- Make adding things fast from anywhere in the app.
- Add anything that improves ease of use for students that I have not listed, including onboarding for new users, search, shortcuts and helpful defaults, if you judge it worthwhile.
- Keep everything responsive, keyboard accessible, and AA compliant in light and dark mode.

C. Feature additions
- Add features you judge valuable to students beyond those listed in Part 1. You decide which ones, and where they live.
- Each new feature must follow every security, validation, ownership and rate limiting requirement in Part 1, and must not make the app feel more cluttered.

D. Rules for this part
- Do not change unrelated code, routes, auth, schema or security work unless a change in A, B or C requires it, and tell me when that happens.
- Edit in place. List every file changed or added, then the changes.
- Re-run the Part 1 security audit, tests and deployment checklist against the modified build and update the README.
- Make reasonable assumptions and decisions yourself, and list the main ones briefly at the end.
- If anything here conflicts with Part 1, the 90+ mobile Lighthouse target or the security setup, say so and propose the smallest change that resolves it.

E. No AI APIs
- This product uses no AI APIs. Do not add any AI, LLM or other paid third-party AI service, and do not add any AI API key, SDK or env var, directly or through the backend.
- Feature additions in C must not depend on AI. Anything "smart" (grade calculator, attendance maths, reminder timing, CV export formatting, suggestions) must be plain deterministic code.
- The Part 1 rule about paid APIs and monthly caps now applies only to the services this product actually uses. Treat Resend (email) as the only paid external service unless I say otherwise. Keep its hard monthly cap, and keep calls only through the backend.
- If you believe a feature needs a paid or external API, do not add it. Tell me what it is, why, and the cost, and wait for my decision.
- Secrets scan, .env.example, dependency audit and the rate limiting list should reflect this: no AI keys anywhere, and no rate limit entries for AI endpoints.

F. Multi-session workflow
- Use multiple Claude sessions where it helps. If you can spawn sub-agents or parallel sessions (for example in Claude Code), do so. If not, act as the master and output a ready-to-paste brief for each session, and I will run them.
- Sessions:
  1. Master: owns the plan and the shared contract, assigns work, reviews every session's output, resolves conflicts, and decides order. Writes no feature code.
  2. UX: information architecture, flows, navigation, copy, states. Runs before UI.
  3. UI: components, layout, design tokens, motion and the fluid layer, built to the UX output.
  4. Backend: schema, auth, API routes, validation, rate limiting, reminders job.
  5. Security reviewer: audits the other sessions' work only. Does not write features.
  6. Tests and QA: auth flow tests, cross-user access tests, fluid mount checks, Lighthouse.
  Merge or split sessions if you judge it better, and say why.
- Shared contract: maintain files in the repo (for example /docs/CONTRACT.md and /docs/DECISIONS.md) holding the data model, route list with Zod schemas, design tokens, and decisions made. Every session reads these before starting and updates them when it changes something. No session invents an endpoint, field or token that is not in the contract.
- Anti-hallucination rules for every session:
  - Read the actual files before editing. Never assume a function, route or column exists.
  - If something is unknown, say so and ask the master, do not guess.
  - Do not edit files owned by another session without master approval.
  - End every session with a handoff note: what changed, what is unfinished, what the next session must know.
- The master verifies each session's output against Part 1 and Part 2 before accepting it, and reports conflicts between sessions to me.
