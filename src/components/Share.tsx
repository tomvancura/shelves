import { useState, type ReactNode } from "react";
import { api } from "../api.ts";
import { plural, reason } from "../books.ts";
import { addresses, invitation, linkTo } from "../sharing.ts";
import type { Person, Role, Sharing } from "../types.ts";
import { Button, Buttons, Field, Input, Panel, Select } from "./ui.tsx";

interface Props {
  sharing: Sharing;
  mine?: string; // the owner's address
  onChanged: () => Promise<unknown>; // loads who may look again
}

type Way = "private" | "people" | "public";

/* Who may look at one library */
export function Share({ sharing: { id, room, photos, link, name, people }, mine, onChanged }: Props) {
  const [started, setStarted] = useState(false); // on "Specific people", with nobody added yet
  const way: Way = link ? "public" : people.length || started ? "people" : "private", kept = people.filter(p => p.kept).length;
  const [asking, setAsking] = useState<Way | "renew" | null>(null), [shown, setShown] = useState(name); // shown: the owner's name for visitors
  const [text, setText] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [role, setRole] = useState<Role>("viewer");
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
    else if (typed.emails.length && await run(() => api.share(id, typed.emails, role))) setText("");
  };
  const pick = (to: Way) => {
    setNote("");
    if (to === way) setAsking(null);
    else if (way === "private" && to === "people") { setAsking(null); setStarted(true); }
    else if (to === "private" && !link && !people.length) { setAsking(null); setStarted(false); }
    else setAsking(to);
  };
  // Does what was asked, once it is confirmed.
  const change = async (what: () => Promise<unknown>, then: boolean) => { if (await run(what)) { setAsking(null); setStarted(then); } };
  // Opens the phone's share sheet, or copies where there is none.
  const send = async (what: ShareData, text: string, copied: string) => {
    try {
      if (navigator.share) await navigator.share(what);
      else {
        await navigator.clipboard.writeText(text);
        setNote(copied);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote(`Send this yourself: ${text}`);
    }
  };
  const invite = () => {
    const message = invitation(room, location.origin + location.pathname);
    return send({ text: message }, message, "The invitation is copied. Paste it into a message to them.");
  };
  const lose = kept ? ` ${plural(kept, "person", "people")} who kept it from the link ${kept === 1 ? "loses" : "lose"} it too.` : "";
  const choice = (to: Way, title: string, about: string, on = to === way) => (
    <button type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => pick(to)} className={`grid w-full grid-cols-[22px_1fr] gap-3.5 border-b border-line px-4 py-3 text-left last:border-0 ${on ? "bg-hi" : ""}`}>
      <span className={`mt-0.5 size-[22px] rounded-full border-2 ${on ? "border-[#8a6826] bg-gold shadow-[inset_0_0_0_4px_var(--color-paper)]" : "border-line"}`} />
      <span><b className="block text-[17px]/[1.3]">{title}</b><span className="block text-[15px]/[1.35] text-mute">{about}</span></span>
    </button>
  );
  return (
    <section className="mx-auto max-w-[620px]">
      <div role="radiogroup" aria-label="Who can see this library" className="overflow-hidden rounded-[6px] border border-line bg-paper shadow-[0_1px_2px_#0002,0_6px_18px_#0002]">
        {choice("private", "Private", "Only you.")}
        {choice("people", "Specific people", "People you add by email. They sign in with Google or an emailed code.")}
        {choice("public", "Public", "Anyone who has the link, without signing in.")}
      </div>
      {asking === "private" && (
        <Ask title="Stop sharing?" no="Keep sharing" yes="Make private" busy={busy} onNo={() => setAsking(null)} onYes={() => change(() => api.stopSharing(id), false)}>
          <p>{link && `The link stops working at once${people.length ? ", and " : "."}`}{people.length > 0 && `${plural(people.length, "person loses", "people lose")} access${link ? "." : " at once."}`} To share again, you start afresh.</p>
        </Ask>
      )}
      {asking === "people" && (
        <Ask title="End the public link?" no="Keep public" yes="End the link" busy={busy} onNo={() => setAsking(null)} onYes={() => change(() => api.endLink(id, false), true)}>
          <p>It stops working at once.{lose} People you added by email keep their access.</p>
        </Ask>
      )}
      {asking === "public" && (
        <Ask title={`Make ${room} public?`} no="Cancel" yes="Make public" busy={busy || !shown.trim()} onNo={() => setAsking(null)} onYes={() => change(() => api.publish(id, shown), false)}>
          <p>Anyone who gets the link can see its books and the name below, and can pass the link on. They never see photos or your email address.</p>
          <Field label="Your name, as visitors see it" className="mt-3"><Input value={shown} maxLength={80} onChange={e => setShown(e.target.value)} /></Field>
        </Ask>
      )}
      {asking === "renew" && (
        <Ask title="Replace the link?" no="Keep this link" yes="Replace it" busy={busy} onNo={() => setAsking(null)} onYes={() => change(() => api.endLink(id, true), false)}>
          <p>The old link stops working at once.{lose} The library stays public, and you send the new link to anyone who should have it.</p>
        </Ask>
      )}
      {link && !asking && <>
        <Field label="Link" className="mt-5"><Input readOnly value={linkTo(link)} className="truncate" onFocus={e => e.target.select()} /></Field>
        <Buttons>
          <Button disabled={busy} onClick={() => { setNote(""); setAsking("renew"); }}>Replace link</Button>
          <Button look="go" onClick={() => send({ title: room, url: linkTo(link) }, linkTo(link), "The link is copied.")}>Send link</Button>
        </Buttons>
        <form className="mt-5 grid grid-cols-[1fr_auto] items-end gap-2.5" onSubmit={e => { e.preventDefault(); void run(() => api.publish(id, shown)); }}>
          <Field label="Your name, as visitors see it"><Input value={shown} maxLength={80} onChange={e => setShown(e.target.value)} /></Field>
          <Button type="submit" disabled={busy || !shown.trim() || shown.trim() === name} className="min-w-[80px]">Save</Button>
        </form>
      </>}
      {way !== "private" && !asking && <>
        <form className="mt-5 grid grid-cols-[1fr_auto] items-end gap-2.5" onSubmit={e => { e.preventDefault(); void add(); }}>
          <Field label="Add someone by email" className="col-span-2">
            <Input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="name@example.com" value={text}
              onChange={e => { setText(e.target.value); setNote(""); }} />
          </Field>
          <Select aria-label="What they can do" value={role} onChange={e => setRole(e.target.value as Role)}>
            <option value="viewer">Viewer, can look</option>
            <option value="editor">Editor, can add and remove</option>
          </Select>
          <Button type="submit" disabled={busy || !text.trim()} className="min-w-[80px]">Add</Button>
        </form>
      </>}
      <p role="status" className="mt-2.5 text-[15px]/[1.4] wrap-anywhere text-warn empty:hidden">{note}</p>
      {people.length > 0 && !asking && <>
        <ul className="mt-3 rounded-[6px] border border-line bg-paper">
          {people.map(p => (
            <Guest key={p.email} person={p} busy={busy} onRole={r => run(() => api.setRole(id, p.email, r))} onRemove={() => run(() => api.stopSharing(id, p.email))} />
          ))}
        </ul>
        {people.length > kept && <Buttons><Button look={link ? "plain" : "go"} onClick={invite}>Send an invitation</Button></Buttons>}
        <label className="mt-5 flex items-center gap-3.5">
          <span className="flex-1"><b className="block">Viewers can see shelf photos</b><span className="block text-[15px]/[1.35] text-mute">Photos can show more than books. Editors always see them{link && ", and people with the link never do"}.</span></span>
          <input type="checkbox" className="size-6 accent-[#1e4334]" disabled={busy} checked={photos} onChange={e => run(() => api.showPhotos(id, e.target.checked))} />
        </label>
        <p className="mt-5 text-[15px]/[1.45] text-mute">Viewers can look at the library and download it, but not change it. {people.some(p => p.role === "editor") && "Editors can add, change and remove books and rows, and you can undo that for 30 days. "}Everyone listed here sees your name and email address.</p>
      </>}
      {way !== "private" && !asking && <p className="mt-3 text-[15px]/[1.45] text-mute">Rows added later are shared too.</p>}
    </section>
  );
}

function Guest({ person: { email, role, opened, approved, kept }, busy, onRole, onRemove }: { person: Person; busy: boolean; onRole: (role: Role) => void; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <li className="border-b border-line px-4 py-2 last:border-0">
      <div className="flex min-h-11 items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate">{email}</span>
          <span className="block text-sm/[1.3] text-mute">{kept ? "Kept it from your link" : !approved ? "Waiting to be approved for Shelves" : opened ? "Has opened it" : "Hasn’t opened it yet"}</span>
        </span>
        <select aria-label={`What ${email} can do`} value={role} disabled={busy} className="bare min-h-11 flex-none text-[16px] font-semibold"
          onChange={e => { const to = e.target.value; setSure(to === "remove"); if (to !== "remove") onRole(to as Role); }}>
          <option value="viewer">Viewer</option>
          <option value="editor">Editor</option>
          <option value="remove">Remove access</option>
        </select>
      </div>
      {sure && <Sure text={`They lose access at once${kept ? ", but can keep it again while the link works" : ""}.${role === "editor" ? " Books they added stay." : ""}`} yes="Remove" busy={busy} onNo={() => setSure(false)} onYes={onRemove} />}
    </li>
  );
}

interface AskProps { no: string; yes: string; busy: boolean; onNo: () => void; onYes: () => void }
const Ask = ({ title, children, no, yes, busy, onNo, onYes }: AskProps & { title: string; children: ReactNode }) => (
  <Panel className="mt-3.5 border-t-3 border-t-gold">
    <h3>{title}</h3>
    <div className="mt-1 text-[15px]/[1.4] text-mute">{children}</div>
    <Buttons><Button onClick={onNo}>{no}</Button><Button look="go" disabled={busy} onClick={onYes}>{yes}</Button></Buttons>
  </Panel>
);
export const Sure = ({ text, yes, busy, onNo, onYes }: Omit<AskProps, "no"> & { text: string }) => (
  <div className="pb-1.5">
    <p className="text-[15px]/[1.4] text-mute">{text}</p>
    <Buttons className="mt-2"><Button onClick={onNo}>Keep</Button><Button look="go" disabled={busy} onClick={onYes}>{yes}</Button></Buttons>
  </div>
);
