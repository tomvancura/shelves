// The user's books as a CSV file, which Excel, Numbers and Google Sheets open as a table.
import { googleUrl, recordUrl } from "./lookup.ts";
import { roomKeys, rowsIn } from "./books.ts";
import type { Shelves } from "./types.ts";

const COLUMNS = ["Library", "Bookshelf", "Row", "Book", "Title", "Author", "Category", "Year", "Unclear", "Link"]; // Book: counted from the left

function cell(value: string | number | undefined) {
  let text = String(value ?? "");
  // A spreadsheet would run a title such as "=1+1" as a formula, and an editor of the library may have typed it. An apostrophe makes it text.
  if (typeof value === "string" && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// One line for each book, in the order they stand. Only one library, if its room is named.
export function toCsv(shelves: Shelves, room?: string) {
  const books = (room === undefined ? roomKeys(shelves) : [room]).flatMap(r => rowsIn(shelves, r)).flatMap(row => row.books.map((b, i) => [
    row.room, row.bookcase, row.shelf, i + 1, b.title, b.author, b.category, b.year, b.unclear ? "yes" : "", b.ol ? recordUrl(b.ol) : b.gb ? googleUrl(b.gb) : "",
  ]));
  return "\ufeff" + [COLUMNS, ...books].map(line => line.map(cell).join(",") + "\r\n").join(""); // without the mark at the start, Excel garbles accents
}

// Such as "Study 2026-12-29.csv", without what a file's name can't have.
export function fileName(name: string, day = new Date()) {
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  return `${name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").replace(/\s+/g, " ").replace(/^[ .]+/, "").trim() || "Shelves"} ${date}.csv`;
}

// Hands the file over: by the share sheet on a phone, where an app on the home screen may not be able to download, and as a download elsewhere.
export async function saveFile(name: string, text: string) {
  const file = new File([text], name, { type: "text/csv" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) {
      if ((e as Error).name === "AbortError") return; // they closed it
    }
  }
  const url = URL.createObjectURL(file), link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // a phone may read it late
}
