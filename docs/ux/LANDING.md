# Landing page, privacy and terms

Final copy for `/`, `/privacy` and `/terms`. `{brand}`, `{OPERATOR}`, `{CONTACT_EMAIL}` and `{MIN_AGE}` come from `lib/brand.ts`. Everything said
here is something the product does according to the contract. **Do not add** user numbers, quotes, universities, partners or app stores: none of
those facts exist. That the app is free stands in the terms and on the privacy page only.

## 1. The idea

The page is a library card being filled in. The **giant date stamp** is the one subject: it hangs over the hero, half off the page, and
comes back at the end to strike. In between, each feature is a card with a real piece of the interface on it.

**Rules for the interface pieces**
- They are the real components with fixed example data, not pictures and not drawings of an interface.
- Each carries the visible label `Example`. Course names and scores are made up and generic. No university is named.
- Example dates count from today, so the card never looks old: tomorrow, in 4 days, in 9 days.
- Everything in them can be read by a screen reader. Only the calculator in section 4.2 can be changed.
- The stamp is decoration (`aria-hidden`). Dragging it does nothing the reader needs. The button `Stamp today's date` gives the keyboard the same moment.

**Accent:** one at a time. In the hero, the `Create your account` button, and the highlight behind one phrase of the headline belongs to the same block.
In the middle sections, none. At the end, the button again. The one in the top bar is a quiet ink button.

## 2. Top bar

Brand (to the top), `Features` (`#features`), `How it works` (`#how`), `Questions` (`#questions`), the theme switch, `Sign in`, `Create your account`.
An ink line along the foot of the bar shows how far down the page the reader is. Decoration: it has no name and no script.
On phones: brand, `Sign in`, and a menu button (`Menu`, `Close menu`) with the same links. Skip link first: `Skip to the page`.
For a signed-in student `Open {brand}` (to `/dashboard`) takes the place of `Sign in` and `Create your account`, here and everywhere on the page. On
phones the button in the bar shows only `Open`, because the name stands beside it.

## 3. Hero

| Part | Copy |
|---|---|
| Headline (h1) | `Every date, grade and class on one card` with the highlight on `one card` |
| Text | `A planner for university students. Open it and see what is next.` |
| Button | `Create your account` to `/signup` |
| Second link | `See how it works` to `#how` |
| Small button by the stamp | `Stamp today's date` |

**The card**, headed `Date due`, `What`, `Course`, labelled `Example`:

| Date due | What | Course |
|---|---|---|
| tomorrow's date | Lab report 2 | PHYS 101 |
| in 4 days | Reading quiz | ENGL 102 |
| in 9 days | Midterm exam | MATH 104 |

**The stamp** shows today's date: day, month, year. Its bands roll to the date once when the page opens. It leans to the cursor, can be dragged and
flung, and springs back. `Stamp today's date` makes it pull back, strike, and leave the date on the empty last row of the card. The result is announced as
`Stamped {28 December 2026}`. With reduced motion the date fades in. On phones the stamp is smaller and sits below the button, never over the headline.

Phone order: headline, text, button, second link, card, stamp.

## 4. Features (`#features`)

Heading: `Four things to track, one place to look`

Four cards that stack as the page scrolls, each replacing the last (plain, separate cards on phones and with reduced motion).

### 4.1 Deadlines
- **Heading:** `Deadlines that remind you`
- **Text:** `Add an assignment or an exam in a few seconds. Choose when to be reminded, and the app shows it the next time you look.`
- **Piece:** the reminder row of the Add panel. `Lab report 2`, tomorrow, 23:59. `2 hours before` and `1 day before` are on. `1 week before` shows
  `this time has passed, so it will not appear.`

### 4.2 Grades
- **Heading:** `The grade you still need`
- **Text:** `Enter scores as you get them. Then choose a target and see the average you need on the work that is left.`
- **Piece:** the working calculator, `Try it: move the target`. A slider from 50 to 100, starting at 80, with the value in words.
  Example data: Assignments 30%, 3 expected, scores 8 of 10 and 45 of 50. Midterm 30%, 72 of 100. Final 40%, no score. Current grade 77.2%.
  It uses `neededForTarget()`, so it can never disagree with the app:

| Target | Answer |
|---|---|
| 70 | 62.8% |
| 80 | 82.8% |
| 85 | 92.8% |
| 90 | Out of reach. The best possible is 88.6% |

### 4.3 Attendance
- **Heading:** `The classes you can still miss`
- **Text:** `Mark each class with one tap. See the number that matters, and the sum behind it.`
- **Piece:** the attendance answer. 30 classes, minimum 75%, 14 attended, 4 missed. `Safe`. `You can miss 3 more classes and still meet the 75% minimum.`
  Under it: `75% of 30 = 22.5, rounded up to 23. 30 − 23 = 7. 7 − 4 = 3 more.`

### 4.4 Activities
- **Heading:** `Your activities, ready for a CV`
- **Text:** `Write down clubs, research, volunteering and certificates while you remember them. Copy them as text or download a Word file.`
- **Piece:** two halves of one card. Left, an activity. Right, what `activitiesToText()` makes of it:

```
Volunteering

Beach clean-up team leader, Student Volunteers Club (Sep 2025 to Present)
- Led a team of 12 students at 4 clean-up days
- Planned transport and safety for each trip
```

## 5. How it works (`#how`)

Heading: `Three steps to your first card`. A numbered row, each number struck by a small stamp as it scrolls in.

| Step | Heading | Text |
|---|---|---|
| 1 | `Create your account` | `Choose a username and a password, then confirm your email.` |
| 2 | `Name your courses` | `Names are enough to start. Add weights and class times when you have them. You can skip any part of the setup.` |
| 3 | `Open Today` | `Your classes, what is due next and any warnings, on one page.` |

## 6. Questions (`#questions`)

Heading: `Questions`. An accordion; every answer is in the HTML from the start.

| Question | Answer |
|---|---|
| `Which universities does it work with?` | `Any. {brand} is not connected to university systems. You type in your own courses and scores.` |
| `Is it an official record?` | `No. Your university keeps the official grades and attendance. Use {brand} to plan.` |
| `My minimum attendance is not 75%. Can I change it?` | `Yes. You can set it for each course.` |
| `Does it calculate my GPA?` | `No. It shows a percentage for each course.` |
| `How do reminders reach me?` | `Inside the app, up to half an hour after the time you chose. {brand} does not send emails or phone alerts for them, so open it once a day. You can also add your calendar file to the calendar on your phone. Its alerts work in many calendar apps, but not in all.` |
| `Do I need to install an app?` | `No. It opens in the browser on your phone, tablet or computer.` |
| `Do I need a Google account?` | `No. You sign in with a username or email, and a password.` |
| `Does it use AI?` | `No. Every number comes from a fixed formula, and the app shows you the formula.` |
| `What happens to my data if I leave?` | `You can delete your account in Settings. Everything in it is deleted with it. More on the Privacy page.` |

## 7. Closing

A full-width dark panel. The stamp comes back, larger than in the hero, cut off by the right and bottom edges. When the panel is fully in view it pulls back and
strikes once, and today's date appears on the last card. It replays when the panel is scrolled to again.

- **Heading:** `What is your next due date?`
- **Text:** `Put it on a card today.`
- **Button:** `Create your account`

## 8. Footer

Brand and `A planner for university students`. Links: `Features`, `How it works`, `Questions`, `Privacy`, `Terms`, `Sign in`, `Create your account`. The theme switch is in the top bar only.
No name, address, social links or copyright line: the privacy page and the terms say who runs {brand}.

## 9. States and page data

- **Without JavaScript** everything is readable, the calculator shows its answer for 80, and the stamp shows the server's date.
- **Loading:** no skeletons. The h1 is text, and nothing moves it later. Everything below the fold can load late in reserved space.
- **The server's date** is the date in `Asia/Dubai`. If the visitor's own date is different, the bands roll to it.
- **Title:** `{brand} | A planner for university students`
- **Description:** `Keep deadlines, grades, attendance and activities in one place. See what is due, what grade you need and how many classes you can miss.`

---

# Privacy page (`/privacy`)

Same top bar and footer. Plain text, about 70 characters wide, with a short list of links to its headings. No accent button. The email address is a
`mailto:` link. **These are promises:** when the code changes, change them too, together with the date.

## Copy

**Heading:** `Privacy`
**First line:** `What {brand} stores, why, and how to delete it.`
**Under it:** `Last changed: 30 December 2026`

**Who is responsible**
`{OPERATOR} runs {brand} as a free service for students. For any question about your data, write to {CONTACT_EMAIL}.`

**What we store**
`When you create an account: your username, your email address, and your password in a protected form (a hash). We cannot read your password.`
`What you add yourself: courses, class times, grades and scores, attendance, assignments, exams and events, notes, reminders, and activities.`
`Your settings: time zone, first day of the week, minimum attendance for new courses, and when to remind you.`
`To keep you signed in: a protected copy of your session code, and when it was last used. A session ends after 7 days without use, and after 30 days in any case.`

**Why we store it**
`To show it to you, to do the sums you ask for, and to send the emails described below. {brand} has no advertising and uses no AI service.`

**Who can see it**
`Your records belong to your account. Other students cannot open them. {brand} is not connected to your university and does not send your records to it.`
`The person who runs {brand} can open the database to repair a fault or make a backup, and could then read your records. Nobody can read your password there.`

**Emails**
`We send email to confirm your address, to reset your password, and to tell you about changes to your account. We do not send advertising or reminders by email.`
`Our emails are sent by a company called Resend. It receives your email address and the text of the message. Our emails never contain your courses, grades or deadlines.`

**Other services that help us run {brand}**
`The site is hosted by Vercel. Your records are kept in a database at a company called Supabase. The pages are made and the records are kept in Mumbai, India.`
`To stop people from guessing passwords and flooding the site, we count requests by internet address (IP), email, username or account. A company called Upstash
keeps these counts for up to one day. It receives a code made from that information, never the information itself.`
`When you choose a password, we check that it is not on a public list of leaked passwords, Have I Been Pwned. Our server sends that service five characters of a
scrambled code made from the password. It never receives the password, the full code, or anything about you.`

**Our server log**
`When a sign-in fails, a request is refused or something breaks, our server writes down the time, the address of the page, the internet address (IP) and, if you are signed in, the number of your account.
Your email address and password are kept out of it. Vercel keeps this log for one hour.`

**Cookies**
`We use only cookies that the site needs. None of them follow you to other sites.`

| Cookie | What it does |
|---|---|
| `__Host-session` | Keeps you signed in |
| `__Host-pre` | Protects the forms before you sign in |
| `__Host-device` | Recognises this browser after you sign in, so that strangers who guess your password cannot lock you out. Lasts 180 days |
| `theme` | Remembers light or dark |

**How long we keep it**
`We keep your records until you delete them. Notifications are deleted after 90 days. An account whose email is never confirmed is deleted 7 days after sign up.`
`We also make backup copies. They are encrypted and deleted after 30 days, so a record that you delete can stay in a backup for up to 30 days.`

**Deleting your data**
`You can delete any single record in the app. To delete everything, open Settings, choose Delete account and enter your password. Your account and all its records are removed from our database
at once, and from our backup copies within 30 days. You cannot undo this.`
`You can take a copy first: download your calendar file, and export your activities as text or as a Word file.`

**Your age**
`{brand} is for students of {MIN_AGE} and over. If a younger child has an account, write to us and we will delete it.`

---

# Terms page (`/terms`)

The same design as the privacy page. `Privacy page` in the text is a link, and the email address is a `mailto:` link.

## Copy

**Heading:** `Terms`
**First line:** `The rules for using {brand}, in plain words.`
**Under it:** `Last changed: 30 December 2026`

**Who can use it**
`You must be {MIN_AGE} or older. If you are under 18, ask a parent or guardian first. They must agree to these terms too.`

**What it is, and what it is not**
`{brand} is a planner. It is free, and {OPERATOR} runs it without earning money from it.`
`It is not an official record and is not connected to your university. Your university decides on grades, attendance and deadlines. The sums depend on what you type in, so check anything
important with your university.`

**Your account**
`Use an email address that is yours. Keep your password to yourself, and do not use someone else's account. Choose a new password if you think someone knows it.`

**What you write**
`Your records stay yours. We use them only to show them to you and to do the sums you ask for. The Privacy page says what we store and who can see it.`

**What is not allowed**
`Do not try to get into other people's accounts, get around the limits of the site, overload it, or use it for anything against the law. We can close an account that does this.`

**No promises**
`We work to keep {brand} running and your records safe, but we cannot promise that it always works or that nothing is ever lost. Do not let it be the only place where you keep an important date.`
`As far as the law allows, we are not responsible for what follows from a missed reminder, a wrong number or a lost record. This does not take away any right that the law gives you.`

**If something changes**
`We may change these terms or stop {brand}. If we stop, we will say so in the app first, so that you can take a copy of your records.`
`You can stop at any time: open Settings and choose Delete account.`

**Questions**
`Write to {CONTACT_EMAIL}.`

---

## Note to the owner (do not publish this part)

**This is not legal advice.** Both texts describe the software as it is. Before launch, have someone qualified check them against the law that applies to you.
They should look at least at:

1. **Which country's law applies,** and which court decides. The terms do not say it. The UAE data protection law, the Indian one (the records are in Mumbai), and the GDPR
   if you have users in the EU can all matter.
2. **Students under 18.** Whether 13 is a legal minimum age where your students live, and whether asking them to ask a parent is enough, or a parent has to agree in a way you can show.
3. **"No promises".** How far the law lets you limit what you are responsible for.
4. **Data in another country.** Whether you may keep records of students in India, and send email addresses to Resend, without telling or asking them more than the page does.

What the texts promise and only you can keep:

- `{CONTACT_EMAIL}` must exist, and somebody must read it.
- Backups older than 30 days are deleted only when a new backup is made. Make them regularly, and delete every copy that you put somewhere else after 30 days.
- "One hour" for the log is Vercel's free plan. A paid plan keeps it longer. Supabase keeps a log of the database as well, which the page does not mention: check for how long.
- "Up to half an hour" for reminders follows from the job running every 15 minutes on Vercel's free plan.
- If you move the database or the site to another country or company, change the page first.
