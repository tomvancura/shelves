import { releases, type Entry } from "../changelog.ts";
import { Panel } from "./ui.tsx";

const CHANGELOG = releases(import.meta.glob<Entry>("../changelog/*.json", { eager: true, import: "default" }));
const day = (date: string) => new Date(`${date}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/* What is new in each version of Shelves, newest first. Everyone sees this. */
export const Changelog = () => (
  <Panel>
    <p className="text-mute">You have version {CHANGELOG[0]!.version}. The first number goes up for a big step, the second for something new, and the third for a fix or a small improvement.</p>
    <ol className="mt-2 divide-y divide-line">
      {CHANGELOG.map(r => (
        <li key={r.version} className="py-4 last:pb-0">
          <p className="text-sm/[1.4] text-mute"><b className="font-semibold text-ink">Version {r.version}</b>, {day(r.date)}</p>
          <h3 className="mt-0.5">{r.title}</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 marker:text-gold">
            {r.notes.map(n => <li key={n}>{n}</li>)}
          </ul>
        </li>
      ))}
    </ol>
  </Panel>
);
