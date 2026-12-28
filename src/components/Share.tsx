import { useState, type ReactNode } from "react";
import { api } from "../api.ts";
import { plural, reason } from "../books.ts";
import { addresses, invitation } from "../sharing.ts";
import type { Person, Sharing } from "../types.ts";
import { Button, Buttons, Field, Input, Panel } from "./ui.tsx";

interface Props {
  sharing: Sharing;
  mine?: string; // the owner's address
  manages: boolean;
  onChanged: () => Promise<unknown>; // loads who may look again
}

/* Who may look at one library */
export function Share({ sharing: { id, room, photos, people }, mine, manages, onChanged }: Props) {
  const [chosen, setChosen] = useState(people.length > 0), [stopping, setStopping] = useState(false);
  const [text, setText] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  // Makes one change at a time, and says so if it fails.
  const run = async (change: () => Promise<unknown>) => {
    setBusy(true);
    setNote("");
    try {
      await change();
      await onChanged();
      return true;
    } catch (e) {
      setNote(`That didn’t work (${reason(e)}). Try again.`);
      return false;
    } finally { setBusy(false); }
  };
  const add = async () => {
    const typed = addresses(text, mine);
    if ("wrong" in typed) setNote(typed.wrong);
    else if (typed.emails.length && await run(() => api.share(id, typed.emails))) setText("");
  };
  const stop = async () => { if (await run(() => api.stopSharing(id))) { setStopping(false); setChosen(false); } };
  const invite = async () => {
    const message = invitation(room, location.origin + location.pathname);
    try {
      if (navigator.share) await navigator.share({ text: message });
      else {
        await navigator.clipboard.writeText(message);
        setNote("The invitation is copied. Paste it into a message to them.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote(`Send them this yourself: ${message}`);
    }
  };
  const choice = (on: boolean, title: string, about: string, act: () => void) => (
    <button type="button" role="radio" aria-checked={on} disabled={busy} onClick={act} className={`grid w-full grid-cols-[22px_1fr] gap-3.5 border-b border-line px-4 py-3 text-left last:border-0 ${on ? "bg-hi" : ""}`}>
      <span className={`mt-0.5 size-[22px] rounded-full border-2 ${on ? "border-[#8a6826] bg-gold shadow-[inset_0_0_0_4px_var(--color-paper)]" : "border-line"}`} />
      <span><b className="block text-[17px]/[1.3]">{title}</b><span className="block text-[15px]/[1.35] text-mute">{about}</span></span>
    </button>
  );
  return (
    <section className="mx-auto max-w-[620px]">
      <div role="radiogroup" aria-label="Who can see this library" className="overflow-hidden rounded-[6px] border border-line bg-paper shadow-[0_1px_2px_#0002,0_6px_18px_#0002]">
        {choice(!chosen, "Private", "Only you.", () => people.length ? setStopping(true) : setChosen(false))}
        {choice(chosen, "Specific people", "People you add by email. They sign in with Google.", () => { setStopping(false); setChosen(true); })}
      </div>
      {stopping && (
        <Ask title="Stop sharing?" no="Keep sharing" yes="Make private" busy={busy} onNo={() => setStopping(false)} onYes={stop}>
          {plural(people.length, "person loses", "people lose")} access at once. To share again, you start afresh.
        </Ask>
      )}
      {chosen && !stopping && <>
        <form className="mt-5 grid grid-cols-[1fr_auto] items-end gap-2.5" onSubmit={e => { e.preventDefault(); void add(); }}>
          <Field label="Add someone by email">
            <Input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="name@example.com" value={text}
              onChange={e => { setText(e.target.value); setNote(""); }} />
          </Field>
          <Button type="submit" disabled={busy || !text.trim()} className="min-w-[80px]">Add</Button>
        </form>
      </>}
      <p role="status" className="mt-2.5 text-[15px]/[1.4] wrap-anywhere text-warn empty:hidden">{note}</p>
      {chosen && !stopping && people.length > 0 && <>
        <ul className="mt-3 rounded-[6px] border border-line bg-paper">
          {people.map(p => (
            <Viewer key={p.email} person={p} busy={busy} onRemove={() => run(() => api.stopSharing(id, p.email))}
              onApprove={manages ? () => run(() => api.approve(p.email, true)) : undefined} />
          ))}
        </ul>
        <Buttons><Button look="go" onClick={invite}>Send an invitation</Button></Buttons>
        <label className="mt-5 flex items-center gap-3.5">
          <span className="flex-1"><b className="block">They can see shelf photos</b><span className="block text-[15px]/[1.35] text-mute">Photos can show more than books.</span></span>
          <input type="checkbox" className="size-6 accent-[#1e4334]" disabled={busy} checked={photos} onChange={e => run(() => api.showPhotos(id, e.target.checked))} />
        </label>
        <p className="mt-5 text-[15px]/[1.45] text-mute">They can only look, and they see your name and email address. Rows you add later are shared too.</p>
      </>}
    </section>
  );
}

function Viewer({ person: { email, opened, approved }, busy, onApprove, onRemove }: { person: Person; busy: boolean; onApprove?: () => void; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <li className="border-b border-line px-4 py-2 last:border-0">
      <div className="flex min-h-11 items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate">{email}</span>
          <span className="block text-sm/[1.3] text-mute">{!approved ? onApprove ? "Not approved for Shelves yet" : "Waiting to be approved for Shelves" : opened ? "Has opened it" : "Hasn’t opened it yet"}</span>
        </span>
        <button type="button" aria-label={`Remove ${email}`} className="min-h-11 flex-none text-[15px] font-semibold underline underline-offset-3" onClick={() => setSure(!sure)}>Remove</button>
      </div>
      {sure
        ? <Sure text="They lose access at once." yes="Remove" busy={busy} onNo={() => setSure(false)} onYes={onRemove} />
        : !approved && onApprove && (
          <div className="pb-1.5">
            <p className="text-[15px]/[1.4] text-mute">Once approved, they can see this library, keep their own and read photos on your Claude credit.</p>
            <Button className="mt-2" disabled={busy} onClick={onApprove}>Approve</Button>
          </div>
        )}
    </li>
  );
}

interface AskProps { no: string; yes: string; busy: boolean; onNo: () => void; onYes: () => void }
const Ask = ({ title, children, no, yes, busy, onNo, onYes }: AskProps & { title: string; children: ReactNode }) => (
  <Panel className="mt-3.5 border-t-3 border-t-gold">
    <h3>{title}</h3>
    <p className="mt-1 text-[15px]/[1.4] text-mute">{children}</p>
    <Buttons><Button onClick={onNo}>{no}</Button><Button look="go" disabled={busy} onClick={onYes}>{yes}</Button></Buttons>
  </Panel>
);
export const Sure = ({ text, no = "Keep", yes, busy, onNo, onYes }: Omit<AskProps, "no"> & { text: string; no?: string }) => (
  <div className="pb-1.5">
    <p className="text-[15px]/[1.4] text-mute">{text}</p>
    <Buttons className="mt-2"><Button onClick={onNo}>{no}</Button><Button look="go" disabled={busy} onClick={onYes}>{yes}</Button></Buttons>
  </div>
);
