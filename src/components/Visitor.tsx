// What someone with a public link sees: one library, to look at. It works without signing in.
import { useCallback, useEffect, useState } from "react";
import { api, PREVIEW } from "../api.ts";
import { norm, reason, rowsIn } from "../books.ts";
import { keepLater } from "../sharing.ts";
import type { SharedLibrary, Visit } from "../types.ts";
import { Library, LibraryBar, type LibraryState } from "./Library.tsx";
import { Gate, Shell } from "./Shell.tsx";

const openShelves = () => location.assign(location.pathname);
const never = async () => false, nothing = () => {};

export function Visitor({ link }: { link: string }) {
  const [message, say] = useState("Opening the library…"), [visit, setVisit] = useState<Visit | null>(), [failed, setFailed] = useState(false);
  const [place, setPlace] = useState<LibraryState | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(() => api.visit(link).then(v => {
    setVisit(v);
    if (v) setPlace(p => p ?? { room: norm(v.room), bookcase: rowsIn(v.shelves, norm(v.room))[0]?.bookcase ?? 1, pick: null });
  }), [link]);
  useEffect(() => {
    if (PREVIEW) document.title = "Shelves preview";
    load().then(() => say(""), () => { setFailed(true); say(""); });
    // Coming back shows what has changed since, or that the link has ended. If that fails, what was there stays.
    const back = () => { if (document.visibilityState === "visible") load().then(() => setFailed(false), nothing); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  // The app itself keeps it, once the visitor is signed in.
  const keep = async () => {
    setBusy(true);
    keepLater(link);
    try {
      if (await api.currentUser()) openShelves();
      else await api.signIn();
    } catch (e) {
      keepLater(null);
      say(`Couldn’t start sign-in (${reason(e)}).`);
      setBusy(false);
    }
  };
  const library: SharedLibrary | null = visit ? { ...visit, id: link, role: "viewer", folder: "", email: "", photos: false, fresh: false } : null;
  return (
    <Shell message={message} onTitle={openShelves}
      bar={library && place && <LibraryBar shelves={library.shelves} name={library.room} shared={library} state={place} photos={false} onState={setPlace} onPhotos={nothing} />}>
      {library && place
        ? (
          <Library shelves={library.shelves} shared={library} state={place} photos={false} onState={setPlace} say={say} onSave={never} onRemove={nothing} onShare={nothing} onLeave={nothing} onEnd={nothing}
            keep={<button type="button" disabled={busy} className="min-h-11 flex-none font-semibold text-ink underline underline-offset-3 disabled:opacity-45" onClick={visit!.mine ? openShelves : keep}>{visit!.mine ? "Open my Shelves" : "Keep in my Shelves"}</button>} />
        )
        : failed ? <Gate title="Couldn’t open the library" text="Check your connection and try again." button="Try again" act={() => location.reload()} />
        : visit === null && <Gate title="This link has stopped working" text="The library isn’t public any more, or its link was replaced. Ask its owner for a new one." />}
    </Shell>
  );
}
