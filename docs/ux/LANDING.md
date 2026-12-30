# Landing page and privacy

Final copy for `/` and `/privacy`. `{brand}` comes from `lib/brand.ts`. Everything said here is something the product does
according to the contract. **Do not add** prices, the word "free", user numbers, quotes, universities, partners, app stores or dates: none
of those facts exist yet.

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
- **Text:** `Add an assignment or an exam in a few seconds. Choose when to hear about it, in the app and by email.`
- **Piece:** the reminder row of the Add panel. `Lab report 2`, tomorrow, 23:59. `2 hours before` and `1 day before` are on. `1 week before` shows
  `this time has passed, so it will not be sent.`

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
| `Will reminders come at the exact minute?` | `Not to the minute. They can arrive up to half an hour after the time you chose.` |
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

Brand and `A planner for university students`. Links: `Features`, `How it works`, `Questions`, `Privacy`, `Sign in`, `Create your account`. The theme switch is in the top bar only.
No company name, address, social links or copyright line until the owner gives them.

## 9. States and page data

- **Without JavaScript** everything is readable, the calculator shows its answer for 80, and the stamp shows the server's date.
- **Loading:** no skeletons. The h1 is text, and nothing moves it later. Everything below the fold can load late in reserved space.
- **The server's date** is the date in `Asia/Dubai`. If the visitor's own date is different, the bands roll to it.
- **Title:** `{brand} | A planner for university students`
- **Description:** `Keep deadlines, grades, attendance and activities in one place. See what is due, what grade you need and how many classes you can miss.`

---

# Privacy page (`/privacy`)

Same top bar and footer. Plain text, about 70 characters wide, with a short list of links to its headings. No accent button.

## Copy

**Heading:** `Privacy`
**First line:** `What {brand} stores, why, and how to delete it.`

**What we store**
`When you create an account: your username, your email address, and your password in a protected form (a hash). We cannot read your password.`
`What you add yourself: courses, class times, grades and scores, attendance, assignments, exams and events, notes, reminders, and activities.`
`Your settings: time zone, first day of the week, default minimum attendance and reminder choices.`
`To keep you signed in: a protected copy of your session code, and when it was last used. A session ends after 7 days without use, and after 30 days in any case.`

**Why we store it**
`To show it to you, to do the sums you ask for, and to send the emails described below. {brand} has no advertising and uses no AI service.`

**Who can see it**
`Your records belong to your account. Other students cannot open them. {brand} is not connected to your university and does not send your records to it.`

**Emails**
`We send email to confirm your address, to reset your password, to tell you about changes to your account, and to remind you of deadlines. You can turn reminder emails off in Settings.`
`Our emails are sent by a company called Resend. It receives your email address and the text of the message. A reminder contains the title, date, course and place, but not your notes.`

**Other services that help us run {brand}**
`The site is hosted by Vercel. To stop people from guessing passwords and flooding the site, we count requests by internet address (IP), email, username or account. A company called Upstash
keeps these counts for up to one day. It receives a code made from that information, never the information itself.`

**Our server log**
`When a sign-in fails, a request is refused or something breaks, our server writes down the time, the address of the page, the internet address (IP) and, if you are signed in, the number of your account.
Your email address and password are kept out of it.`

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

**Deleting your data**
`You can delete any single record in the app. To delete everything, open Settings, choose Delete account and enter your password. Your account and all its records are removed from our database
at once. We cannot bring them back.`
`You can take a copy first: download your calendar file, and export your activities as text or as a Word file.`

## Note to the owner (do not publish this part)

**This is not legal advice.** The text above describes the software as the contract defines it. It is not a complete legal privacy notice. Before launch, have someone qualified check it against the law that applies to
you, for example the UAE data protection law, and the GDPR if you have users in the EU.

Not in the text, because the facts are not known. Each one needs an answer from you:

1. **Who is responsible.** A privacy page needs a name and a contact address. There is none in the project yet.
2. **Backups.** Database backups are planned (`docs/DEPLOYMENT.md` section 2). If they are on, "removed at once" is true only for the live database. Add: `Copies in our backups are deleted within {n} days.`
3. **The database company** and the country where the data is kept.
4. **How long logs are kept.** The paragraph "Our server log" describes `lib/log.ts` and `lib/http/route.ts` as read on 2026-12-28, not the contract. The hosting company may keep its own request log as
   well. Add the period for both, and check the paragraph again if that code changes.
5. **Your own access.** Whoever runs the database can technically read the records. Consider saying so.
6. **Minimum age, and terms of service.** Neither is decided. The sign-up page therefore does not say "you agree to the terms".
7. **Reminder timing.** "Up to half an hour" follows from the job running every 15 minutes on Vercel's free plan. If you move to a paid plan and run it every 5 minutes, say "a few minutes".
