// Who may look at which library.
import { norm } from "./books.ts";
import type { SharedLibrary, Sharing } from "./types.ts";

export const sharingOf = (all: Sharing[], room: string) => all.find(s => norm(s.room) === room);
export const isShared = (s?: Sharing) => !!s && (!!s.link || s.people.length > 0);
export const status = (s?: Sharing) => s?.link ? "Public link" : isShared(s) ? `Shared with ${s!.people.length}` : "Private";

export const canEdit = (l: SharedLibrary) => l.role === "editor";

// A public link opens the app at its own page. What follows the # is never sent to the server the page comes from.
export const linkTo = (link: string) => `${location.origin}${location.pathname}#s/${link}`;
export const linkIn = (hash: string) => /^#s\/([\w-]+)$/.exec(hash)?.[1];
// A link whose library is to be kept, remembered while its visitor signs in.
const KEEP = "shelves-keep";
export const toKeep = () => { try { return sessionStorage.getItem(KEEP); } catch { return null; } };
export const keepLater = (link: string | null) => { try { if (link) sessionStorage.setItem(KEEP, link); else sessionStorage.removeItem(KEEP); } catch { /* they can open the link again */ } };

// The addresses in what was typed or pasted, or what is wrong with it.
export function addresses(text: string, mine = ""): { emails: string[] } | { wrong: string } {
  const emails = [...new Set(norm(text).split(/[\s,;<>]+/).filter(Boolean))], bad = emails.find(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (bad) return { wrong: `“${bad}” isn’t a full email address.` };
  return emails.includes(norm(mine)) ? { wrong: "That’s your own address." } : { emails };
}

export const invitation = (room: string, address: string) =>
  `I’ve shared my library “${room}” with you in Shelves. Open ${address} and sign in with the email address I added, using Google or a code sent to it.`;
