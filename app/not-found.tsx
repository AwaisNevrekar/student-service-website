import { House } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StampPage } from "@/components/stamp/StampPage";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Page not found" };

const pages = [
  ["Today", "/dashboard"],
  ["Calendar", "/calendar"],
  ["Courses", "/courses"],
  ["Activities", "/activities"],
] as const;

export default function NotFound() {
  return (
    <StampPage
      digits="404"
      title="This card is not in the drawer"
      actions={
        <Button href="/" variant="accent" size="l" iconStart={<House />} className="w-full md:w-auto">
          Go to the home page
        </Button>
      }
      links={pages.map(([label, href]) => (
        <Link key={href} href={href} className="link">
          {label}
        </Link>
      ))}
    >
      <p>The page does not exist, or it has moved.</p>
    </StampPage>
  );
}
