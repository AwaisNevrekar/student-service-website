import { Button } from "@/components/ui/Button";
import { BRAND } from "@/lib/brand";

/** The one accent button. A student who is already signed in goes straight to the app. */
export function StartButton({ signedIn, className }: { signedIn: boolean; className?: string }) {
  return (
    <Button href={signedIn ? "/dashboard" : "/signup"} variant="accent" size="l" prefetch={false} className={className}>
      {signedIn ? `Open ${BRAND}` : "Create your account"}
    </Button>
  );
}
