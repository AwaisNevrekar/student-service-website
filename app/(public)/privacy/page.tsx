import type { Metadata } from "next";
import { Parallax } from "@/components/motion/Parallax";
import styles from "@/components/landing/privacy.module.css";
import { BRAND } from "@/lib/brand";

const lead = `What ${BRAND} stores, why, and how to delete it.`;

export const metadata: Metadata = {
  title: "Privacy",
  description: lead,
  alternates: { canonical: "/privacy" },
  openGraph: { type: "website", url: "/privacy", siteName: BRAND, title: `Privacy | ${BRAND}`, description: lead },
};

/** The words are `docs/ux/LANDING.md`, "Privacy page". They describe what the code does: change both together. */
const SECTIONS: { id: string; title: string; paragraphs: string[] }[] = [
  {
    id: "store",
    title: "What we store",
    paragraphs: [
      "When you create an account: your username, your email address, and your password in a protected form (a hash). We cannot read your password.",
      "What you add yourself: courses, class times, grades and scores, attendance, assignments, exams and events, notes, reminders, and activities.",
      "Your settings: time zone, first day of the week, default minimum attendance and reminder choices.",
      "To keep you signed in: a protected copy of your session code, and when it was last used. A session ends after 7 days without use, and after 30 days in any case.",
    ],
  },
  {
    id: "why",
    title: "Why we store it",
    paragraphs: [
      `To show it to you, to do the sums you ask for, and to send the emails described below. ${BRAND} has no advertising and uses no AI service.`,
    ],
  },
  {
    id: "who",
    title: "Who can see it",
    paragraphs: [
      `Your records belong to your account. Other students cannot open them. ${BRAND} is not connected to your university and does not send your records to it.`,
    ],
  },
  {
    id: "emails",
    title: "Emails",
    paragraphs: [
      "We send email to confirm your address, to reset your password, to tell you about changes to your account, and to remind you of deadlines. You can turn reminder emails off in Settings.",
      "Our emails are sent by a company called Resend. It receives your email address and the text of the message. A reminder contains the title, date, course and place, but not your notes.",
    ],
  },
  {
    id: "services",
    title: `Other services that help us run ${BRAND}`,
    paragraphs: [
      "The site is hosted by Vercel. To stop people from guessing passwords and flooding the site, we count requests by internet address (IP), email, username or account. A company called Upstash keeps these counts for up to one day. It receives a code made from that information, never the information itself.",
    ],
  },
  {
    id: "log",
    title: "Our server log",
    paragraphs: [
      "When a sign-in fails, a request is refused or something breaks, our server writes down the time, the address of the page, the internet address (IP) and, if you are signed in, the number of your account. Your email address and password are kept out of it.",
    ],
  },
  {
    id: "cookies",
    title: "Cookies",
    paragraphs: ["We use only cookies that the site needs. None of them follow you to other sites."],
  },
  {
    id: "keep",
    title: "How long we keep it",
    paragraphs: [
      "We keep your records until you delete them. Notifications are deleted after 90 days. An account whose email is never confirmed is deleted 7 days after sign up.",
    ],
  },
  {
    id: "delete",
    title: "Deleting your data",
    paragraphs: [
      "You can delete any single record in the app. To delete everything, open Settings, choose Delete account and enter your password. Your account and all its records are removed from our database at once. We cannot bring them back.",
      "You can take a copy first: download your calendar file, and export your activities as text or as a Word file.",
    ],
  },
];

const COOKIES = [
  ["__Host-session", "Keeps you signed in"],
  ["__Host-pre", "Protects the forms before you sign in"],
  ["__Host-device", "Recognises this browser after you sign in, so that strangers who guess your password cannot lock you out. Lasts 180 days"],
  ["theme", "Remembers light or dark"],
];

export default function PrivacyPage() {
  return (
    <main id="main" tabIndex={-1} className={styles.page}>
      {/* The page's name, so large that the sheet lies over its foot. */}
      <Parallax scroll={26} cursor={10} className={styles.name}>
        <h1 className="enter-settle">Privacy</h1>
      </Parallax>
      <div className={`${styles.sheet} mat-card raise-l`}>
        <p className={styles.lead}>{lead}</p>
        <nav aria-label="On this page" className={styles.contents}>
          <ul>
            {SECTIONS.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`}>{title}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.text}>
          {SECTIONS.map(({ id, title, paragraphs }) => (
            <section key={id} id={id} tabIndex={-1} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`}>{title}</h2>
              {paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {id === "cookies" ? (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Cookie</th>
                      <th scope="col">What it does</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COOKIES.map(([name, job]) => (
                      <tr key={name}>
                        <th scope="row">{name}</th>
                        <td>{job}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
