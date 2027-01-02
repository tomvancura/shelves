// Shows a row's small copy first, and the full photo once the row has been on screen for a moment.
import { useEffect, useState, type RefObject } from "react";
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

// The address of the picture to show now, if there is one yet.
export function usePhoto(photo: string, shared: boolean, box: RefObject<HTMLElement | null>, say: (text: string) => void) {
  const near = useSeen(box, "1200px", 0), looked = useSeen(box, "0px", DWELL);
  const [small, setSmall] = useState<{ of: string; url: string | null }>(), [full, setFull] = useState<{ of: string; url: string }>();
  const first = small?.of === photo ? small.url : undefined; // null: it has no small copy

  useEffect(() => {
    if (!near) return;
    let gone = false, copy = "";
    const done = (url: string | null) => { if (!gone) setSmall({ of: photo, url }); };
    (shared ? api.sharedPhotoUrl(photo, true).then(u => copy = u ?? "") : api.photoUrl(photo, true)).then(u => {
      if (gone) URL.revokeObjectURL(copy); else done(u || null);
    }, () => done(null));
    return () => { gone = true; URL.revokeObjectURL(copy); };
  }, [photo, near, shared]);

  useEffect(() => {
    if (!looked || first === undefined) return;
    let gone = false, copy = "";
    const loader = new Image();
    loader.fetchPriority = "low"; // behind the small copies
    (async () => {
      // An older photo of one's own is fetched whole, to make the small copy from it.
      const whole = shared || !first, url = whole ? copy = (await api.sharedPhotoUrl(photo))! : (await api.photoUrl(photo))!;
      if (gone) return URL.revokeObjectURL(copy);
      if (!first && !shared) fetch(url).then(r => r.blob()).then(b => makeSmall(photo, b), () => {});
      loader.src = url;
      await loader.decode(); // so that it takes the small copy's place at once
      if (!gone) setFull({ of: photo, url });
    })().catch(() => { if (!gone && !first) say("Couldn’t load the photo. Check your connection."); });
    return () => { gone = true; loader.src = ""; URL.revokeObjectURL(copy); };
  }, [photo, looked, first, shared, say]);

  return full?.of === photo ? full.url : first ?? undefined;
}
