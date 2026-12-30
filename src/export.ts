// Books as a CSV file, which Excel, Numbers and Google Sheets open as a table, in a ZIP with the photos of their rows.
import { googleUrl, recordUrl } from "./lookup.ts";
import { norm, rowsIn, YOURS } from "./books.ts";
import type { Shelf, SharedLibrary } from "./types.ts";
import { zip, type Packed } from "./zip.ts";

const COLUMNS = ["Owner", "Library", "Bookshelf", "Row", "Book", "Title", "Author", "Category", "Year", "Unclear", "Link", "Photo"]; // Book: counted from the left

function cell(value: string | number | undefined) {
  let text = String(value ?? "");
  // A spreadsheet would run a title such as "=1+1" as a formula, and an editor of the library may have typed it. An apostrophe makes it text.
  if (typeof value === "string" && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// A row, with its owner's name if it is someone else's.
export type Owned = Shelf & { owner?: string };
// The rows of a library that someone shared, without the photos if the user may not see them.
export const sharedRows = (l: SharedLibrary): Owned[] => rowsIn(l.shelves, norm(l.room)).map(r => ({ ...r, owner: l.owner, photo: l.photos ? r.photo : "" }));
// One line for each book, in the order they stand. "photos" has the name of each photo's file, by its path in storage.
export function toCsv(rows: Owned[], photos: Map<string, string>) {
  const books = rows.flatMap(row => row.books.map((b, i) => [
    row.owner ?? YOURS, row.room, row.bookcase, row.shelf, i + 1, b.title, b.author, b.category, b.year, b.unclear ? "yes" : "", b.ol ? recordUrl(b.ol) : b.gb ? googleUrl(b.gb) : "", photos.get(row.photo),
  ]));
  return "\ufeff" + [COLUMNS, ...books].map(line => line.map(cell).join(",") + "\r\n").join(""); // without the mark at the start, Excel garbles accents
}

// The books and every photo that "load" can get. The others are counted in "missing".
export async function toZip(rows: Owned[], load: (path: string) => Promise<Blob>, onPhoto: (done: number) => void) {
  const files: Packed[] = [], names = new Map<string, string>(), taken = new Set<string>();
  let done = 0, missing = 0;
  for (const row of rows) {
    if (!row.photo || names.has(row.photo)) continue;
    try {
      const data = await load(row.photo), base = `photos/${clean(row.owner ? `${row.room} (${row.owner})` : row.room) || "Library"}, bookshelf ${row.bookcase}, row ${row.shelf}`;
      let name = `${base}.jpg`;
      for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} (${n}).jpg`; // "A/B" and "A:B" are both "A B"
      taken.add(name.toLowerCase());
      names.set(row.photo, name);
      files.push({ name, data });
    } catch { missing++; }
    onPhoto(++done);
  }
  return { file: await zip([{ name: "Books.csv", data: new Blob([toCsv(rows, names)]) }, ...files]), missing };
}

// Without what a file's name can't have.
const clean = (name: string) => name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").replace(/\s+/g, " ").replace(/^[ .]+/, "").trim();
// Such as "Study 2026-12-29.zip".
export function fileName(name: string, day = new Date()) {
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  return `${clean(name) || "Shelves"} ${date}.zip`;
}

// Whether this is a phone or tablet that can hand a file to its share sheet.
export const sharesFiles = (file: File) => matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [file] });
// Hands the file over: by the share sheet on a phone, where an app on the home screen may not be able to download, and as a download elsewhere.
// A phone allows it only straight after a tap.
export async function saveFile(file: File) {
  if (sharesFiles(file)) {
    try { return await navigator.share({ files: [file] }); } catch (e) {
      if ((e as Error).name === "AbortError") return; // they closed it
    }
  }
  const url = URL.createObjectURL(file), link = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // a phone may read it late
}
