import { useState } from "react";
import { api } from "../api.ts";
import { plural, reason } from "../books.ts";
import { addresses } from "../sharing.ts";
import type { People as Lists } from "../types.ts";
import { Sure } from "./Share.tsx";
import { Button, Field, Input } from "./ui.tsx";

const list = "mt-2.5 rounded-[6px] border border-line bg-paper", item = "border-b border-line px-4 py-2.5 last:border-0";

/* Who may use Shelves at all. Only the person who runs it sees this, and they can't remove themselves. */
export function People({ people: { waiting, approved }, onChanged }: { people: Lists; onChanged: () => Promise<unknown> }) {
  const [text, setText] = useState(""), [sure, setSure] = useState(""), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const decide = async (emails: string[], yes: boolean) => {
    setBusy(true);
    setNote("");
    try {
      for (const email of emails) await api.approve(email, yes);
      await onChanged();
      setSure("");
      return true;
    } catch (e) {
      setNote(`That didn’t work (${reason(e)}). Try again.`);
      return false;
    } finally { setBusy(false); }
  };
  const add = async () => {
    const typed = addresses(text);
    if ("wrong" in typed) setNote(typed.wrong);
    else if (typed.emails.length && await decide(typed.emails, true)) setText("");
  };
  return (
    <div className="mx-auto max-w-[620px]">
      <p className="text-[15px]/[1.4] text-mute">{plural(approved.length, "person", "people")} can keep libraries and read up to 100 photos a day each, on your Claude credit. Only you see this page.</p>
      <form className="mt-4 grid grid-cols-[1fr_auto] items-end gap-2.5" onSubmit={e => { e.preventDefault(); void add(); }}>
        <Field label="Add someone by their Google address">
          <Input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="name@example.com" value={text}
            onChange={e => { setText(e.target.value); setNote(""); }} />
        </Field>
        <Button type="submit" disabled={busy || !text.trim()} className="min-w-[80px]">Add</Button>
      </form>
      <p role="status" className="mt-2.5 text-[15px]/[1.4] wrap-anywhere text-warn empty:hidden">{note}</p>
      <h3 className="mt-6">Approved</h3>
      <ul className={list}>
        {approved.map(p => (
          <li key={p.email} className={item}>
            <div className="flex min-h-11 items-center gap-3">
              <span className="min-w-0 flex-1 truncate">{p.email}</span>
              {p.manages
                ? <span className="text-[15px] text-mute">You</span>
                : <button type="button" aria-label={`Remove ${p.email}`} className="min-h-11 flex-none text-[15px] font-semibold underline underline-offset-3" onClick={() => setSure(sure === p.email ? "" : p.email)}>Remove</button>}
            </div>
            {sure === p.email && <Sure text="They can’t open Shelves, and what they shared stops showing. Their books are kept." yes="Remove" busy={busy} onNo={() => setSure("")} onYes={() => decide([p.email], false)} />}
          </li>
        ))}
      </ul>
      {waiting.length > 0 && <>
        <h3 className="mt-7">Invited, not approved</h3>
        <p className="mt-0.5 text-[15px]/[1.4] text-mute">Someone shared a library with them. They can’t open Shelves unless you add them.</p>
        <ul className={list}>
          {waiting.map(p => (
            <li key={p.email} className={`${item} flex min-h-11 items-center gap-3`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{p.email}</span>
                <span className="block text-sm/[1.3] text-mute">Invited by {p.yours ? "you" : p.by}</span>
              </span>
              <Button aria-label={`Add ${p.email}`} disabled={busy} className="flex-none" onClick={() => decide([p.email], true)}>Add</Button>
            </li>
          ))}
        </ul>
      </>}
    </div>
  );
}
