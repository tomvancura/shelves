import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { countBooks, plural, reason } from "../books.ts";
import { fileName, saveFile, sharesFiles, toZip, type Owned } from "../export.ts";
import { Button, Buttons, Panel } from "./ui.tsx";

async function load(path: string) {
  const url = (await api.sharedPhotoUrl(path))!;
  try { return await (await fetch(url)).blob(); } finally { URL.revokeObjectURL(url); }
}

/* A ZIP file of books and the photos of their rows */
export function Download({ rows, name, className }: { rows: Owned[]; name: string; className?: string }) {
  const photos = new Set(rows.map(r => r.photo).filter(Boolean)).size;
  const [done, setDone] = useState<number>(), [ready, setReady] = useState<{ file: File; missing: number }>(), [note, setNote] = useState("");
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const save = (file: File) => saveFile(file).catch(e => setNote(`Couldn’t save the file (${reason(e)}). Try again.`));
  const gather = async () => {
    setDone(0);
    setNote("");
    setReady(undefined);
    try {
      const { file: data, missing } = await toZip(rows, async path => {
        if (!here.current) throw new Error("left"); // nobody is waiting for the rest
        return load(path);
      }, n => { if (here.current) setDone(n); });
      if (!here.current) return;
      const file = new File([data], fileName(name), { type: "application/zip" });
      setReady({ file, missing });
      // A phone opens its share sheet only soon after a tap. If the photos took longer, or some are missing, the file waits for another one.
      if (!missing && (!sharesFiles(file) || navigator.userActivation?.isActive)) void save(file);
    } catch (e) { setNote(`Couldn’t make the file (${reason(e)}). Try again.`); }
    setDone(undefined);
  };
  const busy = done !== undefined;
  if (!countBooks(rows)) return <Panel className={className}><p className="text-mute">There are no books to download yet.</p></Panel>;
  return (
    <Panel className={className}>
      <h3>{plural(countBooks(rows), "book")}{photos > 0 && ` and ${plural(photos, "photo")}`}</h3>
      <p className="mt-1 text-mute">You get one ZIP file{photos > 0 && " with the photo of each row"}. {photos > 0 ? "It also has" : "It has"} a list of the books and their places, which opens in Excel, Numbers or Google Sheets.</p>
      {ready && <p role="status" className="mt-3">Your file is ready, {size(ready.file.size)}.{ready.missing > 0 && ` ${plural(ready.missing, "photo")} couldn’t be loaded and ${ready.missing === 1 ? "isn’t" : "aren’t"} in it.`}</p>}
      <Buttons>
        {ready ? <>
          {ready.missing > 0 && <Button onClick={gather}>Try again</Button>}
          <Button look="go" onClick={() => save(ready.file)}>Save the file</Button>
        </> : <Button look="go" disabled={busy} onClick={gather}>{!busy ? "Download" : photos ? `Getting photos, ${done} of ${photos}…` : "Getting the books…"}</Button>}
      </Buttons>
      {note && <p role="alert" className="mt-3 text-warn">{note}</p>}
    </Panel>
  );
}
const size = (bytes: number) => bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`;
