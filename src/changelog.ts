// What changed in each version, for the Changelog page. Everyone who uses Shelves reads it, so it is written in plain words:
// what they can now do or will notice, never how it was built. Work that nobody using the app would notice is left out.
//
// Each version is its own file in changelog/, so that two pull requests never edit the same lines. To add one, create
//   changelog/<date>-<time>-<a few words>.json   such as 2026-12-31-1430-search-by-colour.json, with the time now in UTC
//   { "size": "small", "title": "Search by colour", "notes": ["One or more sentences."] }
// The newest file name is the newest version. The number is never written down: it is worked out from the sizes.
//   big    a new way of using Shelves   1.6.0 → 2.0.0
//   new    something new to use or see  2.0.0 → 2.1.0
//   small  a fix or an improvement      2.1.0 → 2.1.1
export type Size = "big" | "new" | "small";
export interface Entry { size: Size; title: string; notes: string[] }
export interface Release extends Entry { date: string; version: string }

// Puts the files in order, newest first, and gives each its date and number. Takes each file's contents by its path.
export function releases(files: Record<string, Entry>): Release[] {
  let [big, added, small] = [0, 0, 0];
  return Object.entries(files)
    .map(([path, entry]) => ({ name: path.split("/").at(-1)!, entry }))
    .sort((a, b) => a.name < b.name ? -1 : 1)
    .map(({ name, entry }) => {
      if (entry.size === "big") [big, added, small] = [big + 1, 0, 0];
      else if (entry.size === "new") [added, small] = [added + 1, 0];
      else small++;
      return { ...entry, date: name.slice(0, 10), version: `${big}.${added}.${small}` };
    })
    .reverse();
}
