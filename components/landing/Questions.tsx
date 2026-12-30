import Link from "next/link";
import type { ReactNode } from "react";
import { Pop } from "@/components/motion/Pop";
import { Card } from "@/components/ui/Card";
import { Disclosure } from "@/components/ui/Disclosure";
import { BRAND } from "@/lib/brand";
import styles from "./sections.module.css";

const QUESTIONS: { question: string; answer: ReactNode }[] = [
  {
    question: "Which universities does it work with?",
    answer: `Any. ${BRAND} is not connected to university systems. You type in your own courses and scores.`,
  },
  {
    question: "Is it an official record?",
    answer: `No. Your university keeps the official grades and attendance. Use ${BRAND} to plan.`,
  },
  { question: "My minimum attendance is not 75%. Can I change it?", answer: "Yes. You can set it for each course." },
  { question: "Does it calculate my GPA?", answer: "No. It shows a percentage for each course." },
  {
    question: "How do reminders reach me?",
    answer: `Inside the app, up to half an hour after the time you chose. ${BRAND} does not send emails or phone alerts for them, so open it once a day. You can also add your calendar file to the calendar on your phone. Its alerts work in many calendar apps, but not in all.`,
  },
  { question: "Do I need to install an app?", answer: "No. It opens in the browser on your phone, tablet or computer." },
  { question: "Do I need a Google account?", answer: "No. You sign in with a username or email, and a password." },
  { question: "Does it use AI?", answer: "No. Every number comes from a fixed formula, and the app shows you the formula." },
  {
    question: "What happens to my data if I leave?",
    answer: (
      <>
        You can delete your account in Settings. Everything in it is deleted with it. More on the{" "}
        <Link href="/privacy" className="link">
          Privacy page
        </Link>
        .
      </>
    ),
  },
];

export function Questions() {
  return (
    <section id="questions" tabIndex={-1} aria-labelledby="questions-title" className={styles.questions}>
      <h2 id="questions-title">Questions</h2>
      <Pop kind="panel" className={styles.answers}>
        <Card raise="m" stack>
          {QUESTIONS.map(({ question, answer }) => (
            <Disclosure key={question} summary={question}>
              <p className="prose-width">{answer}</p>
            </Disclosure>
          ))}
        </Card>
      </Pop>
    </section>
  );
}
