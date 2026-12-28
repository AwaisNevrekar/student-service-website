import type { Metadata } from "next";
import { Closing } from "@/components/landing/Closing";
import { Features } from "@/components/landing/Features";
import { Hero } from "@/components/landing/Hero";
import { Questions } from "@/components/landing/Questions";
import { Steps } from "@/components/landing/Steps";
import { hasSession } from "@/components/landing/visitor";
import { BRAND } from "@/lib/brand";
import { localDate } from "@/lib/logic/time";

const title = `${BRAND} | A planner for university students`;
const description =
  "Keep deadlines, grades, attendance and activities in one place. See what is due, what grade you need and how many classes you can miss.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: BRAND, title, description },
};

export default async function LandingPage() {
  const signedIn = await hasSession();
  const today = localDate(new Date(), "Asia/Dubai");
  return (
    <main id="main" tabIndex={-1}>
      <Hero serverDate={today} signedIn={signedIn} />
      <Features serverDate={today} />
      <Steps />
      <Questions />
      <Closing serverDate={today} signedIn={signedIn} />
    </main>
  );
}
