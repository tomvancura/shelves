// What isn't about finding a book: help, the history, and the account.
import type { User } from "../types.ts";

export interface Choice { name: string; text: string; onPick: () => void }
export const You = ({ user, choices, onLeave }: { user: User; choices: Choice[]; onLeave: () => void }) => (
  <section className="mx-auto max-w-[760px]">
    <h2>{user.name || "You"}</h2>
    <p className="mt-1 mb-4 text-mute wrap-anywhere">Signed in as {user.email}</p>
    <ul className="overflow-hidden rounded-[10px] border border-line bg-paper">
      {choices.map(c => (
        <li key={c.name} className="border-b border-line last:border-0">
          <button type="button" onClick={c.onPick} className="flex min-h-[62px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-hi">
            <span className="flex-1"><b className="block font-semibold">{c.name}</b><span className="block text-[15px]/[1.35] text-mute">{c.text}</span></span>
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 flex-none fill-none stroke-mute stroke-[1.8]"><path d="M6 3l5 5-5 5" /></svg>
          </button>
        </li>
      ))}
    </ul>
    <button type="button" onClick={onLeave} className="mt-4 min-h-[50px] w-full rounded-[10px] border border-line bg-paper font-semibold hover:bg-hi">Sign out</button>
  </section>
);
