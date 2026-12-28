// Who is shown the tour without asking. It opens by itself for someone with no books of their own, until they close it.
// That is remembered on this device only, for each person who signs in on it.
import type { Shelves } from "./types.ts";

export const seenKey = (user: string) => `shelves-tour-${user}`;
export function isNew(user: string, own: Shelves) {
  if (Object.keys(own).length) return false;
  try { return !localStorage.getItem(seenKey(user)); } catch { return true; }
}
export function tourSeen(user: string) {
  try { localStorage.setItem(seenKey(user), "yes"); } catch { /* it opens again next time, until there are books */ }
}
