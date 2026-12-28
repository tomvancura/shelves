// Who may look at which library.
import { norm, plural } from "./books.ts";
import type { Sharing } from "./types.ts";

export const sharingOf = (all: Sharing[], room: string) => all.find(s => norm(s.room) === room);
export const status = (s?: Sharing) => s?.people.length ? `Shared with ${s.people.length}` : "Private";

// The addresses in what was typed or pasted, or what is wrong with it.
export function addresses(text: string, mine = ""): { emails: string[] } | { wrong: string } {
  const emails = [...new Set(norm(text).split(/[\s,;<>]+/).filter(Boolean))], bad = emails.find(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (bad) return { wrong: `“${bad}” isn’t a full email address.` };
  return emails.includes(norm(mine)) ? { wrong: "That’s your own address." } : { emails };
}

export const invitation = (room: string, address: string) =>
  `I’ve shared my library “${room}” with you in Shelves. Open ${address} and sign in with the Google account I added.`;
export const waitingFor = (n: number) => `${plural(n, "person is", "people are")} waiting for your approval`;
