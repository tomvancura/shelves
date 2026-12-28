import { useState, type ReactNode } from "react";
import { api } from "../api.ts";
import { plural, reason } from "../books.ts";
import type { People as Lists } from "../types.ts";
import { Sure } from "./Share.tsx";
import { Button, Buttons } from "./ui.tsx";

const list = "mt-2.5 rounded-[6px] border border-line bg-paper", item = "border-b border-line px-4 py-2.5 last:border-0";
const link = "min-h-11 flex-none text-[15px] font-semibold underline underline-offset-3";

/* Who may use Shelves at all. Only the person who runs it sees this. */
export function People({ people: { waiting, approved, declined }, onChanged }: { people: Lists; onChanged: () => Promise<unknown> }) {
  const [sure, setSure] = useState(""), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const decide = async (email: string, yes: boolean) => {
    setBusy(true);
    setNote("");
    try {
      await api.approve(email, yes);
      await onChanged();
      setSure("");
    } catch (e) {
      setNote(`That didn’t work (${reason(e)}). Try again.`);
    }
    setBusy(false);
  };
  const section = (title: string, about: string, rows: ReactNode) => (
    <section className="mb-7">
      <h3>{title}</h3>
      {about && <p className="mt-0.5 text-[15px]/[1.4] text-mute">{about}</p>}
      <ul className={list}>{rows}</ul>
    </section>
  );
  return (
    <div className="mx-auto max-w-[620px]">
      <p role="status" className="mb-4 text-warn empty:hidden">{note}</p>
      {waiting.length > 0 && section("Waiting for you", "", waiting.map(p => (
        <li key={p.email} className={item}>
          <span className="block truncate">{p.email}</span>
          <span className="block text-sm/[1.3] text-mute">Invited by {p.yours ? "you" : p.by}</span>
          <Buttons className="mt-2"><Button disabled={busy} onClick={() => decide(p.email, false)}>Decline</Button><Button look="go" disabled={busy} onClick={() => decide(p.email, true)}>Approve</Button></Buttons>
        </li>
      )))}
      {section("Approved", `${plural(approved.length, "person", "people")} can keep libraries and read up to 100 photos a day each, on your Claude credit. Only you see this page.`, approved.map(p => (
        <li key={p.email} className={item}>
          <div className="flex min-h-11 items-center gap-3">
            <span className="min-w-0 flex-1 truncate">{p.email}</span>
            {p.manages ? <span className="text-[15px] text-mute">You</span> : <button type="button" aria-label={`Remove ${p.email}`} className={link} onClick={() => setSure(sure === p.email ? "" : p.email)}>Remove</button>}
          </div>
          {sure === p.email && <Sure text="They can’t open Shelves, and what they shared stops showing. Their books are kept." yes="Remove" busy={busy} onNo={() => setSure("")} onYes={() => decide(p.email, false)} />}
        </li>
      )))}
      {declined.length > 0 && section("Declined or removed", "Inviting them again doesn’t ask you again.", declined.map(email => (
        <li key={email} className={`${item} flex min-h-11 items-center gap-3`}>
          <span className="min-w-0 flex-1 truncate">{email}</span>
          <button type="button" aria-label={`Approve ${email}`} disabled={busy} className={link} onClick={() => decide(email, true)}>Approve</button>
        </li>
      )))}
    </div>
  );
}
