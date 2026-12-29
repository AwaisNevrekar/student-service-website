# Lighthouse

Landing page `/`, production build on a local computer, Lighthouse 13.9.1 with its default phone (4 times slower processor, slow
4G) and desktop settings, headless Chrome 159. Date: 2026-12-29. The target in `MASTER_PROMPT.md` is 90 or more on mobile.

| Run | Performance | Accessibility | Best practices | SEO | LCP | Blocking time | Layout shift |
|---|---|---|---|---|---|---|---|
| Phone, before the fixes, 3 runs | 88, 86, 83 | 100 | 100 | 100 | 1.4 s | 440 to 640 ms | 0 |
| Phone, after, 3 runs | 97, 97, 95 | 100 | 100 | 100 | 1.4 s | 170 to 240 ms | 0 |
| Desktop, before | failed twice (`NO_NAVSTART`): the page was too busy to record | 100 | 100 | 100 | | | |
| Desktop, after | 100 | 100 | 100 | 100 | 0.4 s | 20 ms | 0 |
| Phone, final build of 2026-12-29, 3 runs | 98, 97, 97 | 100 | 100 | 100 | 1.4 s | 160 to 180 ms | 0 |
| Desktop, final build, 1 run | 100 | 100 | 100 | 100 | 0.3 s | 0 ms | 0 |

What was slow, and what fixed it:

1. The number wheels of the date stamp set their text again in every frame, 10 ms each. `text-rendering: geometricPrecision`
   in `components/stamp/stamp.module.css`. Layout work after load at desktop size fell from about 1,100 ms to 60 ms.
2. `RollingNumber` made an Intl formatter in every render. Now `decimal()` in `lib/logic/format.ts`.
3. The visitor's date asked Intl for the time zone in every render. Now `browserDate()` in `lib/client/today.ts`.
4. Every `Pop` measured the page after the one before had changed it. The observer measures them all at once now.

Load, same build, one Node process, 40 signed-in page requests at the same moment: Today 3.6 s, Calendar 2.7 s, Courses
1.2 s, Activities 0.6 s for the slowest. No request failed and no part of a page was missing. Alone, each takes 50 to 700 ms.

Not measured: the deployed site on Vercel, a real phone.
