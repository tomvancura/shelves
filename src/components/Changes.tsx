import { useCallback, useEffect, useState } from "react";
import { api } from "../api.ts";
import { reason, where } from "../books.ts";
import { describe, laterChanges, rowOf } from "../changes.ts";
import type { Change } from "../types.ts";
import { Button, Panel, toTop } from "./ui.tsx";

const PAGE = 30;
export const when = (at: string) => new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/* What was added, changed and removed in the last 30 days, newest first */
export function Changes({ onUndo, say }: { onUndo: (change: Change) => Promise<void>; say: (text: string) => void }) {
  const [changes, setChanges] = useState<Change[]>(), [more, setMore] = useState(false), [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<number>(); // the change whose undoing would undo later ones too
  const load = useCallback(async (sofar: Change[]) => {
    try {
      const next = await api.loadChanges(PAGE, sofar.at(-1)?.id);
      setChanges([...sofar, ...next]);
      setMore(next.length === PAGE);
    } catch (e) {
      say(`Couldn’t load the changes (${reason(e)}). Try again.`);
      toTop();
    }
  }, [say]);
  useEffect(() => { void load([]); }, [load]);

  const undo = async (change: Change) => {
    setBusy(true);
    setSure(undefined);
    try {
      await onUndo(change);
      say(`Undone: ${where(rowOf(change))}.`);
      await load([]);
    } catch (e) {
      say(`Couldn’t undo this (${reason(e)}). Try again.`);
    }
    toTop();
    setBusy(false);
  };
  if (!changes) return null;
  return (
    <Panel>
      <p className="text-mute">{changes.length ? "Changes are kept for 30 days. An undo is a change too, so it can be undone." : "Nothing has changed in the last 30 days."}</p>
      <ul className="mt-2 divide-y divide-line">
        {changes.map(c => {
          const later = laterChanges(changes, c);
          return (
            <li key={c.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p className="font-semibold">{describe(c)}</p>
                <p className="text-[15px]/[1.4] text-mute">{where(rowOf(c))}<br />{when(c.at)}{c.by && <>, by <b className="font-semibold text-ink">{c.by}</b></>}</p>
                {sure === c.id && <p role="alert" className="mt-1 text-[15px]/[1.4] text-warn">This row has changed since. Undoing this puts it back as it was before this change, so {later === 1 ? "the later change is" : `${later} later changes are`} undone too.</p>}
              </div>
              {later !== null && (
                <Button look="link" disabled={busy} className="flex-none px-1" onClick={() => later && sure !== c.id ? setSure(c.id) : undo(c)}>{sure === c.id ? "Undo all" : "Undo"}</Button>
              )}
            </li>
          );
        })}
      </ul>
      {more && <Button className="mt-3 w-full" disabled={busy} onClick={() => load(changes)}>Show older changes</Button>}
    </Panel>
  );
}
