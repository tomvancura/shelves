// Signing in with a code sent by email.
import { reason } from "./books.ts";
import { addresses } from "./sharing.ts";

// The address in what was typed, or what is wrong with it. Gmail ignores dots, but Supabase would start a second, empty
// account for the same address written another way. Google always writes it the same way, and everyone with Gmail can use it.
export function codeAddress(text: string): { email: string } | { wrong: string } {
  const typed = addresses(text);
  if ("wrong" in typed) return typed;
  if (typed.emails.length !== 1) return { wrong: "Type one email address." };
  const [email] = typed.emails;
  return /@(gmail|googlemail)\.com$/.test(email) ? { wrong: "That’s a Gmail address, so use Sign in with Google above. No code is needed." } : { email };
}

// The digits of a code, however it was typed or pasted.
export const digits = (text: string) => text.replace(/\D/g, "").slice(0, 10);

// What to say when a code can't be sent or isn't accepted.
export function codeProblem(e: unknown): string {
  switch ((e as { code?: string } | null)?.code) {
    case "otp_expired": return "That code isn’t right, or it’s too old. Check the newest email, or ask for a new code.";
    case "over_email_send_rate_limit": case "over_request_rate_limit": return "Too many codes were asked for. Wait a few minutes, then try again.";
    case "email_address_invalid": return "That address can’t get email. Check it for typing mistakes.";
    case "email_provider_disabled": case "otp_disabled": return "Emailed codes aren’t switched on yet. Sign in with Google for now.";
    default: return `That didn’t work (${reason(e)}). Try again.`;
  }
}

// The address a code was sent to and when. Kept on this device, because a phone may close the app while its owner reads the email.
export interface Sent { email: string; at: number }
const SENT = "shelves-code", HOUR = 36e5; // a code works for an hour
export const sentLately = (): Sent | null => {
  try {
    const sent: Sent | null = JSON.parse(localStorage.getItem(SENT) ?? "null");
    return sent && Date.now() - sent.at < HOUR ? sent : null;
  } catch { return null; }
};
export const keepSent = (sent: Sent | null) => { try { if (sent) localStorage.setItem(SENT, JSON.stringify(sent)); else localStorage.removeItem(SENT); } catch { /* it lasts until the page reloads */ } };
