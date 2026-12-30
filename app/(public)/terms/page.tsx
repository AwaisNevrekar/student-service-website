import Link from "next/link";
import { ContactLink, TextPage, textPageMetadata, type TextPageProps } from "@/components/landing/TextPage";
import { BRAND, MIN_AGE, OPERATOR } from "@/lib/brand";

/** The words are `docs/ux/LANDING.md`, "Terms page". */
const PAGE: TextPageProps = {
  title: "Terms",
  lead: `The rules for using ${BRAND}, in plain words.`,
  changed: "30 December 2026",
  sections: [
    {
      id: "who",
      title: "Who can use it",
      paragraphs: [
        `You must be ${MIN_AGE} or older. If you are under 18, ask a parent or guardian first. They must agree to these terms too.`,
      ],
    },
    {
      id: "what",
      title: "What it is, and what it is not",
      paragraphs: [
        `${BRAND} is a planner. It is free, and ${OPERATOR} runs it without earning money from it.`,
        "It is not an official record and is not connected to your university. Your university decides on grades, attendance and deadlines. The sums depend on what you type in, so check anything important with your university.",
      ],
    },
    {
      id: "account",
      title: "Your account",
      paragraphs: [
        "Use an email address that is yours. Keep your password to yourself, and do not use someone else's account. Choose a new password if you think someone knows it.",
      ],
    },
    {
      id: "records",
      title: "What you write",
      paragraphs: [
        <>
          Your records stay yours. We use them only to show them to you and to do the sums you ask for. The{" "}
          <Link href="/privacy" className="link">
            Privacy page
          </Link>{" "}
          says what we store and who can see it.
        </>,
      ],
    },
    {
      id: "rules",
      title: "What is not allowed",
      paragraphs: [
        "Do not try to get into other people's accounts, get around the limits of the site, overload it, or use it for anything against the law. We can close an account that does this.",
      ],
    },
    {
      id: "promises",
      title: "No promises",
      paragraphs: [
        `We work to keep ${BRAND} running and your records safe, but we cannot promise that it always works or that nothing is ever lost. Do not let it be the only place where you keep an important date.`,
        "As far as the law allows, we are not responsible for what follows from a missed reminder, a wrong number or a lost record. This does not take away any right that the law gives you.",
      ],
    },
    {
      id: "changes",
      title: "If something changes",
      paragraphs: [
        `We may change these terms or stop ${BRAND}. If we stop, we will say so in the app first, so that you can take a copy of your records.`,
        "You can stop at any time: open Settings and choose Delete account.",
      ],
    },
    {
      id: "contact",
      title: "Questions",
      paragraphs: [
        <>
          Write to <ContactLink />.
        </>,
      ],
    },
  ],
};

export const metadata = textPageMetadata("/terms", PAGE);

export default function TermsPage() {
  return <TextPage {...PAGE} />;
}
