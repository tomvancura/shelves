// Shows a row's small copy first, and the full photo once the row has been on screen for a moment.
import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { api } from "../api.ts";

const DWELL = 200; // so that scrolling past a row doesn't fetch its full photo

// Small copies are made one at a time, so that a bookshelf full of older photos doesn't keep a phone busy.
let making: Promise<unknown> = Promise.resolve();
const makeSmall = (photo: string, full: Blob) => { making = making.then(() => api.addSmall(photo, full)).catch(() => {}); }; // it is tried again next time

// Whether the box has come within "margin" of being in sight, and stayed for "wait".
function useSeen(box: RefObject<HTMLElement | null>, margin: string, wait: number) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    let timer = 0;
    // The bookshelves scroll inside the page. Only scrollMargin reaches past their edges, and a browser without it waits until the row is in sight.
    const observer = new IntersectionObserver(entries => {
      clearTimeout(timer);
      if (entries.at(-1)!.isIntersecting) timer = window.setTimeout(() => { setSeen(true); observer.disconnect(); }, wait);
    }, { rootMargin: margin, scrollMargin: margin });
    observer.observe(box.current);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [box, margin, wait]);
  return seen;
}

// The full photos that rows on the page have loaded, for showing one of them full screen at once.
const loaded = new Map<string, string>();

// The photo that is being fetched to fill the screen. Until it is there, the other full photos stop, and then start again.
let urgent = "";
const waiting = new Set<() => void>();
const hurry = (photo: string) => { urgent = photo; waiting.forEach(tell => tell()); };
const useUrgent = () => useSyncExternalStore(tell => { waiting.add(tell); return () => waiting.delete(tell); }, () => urgent);

// The address of the picture to show now, if there is one yet. "large" fills the screen, so its full photo comes first and waits for nothing.
export function usePhoto(photo: string, shared: boolean, large: boolean, box: RefObject<HTMLElement | null>, say: (text: string) => void) {
  const near = useSeen(box, "1200px", 0), looked = useSeen(box, "0px", DWELL);
  const [small, setSmall] = useState<{ of: string; url: string | null }>(), [full, setFull] = useState<{ of: string; url: string }>();
  const [had] = useState(() => large && loaded.has(photo) ? { of: photo, url: loaded.get(photo)! } : undefined), ready = had?.of === photo;
  const first = small?.of === photo ? small.url : undefined; // null: it has no small copy
  const make = !large && !shared && first === null, other = useUrgent();
  // One that has been loaded stays. A download of a shared photo, or to make a small copy, can't be stopped, so it goes on.
  const held = !!other && other !== photo && full?.of !== photo && !shared && !make;
  const start = large ? !ready : looked && first !== undefined && !held;

  useEffect(() => {
    if (!near || ready) return;
    let gone = false, copy = "";
    const done = (url: string | null) => { if (!gone) setSmall({ of: photo, url }); };
    (shared ? api.sharedPhotoUrl(photo, true).then(u => copy = u ?? "") : api.photoUrl(photo, true)).then(u => {
      if (gone) URL.revokeObjectURL(copy); else done(u || null);
    }, () => done(null));
    return () => { gone = true; URL.revokeObjectURL(copy); };
  }, [photo, near, shared, ready]);

  useEffect(() => {
    if (!start) return;
    let gone = false, copy = "", url = "";
    if (large) hurry(photo);
    const loader = new Image();
    loader.fetchPriority = large ? "high" : "low"; // behind the small copies
    (async () => {
      // An older photo of one's own is fetched whole, to make the small copy from it.
      url = shared || make ? copy = (await api.sharedPhotoUrl(photo))! : (await api.photoUrl(photo))!;
      if (gone) return URL.revokeObjectURL(copy);
      if (make) fetch(url).then(r => r.blob()).then(b => makeSmall(photo, b), () => {});
      loader.src = url;
      await loader.decode(); // so that it takes the small copy's place at once
      if (gone) return;
      setFull({ of: photo, url });
      if (!large) loaded.set(photo, url);
    })().catch(() => { if (!gone && (large || make)) say("Couldn’t load the photo. Check your connection."); }).finally(() => { if (large && !gone) hurry(""); });
    return () => { gone = true; if (large) hurry(""); loader.src = ""; if (loaded.get(photo) === url) loaded.delete(photo); URL.revokeObjectURL(copy); };
  }, [photo, start, make, shared, large, say]);

  if (ready) return had!.url;
  return full?.of === photo ? full.url : first ?? undefined;
}
