"use client";

import { createClient } from "@aws-amplifygen3/backend-client-js";

// One client per tab, created on first use, only in browser code (effects and event
// handlers), as the aws-amplify skill's page-with-login recipe says. It is `anon` until the
// user signs in, then sends the user's JWT on every call. No authMode is pinned: cookie
// mode against the local stack (same host), token mode against a deployed backend.
let client: ReturnType<typeof createClient> | undefined;

export function backendConfigured(): boolean {
  return Boolean(process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY);
}

export function backend() {
  if (!client) {
    client = createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!);
  }
  return client;
}

type AnyError = { code?: string; message?: string; status?: number } | null | undefined;

/** A plain sentence for an error from the Data API or an RPC. */
export function friendlyDataError(error: AnyError): string {
  if (!error) return "Something went wrong.";
  const msg = error.message ?? "";
  if (error.status === 0 || /failed to fetch|network/i.test(msg)) {
    return "We can't reach the server right now. Check your connection and try again.";
  }
  if (/already submitted/i.test(msg)) return "You've already shared your numbers for this building. Each member can share once.";
  if (/invalid invite code/i.test(msg)) return "That invite link doesn't work. It may be mistyped or from a different building. Ask the neighbour who shared it for a new copy.";
  if (/invalid withdraw code/i.test(msg)) return "That withdraw code doesn't match a submission in your buildings. Check it and try again.";
  if (/not a member/i.test(msg)) return "You're not a member of this building. Open the invite link a neighbour shared with you to join.";
  if (/sign-in required/i.test(msg) || error.code === "42501") return "Please sign in to continue.";
  if (/rent must be between/i.test(msg)) return "Rents must be between $100 and $50,000 a month.";
  if (/increase must be between/i.test(msg)) return "That increase looks off: the new rent should be between half and double the current rent.";
  if (/bedrooms/i.test(msg)) return "Please choose the number of bedrooms.";
  if (error.code === "DB_UNAVAILABLE") return "The database is restarting. Please try again in a minute.";
  return "Something went wrong. Please try again.";
}

/** A plain sentence for an error from backend.auth. */
export function friendlyAuthError(error: AnyError): string {
  if (!error) return "Something went wrong.";
  if (error.status === 0) return "We can't reach the server right now. Check your connection and try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match. Check them and try again.";
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
    case "USER_ALREADY_EXISTS":
      return "There's already an account with that email. Try signing in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Please choose a longer password (at least 8 characters).";
    case "PASSWORD_TOO_LONG":
      return "That password is too long.";
    case "INVALID_EMAIL":
      return "Please enter a valid email address.";
    case "EMAIL_NOT_VERIFIED":
      return "Please confirm your email first. We've sent you a new link — open it, then sign in.";
    case "over_request_rate_limit":
      return "Too many tries in a short time. Please wait a minute and try again.";
    default:
      if (error.status === 429) return "Too many tries in a short time. Please wait a minute and try again.";
      return "Something went wrong signing you in. Please try again.";
  }
}
