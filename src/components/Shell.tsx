// What surrounds every screen: the header, the part that scrolls, and a panel for when there is nothing else to show.
import type { ReactNode, Ref } from "react";
import { PREVIEW } from "../api.ts";
import { setDark, useDark } from "../theme.ts";
import { Button, Panel } from "./ui.tsx";

interface ShellProps {
  pane?: Ref<HTMLElement>;
  bar: ReactNode; // the screen's own controls
  action?: ReactNode; // at the right of the header
  onHelp?: () => void; // beside it
  checking?: boolean; // a scan is being checked, with its buttons fixed to the bottom of the screen
  message: string;
  onTitle?: () => void;
  children: ReactNode;
}
export function Shell({ pane, bar, action, onHelp, checking, message, onTitle, children }: ShellProps) {
  return (
    <div className={`shell ${checking ? "checking" : ""}`}>
      <header className="beam steady band pb-[7px]">
        <div className="mx-auto flex max-w-[1000px] flex-wrap items-center justify-between gap-x-3 gap-y-2 max-[439px]:gap-x-1">
          <div className="flex items-center gap-1.5 max-[439px]:gap-0">
            <h1 className="text-[27px] text-[#ecd08c] max-[389px]:text-[24px] max-[359px]:text-[19px] [text-shadow:0_1px_1px_#0008]">
              {onTitle ? <button type="button" title="Main screen" className="min-h-11" onClick={onTitle}>Shelves</button> : "Shelves"}
            </h1>
            <ThemeSwitch />
          </div>
          <div className="flex items-center gap-1 max-[439px]:gap-0">
            {onHelp && (
              <button type="button" aria-label="How to use Shelves" title="How to use Shelves" onClick={onHelp} className="grid size-11 place-items-center text-[#ecd08c] max-[439px]:w-9 max-[359px]:w-8">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[23px] fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"><circle cx="12" cy="12" r="9.5" /><path d="M9.2 9.3a2.9 2.9 0 1 1 4.3 2.6c-1 .6-1.5 1-1.5 2.1M12 17.2v.1" /></svg>
              </button>
            )}
            {action}
          </div>
        </div>
      </header>
      {bar}
      {/* While a scan is checked, this ends above the buttons fixed to the bottom of the screen. */}
      <main ref={pane} tabIndex={-1} className={`pane ${checking ? "mb-[calc(67px+env(safe-area-inset-bottom,0px))]" : ""}`}>
        <div className={`band ${checking ? "pt-2.5 pb-6" : bar ? "pt-3.5 pb-14" : "pt-5 pb-14"}`}>
          <div className="mx-auto max-w-[1000px]">
            {PREVIEW && <p className="mb-3.5 rounded-[5px] bg-gold px-3.5 py-2 text-center text-[15px]/[1.35] font-semibold text-balance text-sepia">Preview with sample books. Photos aren’t really read, and nothing here touches your library.</p>}
            <p role="status" className="mb-4 border-l-4 border-gold bg-paper px-3.5 py-2.5 empty:hidden">{message}</p>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

// Shows what a tap changes to: the sun in the dark, the moon in the light.
function ThemeSwitch() {
  const dark = useDark(), name = `Switch to ${dark ? "light" : "dark"}`;
  return (
    <button type="button" aria-label={name} title={name} onClick={() => setDark(!dark)} className="grid size-11 place-items-center text-[#ecd08c] max-[439px]:w-9 max-[359px]:w-8">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[21px] fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]">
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
