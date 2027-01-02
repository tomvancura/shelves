// The web address of each screen. It is all after the #, which GitHub Pages never sees, so any of them can be opened or
// reloaded without a file of its own there. A public link (#s/…) is not one of these: see sharing.ts.
import { useEffect, useRef, useState } from "react";
import type { HomeState } from "./components/Home.tsx";
import { linkIn } from "./sharing.ts";

const PAGES = ["loans", "you", "changes", "changelog", "people", "costs", "download"] as const;
export type Page = typeof PAGES[number] | "share";
type Looking = Pick<HomeState, "mode" | "text" | "by" | "only">;
export interface Place {
  scan?: boolean;
  page?: Page | null; // open over the library or home screen
  library?: { room: string; from?: string; bookcase?: number } | null; // from: the id of a library someone shared, which then stands in for its name
  home: Looking;
}

const HOME: Looking = { mode: "libraries", text: "", by: "title", only: null };
const SCAN = "#/scan";
const write = (name: string) => encodeURIComponent(name).replaceAll("%20", "+");
const read = (part: string) => { try { return decodeURIComponent(part.replaceAll("+", " ")); } catch { return ""; } };

export function addressOf({ scan, page, library: l, home }: Place): string {
  if (scan) return SCAN;
  if (page === "share" && l) return `#/library/${write(l.room)}/sharing`;
  if (page) return `#/${page}`;
  if (l) return `#/${l.from ? `shared/${write(l.from)}` : `library/${write(l.room)}`}${l.bookcase ? `/${l.bookcase}` : ""}`;
  if (home.mode === "plan") return "#/plan";
  if (home.mode === "libraries" && !home.text.trim()) return "";
  const q = new URLSearchParams();
  if (home.text) q.set("q", home.text);
  if (home.by !== "title") q.set("by", home.by);
  if (home.only) q.set(home.only, "yes");
  return `#/catalogue${q.size ? `?${q}` : ""}`;
}

// What an address asks for. The main screen, if it makes no sense.
const ORDERS: readonly string[] = ["title", "author", "category", "year", "room", "owner"] satisfies HomeState["by"][];
export function placeIn(address: string): Place {
  const [path, query] = address.replace(/^#\/?/, "").split("?"), [first, second = "", third = ""] = path.split("/");
  const page = PAGES.find(p => p === first), name = read(second), bookcase = /^[1-9]\d*$/.test(third) ? +third : undefined;
  if (page) return { page, home: HOME };
  if (first === "library" && name) return { library: { room: name, bookcase }, page: third === "sharing" ? "share" : null, home: HOME };
  if (first === "shared" && name) return { library: { room: "", from: name, bookcase }, home: HOME };
  if (first === "plan") return { home: { ...HOME, mode: "plan" } };
  if (first !== "catalogue") return { home: HOME };
  const q = new URLSearchParams(query), by = q.get("by") ?? "";
  if (q.has("out")) return { page: "loans", home: HOME }; // where these were before they had a screen of their own
  return { home: { mode: "catalogue", text: q.get("q") ?? "", by: ORDERS.includes(by) ? by as HomeState["by"] : "title", only: q.has("unclear") ? "unclear" : null } };
}

// Without what can change while a screen stays open: the bookshelf, or what is searched for.
export const screenOf = (address: string) => address.replace(/\?.*$/, "").replace(/\/\d+$/, "");
// How the browser's history follows from one address to the next. Returning to where the user came from goes back there, so that
// the browser's own Back never has to retrace it. A scan leaves no entry behind, since it can't be opened again.
export function moveTo(next: string, now: string, before?: string): "back" | "replace" | "push" {
  if (next === before) return "back";
  return now === SCAN || screenOf(next) === screenOf(now) ? "replace" : "push";
}

interface Entry { depth: number; before?: string } // kept by the browser with each address: how far in it is, and the one it was opened from
const entry = () => history.state as Entry | null;

/* Keeps the address in step with the screen, both ways. "address" is null until there is a screen to show.
   "onMove" shows what the browser went to, or gives false to stay. */
export function usePlace(address: string | null, onMove: (address: string) => boolean) {
  const now = useRef<string>(null), depth = useRef(0), astray = useRef(false), move = useRef(onMove), [, again] = useState(0);
  move.current = onMove;
  useEffect(() => {
    if (address === null || address === now.current) return;
    const before = entry()?.before, how = now.current === null || astray.current ? "replace" : moveTo(address, now.current, before);
    const url = address || location.pathname + location.search;
    if (now.current === null) depth.current = entry()?.depth ?? 0;
    astray.current = false;
    try {
      if (how === "back") { history.back(); depth.current--; }
      else if (how === "replace") history.replaceState({ depth: depth.current, before }, "", url);
      else history.pushState({ depth: ++depth.current, before: now.current }, "", url);
      now.current = address;
    } catch { /* Safari allows 100 changes in half a minute. The next one puts it right */ }
  });
  useEffect(() => {
    history.scrollRestoration = "manual"; // every screen starts at its top
    const moved = () => {
      const to = location.hash;
      if (now.current === null || to === now.current || linkIn(to)) return; // main.tsx opens a public link
      if (!move.current(to)) {
        const away = depth.current - (entry()?.depth ?? depth.current);
        if (away) history.go(away);
        return;
      }
      now.current = to;
      depth.current = entry()?.depth ?? depth.current + 1;
      astray.current = true; // if it can't be shown, the address is put right
      again(n => n + 1);
    };
    addEventListener("popstate", moved);
    return () => removeEventListener("popstate", moved);
  }, []);
  useEffect(() => { if (address !== null && address === now.current) astray.current = false; });
}

// Where someone was going when they had to sign in first. Google brings them back to the main address.
const LATER = "shelves-place";
export const keepPlace = (address: string) => { try { sessionStorage.setItem(LATER, address); } catch { /* the main screen opens */ } };
export function takePlace() {
  try {
    const address = sessionStorage.getItem(LATER);
    sessionStorage.removeItem(LATER);
    return address ?? "";
  } catch { return ""; }
}
