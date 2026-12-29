# Deployment checklist

Everything to set before students use the site. Work from top to bottom. Vercel's own pages were read on 28 December 2026;
Resend, Upstash and the database company may name their buttons differently.

## 1. Decide first

- [ ] **App name and domain.** The name is one constant, `lib/brand.ts`.
- [ ] **Vercel plan.** The free plan (Hobby) is for personal, non-commercial use. Reminders run every 15 minutes there and may
      start up to 15 minutes late. On a paid plan change `*/15` to `*/5` in `vercel.json` and the answer about reminders on the landing page.
- [ ] **Monthly email cap.** The app stops at this number by itself. Reminders stop at 80% of it, so confirmation and
      password emails keep working.
- [ ] **Privacy page.** Fill in what `docs/ux/LANDING.md` lists under "Note to the owner", and have it checked by someone
      qualified for the law that applies to you. The same goes for terms of service and a minimum age.

## 2. Database (Postgres 17)

- [ ] Create a production database in a region close to the students and to the Vercel functions.
- [ ] Use a role that owns only this database, not the provider's administrator.
- [ ] Turn on automatic backups with point-in-time recovery. Restore one into a separate database once, to know that it works.
      Then write on the privacy page how long backups are kept.
- [ ] Apply the migrations from your computer, with the **direct** address (not the pooled one), before the first deployment
      and before every deployment that adds a file in `db/migrations/`:

```powershell
$env:DATABASE_URL = Read-Host "Direct database address"; npm run db:migrate; Remove-Item Env:DATABASE_URL
```

- [ ] Give the app's role time limits, so that one slow request cannot hold up the others. Run this once in the provider's SQL
      window, with the name of your role:

```sql
ALTER ROLE app_role SET lock_timeout = '3s';
ALTER ROLE app_role SET statement_timeout = '15s';
ALTER ROLE app_role SET idle_in_transaction_session_timeout = '15s';
```

- [ ] `DATABASE_URL` in Vercel is the **pooled** address and ends with `sslmode=require` or stricter. The app refuses to start without it.

## 3. Redis (Upstash)

- [ ] Create a database in the same region, with TLS on.
- [ ] Copy the REST address and the REST token (not the read-only one). If Redis is down, sign-in pages refuse and signed-in pages carry on.

## 4. Email (Resend)

- [ ] Add the sending domain, best a subdomain such as `mail.example.com`.
- [ ] Add the DNS records Resend shows: **SPF** (TXT and MX on the return address) and **DKIM** (TXT). Wait until it says verified.
- [ ] Add **DMARC** yourself: a TXT record on `_dmarc.example.com` with `v=DMARC1; p=none; rua=mailto:you@example.com`. Read the
      reports for two weeks, then change `p=none` to `p=quarantine` and later `p=reject`.
- [ ] Create an API key that can only send, and only for this domain.
- [ ] Turn off open and click tracking for the domain. The privacy page promises no tracking, and click tracking would
      also send the links in our emails through another address.
- [ ] Check the plan's limits. The reminder job sends one email a second, so other emails have room.

## 5. Vercel

- [ ] Import the GitHub repository. Framework: Next.js. Node.js 24. No change to the build command.
- [ ] Functions region: the same as the database.
- [ ] Environment variables, for **Production only**, marked as sensitive. Do not give them to Preview: a preview would then
      work on the real students' data.

| Name | Value |
|---|---|
| `APP_ORIGIN` | `https://` and the domain, with no slash at the end |
| `DATABASE_URL` | From section 2, pooled |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | From section 3 |
| `RESEND_API_KEY` | From section 4 |
| `EMAIL_FROM` | `Name <hello@mail.example.com>`, on the verified domain |
| `EMAIL_MONTHLY_CAP` | A whole number, no more than your Resend plan allows |
| `CSRF_SECRET`, `CRON_SECRET` | Two different random values, made with the command below, once for each |

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

- [ ] Do not set `RESEND_API_URL`. The default is right.
- [ ] **Domain:** add it, set the DNS records Vercel shows, and send `www` to the main address (or the other way round). `APP_ORIGIN`
      must be the one that stays: from any other address every form is refused.
- [ ] **HTTPS:** automatic. The app sends HSTS with `includeSubDomains; preload`. Make sure every subdomain works with HTTPS, then submit the
      domain at <https://hstspreload.org>. That is slow to undo, so do it last.
- [ ] **Schedule:** after the first deployment, open Observability, then Schedules. `reminders` must be there and active. Press
      Run Schedule once: it must answer 200. A 401 means that `CRON_SECRET` is missing or was changed without a new deployment.
- [ ] **Firewall:** add a rule that limits each address to a few hundred requests a minute on every path except those that start with `/_next/static/`. The app limits sign-in, emails and signed-in
      students by itself, but requests that it refuses still cost a little.
- [ ] **Stay on Vercel, or check this first:** the app takes the visitor's address from the first `x-forwarded-for` entry, which Vercel
      overwrites. On a host that does not, anyone can pick an address and pass the limits.
- [ ] Turn on Deployment Protection for previews.
- [ ] Turn on two-step sign-in for the Vercel, GitHub, Resend, Upstash, database and domain accounts.

## 6. GitHub

- [ ] The `CI` check is green on `main`.
- [ ] Protect `main`: changes need a green `check`.
- [ ] Turn on secret scanning with push protection, and Dependabot alerts.

## 7. Try it on the real address

- [ ] Sign up with a real address. The confirmation email arrives, not in spam. In its headers SPF, DKIM and DMARC say `pass`.
- [ ] Confirm, sign out, sign in, reset the password, delete the account.
- [ ] Add an exam for tomorrow with a reminder in the next minutes. One notification and one email arrive, and no second one an hour later.
- [ ] Sign in wrongly six times: the sixth answer says to wait.
- [ ] `https://<domain>/api/cron/reminders` in a browser answers 401.
- [ ] Look at the headers with <https://securityheaders.com>, and at the certificate with <https://www.ssllabs.com/ssltest/>.
- [ ] Open the site on a real iPhone and a real Android phone, in both themes.

## 8. Keep watching

Logs are one line of JSON per event, without emails or passwords.

| Event | What to do |
|---|---|
| `reminders_missed`, `reminder_emails_expired`, `cleanup_failed` | The job did not run, or a part of it fails. Look at the schedule's history |
| `mail_refused`, `reminder_email_failed` | Look at the reason: key, domain or address |
| `mail_cap_warning`, `mail_cap_reached` | Look at who gets so many emails, then raise `EMAIL_MONTHLY_CAP` and, if needed, the Resend plan. If the sign-up share is used up while few accounts are new, someone is abusing the sign-up form |
| `client_address_not_trusted` | Not on Vercel: read the point about `x-forwarded-for` in section 5 |
| `login_failed`, `rate_limited`, `forbidden` in large numbers | Someone may be trying passwords. Block the address in Vercel's firewall |

Log drains or alerts are a setting in Vercel and depend on the plan. If a secret leaks: make a new one, change it in Vercel, deploy again.
A new `CSRF_SECRET` only makes open pages ask for a refresh; nobody is signed out.
