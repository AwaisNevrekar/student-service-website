import "server-only";
import { BRAND } from "@/lib/brand";
import { appUrl, mailDate, renderMail, type Mail } from "./layout";

/** The account emails, with the words of docs/ux/COPY.md section 8. Tokens go in the fragment only. */

const confirmButton = (token: string) => ({
  label: "Confirm my email",
  url: appUrl(`/verify-email#token=${token}`),
});
const TYPE_PASSWORD = "type the password you chose when you signed up. The link works once, for 60 minutes.";
const DELETED_LATER = "If the email is not confirmed, the account is deleted 7 days after sign up.";
const NOT_ME = "If you did not create an account, you can ignore this email.";

/** 8.1 */
export const confirmEmail = (user: { username: string; token: string }): Mail =>
  renderMail({
    subject: `Confirm your email for ${BRAND}`,
    preview: "Type your password and your account is ready.",
    heading: "Confirm your email",
    lines: [`Hello ${user.username},`, `Open the page and ${TYPE_PASSWORD}`, DELETED_LATER],
    button: confirmButton(user.token),
    foot: NOT_ME,
  });

/** 8.2 */
export const accountExists = (): Mail =>
  renderMail({
    subject: `You already have a ${BRAND} account`,
    preview: "Nothing was changed.",
    heading: "You already have an account",
    lines: [
      "Hello,",
      "Someone, probably you, tried to create an account with this email address. It already has one, so nothing was changed.",
      {
        text: "Sign in with this email. If you forgot your password, choose a new one here:",
        url: appUrl("/forgot-password"),
      },
      "If your email is not confirmed yet, sign in and ask for a new link.",
    ],
    button: { label: "Sign in", url: appUrl("/login") },
    foot: "If this was not you, you can ignore this email.",
  });

/** 8.3, sent instead of 8.1 when the chosen name was taken. */
export const usernameChanged = (user: { requested: string; username: string; token: string }): Mail =>
  renderMail({
    subject: `Confirm your email. Your username is ${user.username}`,
    preview: "The name you chose was not available.",
    heading: "Your username was changed at sign up",
    lines: [
      "Hello,",
      `The username ${user.requested} was not available, so yours is ${user.username}. You can sign in with it, or with your email.`,
      `Now open the page and ${TYPE_PASSWORD}`,
      DELETED_LATER,
    ],
    button: confirmButton(user.token),
    foot: NOT_ME,
  });

/** 8.4 */
export const chooseNewPassword = (user: { username: string; token: string }): Mail =>
  renderMail({
    subject: `Choose a new password for ${BRAND}`,
    preview: "The link works for 60 minutes.",
    heading: "Choose a new password",
    lines: [`Hello ${user.username},`, "Use this link to choose a new password. It works once, for 60 minutes."],
    button: { label: "Choose a new password", url: appUrl(`/reset-password#token=${user.token}`) },
    foot: "If you did not ask for this, ignore this email. Your password stays the same.",
  });

/** 8.5, after a change in Settings and after a reset. */
export function passwordChanged(user: { username: string; timezone: string; changedAt: Date }): Mail {
  const { date, time } = mailDate(user.changedAt, user.timezone);
  return renderMail({
    subject: `Your ${BRAND} password was changed`,
    preview: "If this was you, there is nothing to do.",
    heading: "Your password was changed",
    lines: [
      `Hello ${user.username},`,
      `Your password was changed on ${date} at ${time} (${user.timezone}). Your other devices were signed out.`,
      "If this was you, there is nothing to do. If it was not you, choose a new password now.",
    ],
    button: { label: "Choose a new password", url: appUrl("/forgot-password") },
  });
}
