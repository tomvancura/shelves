// What surrounds every screen: the name, the ways to the main screens, the part that scrolls, and a panel for when there is nothing else to show.
import type { ReactNode, Ref } from "react";
import { PREVIEW } from "../api.ts";
import { setDark, useDark } from "../theme.ts";
import { Button, Panel } from "./ui.tsx";

export type Tab = "libraries" | "catalogue" | "loans" | "you";
export interface NavProps { at: Tab; onGo: (to: Tab) => void; add: ReactNode } // add: photographs a row
interface ShellProps {
  pane?: Ref<HTMLElement>;
  bar: ReactNode; // the screen's own controls
  action?: ReactNode; // at the right of the header, while a row is being added
  nav?: NavProps;
  onHelp?: () => void;
  checking?: boolean; // a scan is being checked, with its buttons fixed to the bottom of the screen
  message: string;
  onTitle?: () => void;
  children: ReactNode;
}
export function Shell({ pane, bar, action, nav, onHelp, checking, message, onTitle, children }: ShellProps) {
  return (
    <div className={`shell ${checking ? "checking" : ""}`}>
      <header className="steady band pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-[52px] max-w-[1160px] items-center justify-between gap-3 min-[800px]:h-[68px]">
          <div className="flex items-center gap-1">
            <h1 className="text-[25px] min-[800px]:text-[27px]">
              {onTitle ? <button type="button" title="Main screen" className="min-h-11" onClick={onTitle}>Shelves</button> : "Shelves"}
            </h1>
            <ThemeSwitch />
            {onHelp && (
              <button type="button" aria-label="How to use Shelves" title="How to use Shelves" onClick={onHelp} className="-ml-2 grid size-11 place-items-center text-mute hover:text-ink">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[21px] fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]"><circle cx="12" cy="12" r="9.5" /><path d="M9.2 9.3a2.9 2.9 0 1 1 4.3 2.6c-1 .6-1.5 1-1.5 2.1M12 17.2v.1" /></svg>
              </button>
            )}
          </div>
          {action}
        </div>
      </header>
      {bar}
      {/* While a scan is checked, this ends above the buttons fixed to the bottom of the screen. */}
      <main ref={pane} tabIndex={-1} className={`pane ${checking ? "mb-[calc(67px+env(safe-area-inset-bottom,0px))]" : ""}`}>
        <div className={`band ${checking ? "pt-2.5 pb-6" : "pt-5 pb-12"}`}>
          <div className="mx-auto max-w-[1160px]">
            {PREVIEW && <p className="mb-4 rounded-[8px] border border-line px-3.5 py-2 text-center text-sm/[1.35] text-balance text-mute">Preview with sample books. Photos aren’t really read, and nothing here touches your library.</p>}
            <p role="status" className="mb-4 rounded-[8px] border border-line border-l-4 border-l-brass bg-paper px-3.5 py-2.5 empty:hidden">{message}</p>
            {children}
          </div>
        </div>
      </main>
      {nav && <Nav {...nav} />}
    </div>
  );
}

const TABS: Record<Tab, [name: string, icon: string]> = {
  libraries: ["Libraries", "M4 21V10a8 7 0 0 1 16 0v11zM4 13h16M4 17h16"],
  catalogue: ["Catalogue", "M5 6h14M5 12h14M5 18h9"],
  loans: ["On loan", "M4 8h13l-3-3M20 16H7l3 3"],
  you: ["You", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0"],
};
/* The main screens: along the bottom of a phone, within reach of a thumb, and in the header where there is room. */
function Nav({ at, onGo, add }: NavProps) {
  const tab = (to: Tab) => {
    const [name, icon] = TABS[to];
    return (
      <button key={to} type="button" aria-current={to === at ? "page" : undefined} onClick={() => onGo(to)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>{name}
      </button>
    );
  };
  return <nav aria-label="Main" className="nav">{tab("libraries")}{tab("catalogue")}{add}{tab("loans")}{tab("you")}</nav>;
}
export const Camera = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 flex-none fill-none stroke-current stroke-[1.7] [stroke-linecap:round] [stroke-linejoin:round]"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" /></svg>
);

// Shows what a tap changes to: the sun in the dark, the moon in the light.
function ThemeSwitch() {
  const dark = useDark(), name = `Switch to ${dark ? "light" : "dark"}`;
  return (
    <button type="button" aria-label={name} title={name} onClick={() => setDark(!dark)} className="grid size-11 place-items-center text-mute hover:text-ink">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]">
        {dark
          ? <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>
          : <path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7Z" />}
      </svg>
    </button>
  );
}

export interface GateProps { title: string; text: string; button?: string; act?: () => void }
export const Gate = ({ title, text, button, act }: GateProps) => (
  <section className="text-center">
    <Panel><h2>{title}</h2><p>{text}</p>{button && <Button look="go" className="mt-4" onClick={act}>{button}</Button>}</Panel>
  </section>
);
