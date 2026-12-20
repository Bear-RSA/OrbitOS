import { getAppUrl } from "@/lib/utils/getAppUrl";

/**
 * Rewrites a Firebase password (or email-verification) link to point at our own /reset-password page.
 *
 * `generatePasswordResetLink` addresses the project's configured action
 * handler, which on this project cannot be changed (the console and the
 * Identity Toolkit API both refuse with EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED).
 * So the `oobCode` is lifted out and re-pointed at our page; Firebase does
 * not care which page redeems it.
 *
 * Returns null if the link arrives without an `oobCode`, which would mean
 * Firebase changed the shape of what it generates. Sending a mail whose
 * link cannot set anything is worse than sending none.
 */
export function repointToOurHandler(
  firebaseLink: string,
  mode: "resetPassword" | "verifyEmail" = "resetPassword"
): string | null {
  try {
    const oobCode = new URL(firebaseLink).searchParams.get("oobCode");
    if (!oobCode) return null;

    const target = new URL("/reset-password", getAppUrl());
    target.searchParams.set("mode", mode);
    target.searchParams.set("oobCode", oobCode);
    return target.toString();
  } catch {
    return null;
  }
}
