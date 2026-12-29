import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { countBooks, plural, reason, type Row } from "../books.ts";
import { fileName, saveFile, toCsv, toZip } from "../export.ts";
import { Button, Buttons, Panel } from "./ui.tsx";

async function load(path: string) {
  const url = await api.sharedPhotoUrl(path);
  try { return await (await fetch(url)).blob(); } finally { URL.revokeObjectURL(url); }
}

/* A file of the user's books, with or without the photos of their rows */
export function Download({ rows, name }: { rows: Row[]; name: string }) {
  const photos = new Set(rows.map(r => r.photo).filter(Boolean)).size;
  const [done, setDone] = useState<number>(), [ready, setReady] = useState<{ file: File; missing: number }>(), [note, setNote] = useState("");
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const save = (file: File) => saveFile(file).catch(e => setNote(`Couldn’t save the file (${reason(e)}). Try again.`));
  // Fetching the photos takes a while, and a phone only opens its share sheet straight after a tap. So the file waits for one.
  const gather = async () => {
    setDone(0);
    setNote("");
    try {
      const { file, missing } = await toZip(rows, async path => {
        if (!here.current) throw new Error("left"); // nobody is waiting for the rest
        return load(path);
      }, n => { if (here.current) setDone(n); });
      if (missing === photos) setNote("Couldn’t get the photos. Check your connection and try again.");
      else setReady({ file: new File([file], fileName(name, "zip"), { type: "application/zip" }), missing });
    } catch (e) { setNote(`Couldn’t make the file (${reason(e)}). Try again.`); }
    setDone(undefined);
  };
  const busy = done !== undefined;
  if (!countBooks(rows)) return <Panel><p className="text-mute">There are no books to download yet.</p></Panel>;
  return (
    <Panel>
      <h3>{plural(countBooks(rows), "book")}{photos > 0 && ` and ${plural(photos, "photo")}`}</h3>
      <p className="mt-1 text-mute">The list of books opens in Excel, Numbers or Google Sheets. It has one line for each book, with its place on the shelf.{photos > 0 ? " With photos, you get a ZIP file that also holds the photo of each row." : " No photos are stored for these rows."}</p>
      {ready ? <>
        <p role="status" className="mt-3">Your file is ready, {size(ready.file.size)}.{ready.missing > 0 && ` ${plural(ready.missing, "photo")} couldn’t be loaded and ${ready.missing === 1 ? "isn’t" : "aren’t"} in it.`}</p>
        <Buttons>
          <Button onClick={() => setReady(undefined)}>Choose again</Button>
          <Button look="go" onClick={() => save(ready.file)}>Save the file</Button>
        </Buttons>
      </> : (
        <Buttons>
          <Button look={photos ? "plain" : "go"} disabled={busy} onClick={() => save(new File([toCsv(rows)], fileName(name, "csv"), { type: "text/csv" }))}>Books only</Button>
          {photos > 0 && <Button look="go" disabled={busy} onClick={gather}>{busy ? `Getting photos, ${done} of ${photos}…` : "Books and photos"}</Button>}
        </Buttons>
      )}
      {note && <p role="alert" className="mt-3 text-warn">{note}</p>}
    </Panel>
  );
}
const size = (bytes: number) => bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`;
