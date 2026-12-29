import { useCallback, useEffect, useState } from "react";
import { api } from "../api.ts";
import { plural, reason } from "../books.ts";
import type { Costs as Loaded, Scan, Searches } from "../types.ts";
import { when } from "./Changes.tsx";
import { Button, toTop } from "./ui.tsx";

const PAGE = 30, GOOGLE_LIMIT = 1000; // searches a day
const list = "mt-2.5 rounded-[6px] border border-line bg-paper", item = "flex items-center gap-4 border-b border-line px-4 py-2.5 last:border-0";
const usd = (n: number, digits = 2) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
const date = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const total = (n: number) => n > 0 && n < .005 ? "under $0.01" : usd(n);
const what = ({ kind, books }: Scan) => books === null ? "Unusable answer" : kind === "row" ? `Row of ${plural(books, "book")}` : `Split into ${plural(books, "book")}`;

/* How much of Google's daily limit is used. Open Library has none. */
function SearchUsage({ usage }: { usage: Searches | "failed" }) {
  return (
    <>
      <h3 className="mt-7">Catalogue searches</h3>
      {usage === "failed" ? <p className="mt-1 text-mute">Couldn’t load the count of searches. Open this page again to retry.</p>
        : !usage.since ? <p className="mt-1 text-mute">No Google Books searches counted yet.</p> : (
          <dl className="mt-2.5 grid grid-cols-2 rounded-[6px] border border-line bg-paper *:px-4 *:py-3.5">
            <div>
              <dt className="text-sm/[1.3] text-mute">Google Books today</dt>
              <dd className="mt-1 font-serif text-[26px]/[1.2]">{usage.today.toLocaleString("en-US")}</dd>
              <dd className="text-sm/[1.3] text-mute">of {GOOGLE_LIMIT.toLocaleString("en-US")} allowed</dd>
              <dd aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, usage.today / GOOGLE_LIMIT * 100)}%` }} /></dd>
            </div>
            <div className="border-l border-line">
              <dt className="text-sm/[1.3] text-mute">Last 30 days</dt>
              <dd className="mt-1 font-serif text-[26px]/[1.2]">{usage.month.toLocaleString("en-US")}</dd>
              <dd className="text-sm/[1.3] text-mute">{usage.busiest.toLocaleString("en-US")} on the busiest day</dd>
            </div>
          </dl>
        )}
      <p className="mt-2.5 text-[15px]/[1.4] text-mute">
        These are Shelves’ own counts, not Google’s{usage !== "failed" && usage.since && `, and start on ${date(`${usage.since}T12:00`)}`}. Google’s day starts at midnight Pacific time. Open Library needs no key and gives no daily limit, only one search a second, which Shelves keeps to.
      </p>
    </>
  );
}

/* What reading photos has cost, by person and scan by scan. Only the person who runs Shelves sees this. */
export function Costs({ say }: { say: (text: string) => void }) {
  const [costs, setCosts] = useState<Loaded>(), [searches, setSearches] = useState<Searches | "failed">(), [more, setMore] = useState(false), [busy, setBusy] = useState(false);
  const load = useCallback(async (sofar: Scan[]) => {
    setBusy(true);
    try {
      const next = await api.loadCosts(PAGE, sofar.at(-1)?.id);
      setCosts({ ...next, scans: [...sofar, ...next.scans] });
      setMore(next.scans.length === PAGE);
    } catch (e) {
      say(`Couldn’t load the costs (${reason(e)}). Try again.`);
      toTop();
    }
    setBusy(false);
  }, [say]);
  useEffect(() => { void load([]); }, [load]);
  useEffect(() => { api.loadSearches().then(setSearches, () => setSearches("failed")); }, []);

  if (!costs) return null;
  const { since, unpriced, people, scans } = costs;
  if (!since) return (
    <div className="mx-auto max-w-[620px]">
      <p className="text-mute">Nothing yet. Each scan from now on is listed here with its cost.</p>
      {searches && <SearchUsage usage={searches} />}
    </div>
  );
  const sum = (key: "month" | "month_scans" | "total" | "scans") => people.reduce((n, p) => n + p[key], 0);
  return (
    <div className="mx-auto max-w-[620px]">
      <dl className="grid grid-cols-2 rounded-[6px] border border-line bg-paper *:px-4 *:py-3.5">
        {([["Last 30 days", sum("month"), sum("month_scans")], [`Since ${date(since)}`, sum("total"), sum("scans")]] as const).map(([name, dollars, n]) => (
          <div key={name} className="border-line last:border-l">
            <dt className="text-sm/[1.3] text-mute">{name}</dt>
            <dd className="mt-1 font-serif text-[26px]/[1.2]">{total(dollars)}</dd>
            <dd className="text-sm/[1.3] text-mute">{plural(n, "scan")}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2.5 text-[15px]/[1.4] text-mute">Only you see this page. Costs are worked out from what Claude reports for each scan. A scan that times out isn’t counted.{unpriced > 0 && ` ${plural(unpriced, "scan")} used a model without a known price, so the totals leave ${unpriced === 1 ? "it" : "them"} out.`}</p>
      <h3 className="mt-6">By person</h3>
      <ul className={list}>
        {people.map((p, i) => (
          <li key={p.email ?? i} className={item}>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{p.name ?? "Deleted accounts"}</span>
              {p.email && p.email !== p.name && <span className="block truncate text-sm/[1.3] text-mute">{p.email}</span>}
            </span>
            <span className="flex-none text-right tabular-nums">
              <span className="block font-semibold">{total(p.total)}</span>
              <span className="block text-sm/[1.3] text-mute">{plural(p.scans, "scan")}</span>
            </span>
          </li>
        ))}
      </ul>
      {searches && <SearchUsage usage={searches} />}
      <h3 className="mt-7">Each scan</h3>
      <ul className={list}>
        {scans.map(s => (
          <li key={s.id} className={item}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{what(s)}</span>
              <span className="block text-sm/[1.3] wrap-anywhere text-mute">{s.by ?? "Deleted account"}, {when(s.at)}</span>
            </span>
            <span className="flex-none tabular-nums">{s.dollars === null ? "Unknown" : usd(s.dollars, 3)}</span>
          </li>
        ))}
      </ul>
      {more && <Button className="mt-3 w-full" disabled={busy} onClick={() => load(scans)}>Show older scans</Button>}
    </div>
  );
}
