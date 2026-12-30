# Deployment checklist

Everything to set before students use the site, on free plans only. The web address is the only thing to pay for. Work from top to
bottom. The companies' own pages were read on 30 December 2026; they may name their buttons differently later.

| What | Company and plan | What the free plan gives |
|---|---|---|
| Website | Vercel, Hobby | 1 million calls and 4 hours of computing a month. **Only without income:** no ads, no sales, no company behind it |
| Database | Supabase, Free, Mumbai | 500 MB, always on. Pauses after a week without use; the reminder job uses it every 15 minutes. **No backups:** see section 8 |
| Limits | Upstash Redis, Free | 500,000 commands a month. A save or a search costs 5 or a few more. When they are used up, nobody can sign in until the next month |
| Email | Resend, Free | 100 emails a day and 3,000 a month, received ones included |

## 1. Web address

- [ ] Buy `duestamp.app`. Look at the price of the second year too. Turn on automatic renewal and two-step sign-in: whoever has the
      address can reset every password.
- [ ] Forward `hello@duestamp.app` to your own inbox. Many sellers of addresses do this for free. Do not receive it at Resend, because
      received emails count towards the 100 a day. Send a test email to it from another address.

## 2. Database (Supabase)

- [ ] Create a project in **South Asia (Mumbai)**. The site runs there too, and the region cannot be changed later.
- [ ] Turn **off** the Data API (Integrations, Data API, Enable Data API). The app does not use it. Every table also has row level
      security without policies, so that visitors read nothing if it is ever turned on. The app needs none of Supabase's API keys: never
      copy or share the `service_role` or secret key, because it can pass that protection.
- [ ] Database settings, SSL configuration: turn on **Enforce SSL**, and download the certificate.
- [ ] In the SQL editor, create a role for the app that is not the administrator. Make the password with the command in section 5:

```sql
create role app_role with login password 'PUT THE PASSWORD HERE';
grant create on database postgres to app_role;
grant usage, create on schema public to app_role;
alter role app_role set lock_timeout = '3s';
alter role app_role set statement_timeout = '15s';
alter role app_role set idle_in_transaction_session_timeout = '15s';
```

- [ ] Press **Connect** and copy two addresses. In both, replace `postgres.` at the start with `app_role.`, fill in the password, and add
      `?sslmode=verify-full` at the end:
      the **transaction pooler** (port 6543) is for the website, the **session pooler** (port 5432) for your computer.
- [ ] On your computer, write a file `.env.live` in the project folder. Git ignores it. Nothing else may have it:

```
DATABASE_URL=the session pooler address, port 5432
DATABASE_CA="the whole certificate, from -----BEGIN CERTIFICATE----- to -----END CERTIFICATE-----"
BACKUP_KEY=a value made with the command in section 5
```

- [ ] Create the tables. Do this again before every deployment that adds a file in `db/migrations/`:

```powershell
npm run live:migrate
```

## 3. Redis (Upstash)

- [ ] Create a database in Mumbai, with TLS on.
- [ ] Copy the REST address and the REST token (not the read-only one). If Redis is down, sign-in pages refuse and signed-in pages carry on.
- [ ] Do not add a payment card: with one, the free database becomes a paid one.

## 4. Email (Resend)

- [ ] Add the sending domain `mail.duestamp.app`.
- [ ] Add the DNS records Resend shows: **SPF** (TXT and MX on the return address) and **DKIM** (TXT). Wait until it says verified.
- [ ] Add **DMARC** yourself: a TXT record on `_dmarc.duestamp.app` with `v=DMARC1; p=none; rua=mailto:hello@duestamp.app`. Read the
      reports for two weeks, then change `p=none` to `p=quarantine` and later `p=reject`.
- [ ] Create an API key that can only send, and only for this domain.
- [ ] Turn off open and click tracking for the domain. The privacy page promises no tracking, and click tracking would
      also send the links in our emails through another address.

The app stops by itself at 100 emails a day and at `EMAIL_MONTHLY_CAP`. New accounts get up to 90 a day, and the rest is kept for students
who forgot their password. More students than that on one day read "Please try again tomorrow". A paid plan needs only two new numbers
in section 5.

## 5. Website (Vercel)

- [ ] Import the GitHub repository. Framework: Next.js. Node.js 24. No change to the build command. The region, Mumbai, is in `vercel.json`.
- [ ] Team settings, **Data Preferences: turn off AI training.** On the free plan it is on until you do.
- [ ] Environment variables, for **Production only**, marked as sensitive. Do not give them to Preview: a preview would then
      work on the real students' data.

| Name | Value |
|---|---|
| `APP_ORIGIN` | `https://duestamp.app`, with no slash at the end |
| `DATABASE_URL` | From section 2, the transaction pooler, port 6543 |
| `DATABASE_CA` | The whole certificate from section 2. Without it the site cannot reach the database |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | From section 3 |
| `RESEND_API_KEY` | From section 4 |
| `EMAIL_FROM` | `Duestamp <hello@mail.duestamp.app>` |
| `EMAIL_MONTHLY_CAP` | `3000` |
| `CSRF_SECRET`, `CRON_SECRET` | Two different random values, made with the command below, once for each |

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

- [ ] Do not set `EMAIL_DAILY_CAP`, `RESEND_API_URL` or `PWNED_PASSWORDS_URL`. The defaults are right.
- [ ] **Domain:** add `duestamp.app`, set the DNS records Vercel shows, and send `www` to it. `APP_ORIGIN`
      must be the one that stays: from any other address every form is refused.
- [ ] **HTTPS:** automatic. The app sends HSTS with `includeSubDomains; preload`. Addresses that end in `.app` open only with HTTPS anyway.
- [ ] **Schedule:** after the first deployment, open Observability, then Schedules. `reminders` must be there and active. Press
      Run Schedule once: it must answer 200. A 401 means that `CRON_SECRET` is missing or was changed without a new deployment.
- [ ] **Firewall:** add a rule that limits each address to a few hundred requests a minute on every path except those that start with
      `/_next/static/`, if your plan has room for one. The app limits sign-in, emails and signed-in students by itself.
- [ ] **Stay on Vercel, or check this first:** the app takes the visitor's address from the first `x-forwarded-for` entry, which Vercel
      overwrites. On a host that does not, anyone can pick an address and pass the limits.
- [ ] Turn on Deployment Protection for previews.
- [ ] Turn on two-step sign-in for the Vercel, GitHub, Resend, Upstash, Supabase and domain accounts.

## 6. GitHub

- [ ] The `CI` check is green on `main`.
- [ ] Protect `main`: changes need a green `check`.
- [ ] Turn on secret scanning with push protection, and Dependabot alerts.

## 7. Before students come

- [ ] Have `/privacy` and `/terms` checked by someone qualified for the law that applies to you. They describe what the app does; they are
      not legal advice. The open points are in `docs/ux/LANDING.md`, "Note to the owner".
- [ ] Sign up with a real address. The confirmation email arrives, not in spam. In its headers SPF, DKIM and DMARC say `pass`.
- [ ] Confirm, sign out, sign in, reset the password, delete the account.
- [ ] Try to sign up with the password `correct horse battery staple`: it is refused because of a data leak. That shows the online check works.
- [ ] Add an exam for tomorrow with a reminder in the next minutes. One notification arrives in the app, and no second one an hour later.
- [ ] Sign in wrongly six times: the sixth answer says to wait.
- [ ] `https://duestamp.app/api/cron/reminders` in a browser answers 401.
- [ ] Look at the headers with <https://securityheaders.com>, and at the certificate with <https://www.ssllabs.com/ssltest/>.
- [ ] Open the site on a real iPhone and a real Android phone, in both themes.
- [ ] On both, download the calendar file, add it to the phone's calendar, and look whether an exam kept its reminders. Google Calendar
      imports files only on a computer. If a common app leaves the reminders out, say so in the text beside the button.
- [ ] Make a backup and restore it once into a new, empty Supabase project, as in section 8. Then delete that project.

## 8. Backups

Supabase's free plan keeps none, so without this a mistake or a closed account means that everything is gone. Once a day, or at
least once a week:

```powershell
npm run backup
```

It saves every student's records into one encrypted file in `backups/`, reads it back to check it, and deletes files older than 30 days,
because the privacy page promises that. If you ever stop making backups, delete the old ones yourself.

- [ ] Keep `BACKUP_KEY` in your password manager too. Without it no backup can be opened, by anyone.
- [ ] Copy the newest file to a second place now and then, and delete it there after 30 days as well.

To bring one back: create a new project as in section 2, put its address into `.env.live`, run `npm run live:migrate`, then:

```powershell
npm run restore -- backups/NAME.backup
```

It refuses a database that already has accounts, and it writes everything or nothing. Afterwards put the new address into Vercel and
deploy again. Everyone has to sign in once more.

## 9. Keep watching

Logs are one line of JSON per event, without emails or passwords. Vercel's free plan keeps them for one hour, so look while a problem is happening.

| Event | What to do |
|---|---|
| `reminders_missed`, `cleanup_failed` | The job did not run, or a part of it fails. Look at the schedule's history |
| `mail_refused` | Look at the reason: key, domain or address |
| `mail_cap_warning`, `mail_cap_reached` | Half or all of the emails of the day or month are gone. If few accounts are new, someone is abusing the sign-up form |
| `leak_check_unavailable` | Have I Been Pwned did not answer. New passwords are accepted with our own check only |
| `rate_limit_unavailable` | Redis is down, or the commands of the month are used up. Look at the usage at Upstash |
| `client_address_not_trusted` | Not on Vercel: read the point about `x-forwarded-for` in section 5 |
| `login_failed`, `rate_limited`, `forbidden` in large numbers | Someone may be trying passwords. Block the address in Vercel's firewall |

Once a month, look at the usage pages of Vercel, Supabase, Upstash and Resend. If a secret leaks: make a new one, change it in Vercel, deploy
again. A new `CSRF_SECRET` only makes open pages ask for a refresh; nobody is signed out.
