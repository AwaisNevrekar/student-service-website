import { ContactLink, TextPage, textPageMetadata, type TextPageProps } from "@/components/landing/TextPage";
import { BRAND, MIN_AGE, OPERATOR } from "@/lib/brand";

const COOKIES = [
  ["__Host-session", "Keeps you signed in"],
  ["__Host-pre", "Protects the forms before you sign in"],
  ["__Host-device", "Recognises this browser after you sign in, so that strangers who guess your password cannot lock you out. Lasts 180 days"],
  ["theme", "Remembers light or dark"],
];

/** The words are `docs/ux/LANDING.md`, "Privacy page". They describe what the code does: change both together. */
const PAGE: TextPageProps = {
  title: "Privacy",
  lead: `What ${BRAND} stores, why, and how to delete it.`,
  changed: "30 December 2026",
  sections: [
    {
      id: "responsible",
      title: "Who is responsible",
      paragraphs: [
        <>
          {OPERATOR} runs {BRAND} as a free service for students. For any question about your data, write to <ContactLink />.
        </>,
      ],
    },
    {
      id: "store",
      title: "What we store",
      paragraphs: [
        "When you create an account: your username, your email address, and your password in a protected form (a hash). We cannot read your password.",
        "What you add yourself: courses, class times, grades and scores, attendance, assignments, exams and events, notes, reminders, and activities.",
        "Your settings: time zone, first day of the week, minimum attendance for new courses, and when to remind you.",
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
        `The person who runs ${BRAND} can open the database to repair a fault or make a backup, and could then read your records. Nobody can read your password there.`,
      ],
    },
    {
      id: "emails",
      title: "Emails",
      paragraphs: [
        "We send email to confirm your address, to reset your password, and to tell you about changes to your account. We do not send advertising or reminders by email.",
        "Our emails are sent by a company called Resend. It receives your email address and the text of the message. Our emails never contain your courses, grades or deadlines.",
      ],
    },
    {
      id: "services",
      title: `Other services that help us run ${BRAND}`,
      paragraphs: [
        "The site is hosted by Vercel. Your records are kept in a database at a company called Supabase. The pages are made and the records are kept in Mumbai, India.",
        "To stop people from guessing passwords and flooding the site, we count requests by internet address (IP), email, username or account. A company called Upstash keeps these counts for up to one day. It receives a code made from that information, never the information itself.",
        "When you choose a password, we check that it is not on a public list of leaked passwords, Have I Been Pwned. Our server sends that service five characters of a scrambled code made from the password. It never receives the password, the full code, or anything about you.",
      ],
    },
    {
      id: "log",
      title: "Our server log",
      paragraphs: [
        "When a sign-in fails, a request is refused or something breaks, our server writes down the time, the address of the page, the internet address (IP) and, if you are signed in, the number of your account. Your email address and password are kept out of it. Vercel keeps this log for one hour.",
      ],
    },
    {
      id: "cookies",
      title: "Cookies",
      paragraphs: ["We use only cookies that the site needs. None of them follow you to other sites."],
      more: (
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
      ),
    },
    {
      id: "keep",
      title: "How long we keep it",
      paragraphs: [
        "We keep your records until you delete them. Notifications are deleted after 90 days. An account whose email is never confirmed is deleted 7 days after sign up.",
        "We also make backup copies. They are encrypted and deleted after 30 days, so a record that you delete can stay in a backup for up to 30 days.",
      ],
    },
    {
      id: "delete",
      title: "Deleting your data",
      paragraphs: [
        "You can delete any single record in the app. To delete everything, open Settings, choose Delete account and enter your password. Your account and all its records are removed from our database at once, and from our backup copies within 30 days. You cannot undo this.",
        "You can take a copy first: download your calendar file, and export your activities as text or as a Word file.",
      ],
    },
    {
      id: "age",
      title: "Your age",
      paragraphs: [
        `${BRAND} is for students of ${MIN_AGE} and over. If a younger child has an account, write to us and we will delete it.`,
      ],
    },
  ],
};

export const metadata = textPageMetadata("/privacy", PAGE);

export default function PrivacyPage() {
  return <TextPage {...PAGE} />;
}
