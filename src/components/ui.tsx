// The controls every screen shares.
import { useState, type ComponentProps, type ReactNode } from "react";
import { CATEGORIES } from "../books.ts";
import { when } from "../when.ts";
import { coverUrl, googleUrl, recordUrl, type Source } from "../lookup.ts";
import openLibrary from "../open-library.svg";
import type { Book } from "../types.ts";

// Back to the start of what scrolls: the part below the headers, or the whole page on a phone held sideways.
export const toTop = () => { document.querySelector("main")?.scrollTo(0, 0); scrollTo(0, 0); };

const control = "min-h-[46px] rounded-[5px] border border-line bg-paper px-3.5 py-2.5 text-base/[1.2]";
const looks = {
  plain: `${control} font-semibold`,
  go: "leather inline-flex min-h-[46px] items-center justify-center rounded-[5px] px-5 py-2.5 text-base/[1.2] font-semibold text-cream",
  link: "min-h-[46px] py-2.5 text-base/[1.2] font-semibold underline underline-offset-3",
  bare: "", // drawn by what is in it
};

export function Button({ look = "plain", className = "", ...rest }: ComponentProps<"button"> & { look?: keyof typeof looks }) {
  return <button type="button" className={`${looks[look]} disabled:opacity-45 ${className}`} {...rest} />;
}

// Takes a photo with the phone's camera, or picks one.
export const PhotoButton = ({ look = "go", className = "", onPhoto, children = "Photograph a row" }: { look?: keyof typeof looks; className?: string; onPhoto: (file: File) => void; children?: ReactNode }) => (
  <label className={`${looks[look]} cursor-pointer outline-offset-2 focus-within:outline-3 focus-within:outline-gold ${className}`}>
    {children}
    <input type="file" accept="image/*" className="absolute size-px opacity-0"
      onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onPhoto(file); }} />
  </label>
);

interface ChoiceProps<T extends string> { value: T; options: Record<T, string>; onPick: (value: T) => void }
// One of a few ways of looking at the same thing, joined in one small control.
export function Toggle<T extends string>({ value, options, onPick }: ChoiceProps<T>) {
  return (
    <div className="ml-auto inline-flex h-[38px] flex-none rounded-[5px] border border-line bg-paper">
      {(Object.entries(options) as [T, string][]).map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onPick(key)}
          className="-m-px rounded-[5px] border border-transparent px-3 text-[15px] font-semibold text-mute aria-pressed:border-deep aria-pressed:bg-oak aria-pressed:text-ivory">{name}</button>
      ))}
    </div>
  );
}

// One of a few screens, side by side.
export function Segments<T extends string>({ value, options, onPick }: ChoiceProps<T>) {
  return (
    <div className="inline-flex gap-6">
      {(Object.entries(options) as [T, string][]).map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onPick(key)}
          className="tab text-base/[1.2]">{name}</button>
      ))}
    </div>
  );
}

export const Input = ({ className = "", ...rest }: ComponentProps<"input">) => <input className={`${control} block w-full ${className}`} {...rest} />;
export const Select = ({ className = "", ...rest }: ComponentProps<"select">) => <select className={`${control} block w-full ${className}`} {...rest} />;
export function CategorySelect({ value, ...rest }: Omit<ComponentProps<"select">, "value"> & { value: string }) {
  return (
    <Select value={value} {...rest}>
      {[...new Set(["", value, ...CATEGORIES])].map(c => <option key={c} value={c}>{c || "None"}</option>)}
    </Select>
  );
}
export const Field = ({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) => (
  <label className={`block text-sm/[1.5] text-mute [&>*]:mt-1 [&>*]:text-ink ${className}`}>{label}{children}</label>
);

// A screen's own controls, between the header and the part that scrolls.
export const Bar = ({ className, children }: { className: string; children: ReactNode }) => (
  <div className="bar steady band"><div className={`mx-auto max-w-[1000px] ${className}`}>{children}</div></div>
);

// The same, for a page with only a way back and a name.
export const BackBar = ({ to, title, onBack }: { to: string; title: string; onBack: () => void }) => (
  <Bar className="pb-2.5">
    <div className="relative max-w-max">
      <button type="button" onClick={onBack} className="block text-[13px]/[17px] font-semibold text-mute after:absolute after:inset-0">‹ {to}</button>
      <h2 className="text-[20px]/[25px]">{title}</h2>
    </div>
  </Bar>
);

// Side by side where there is room.
export const Buttons = ({ className = "mt-3", children }: { className?: string; children: ReactNode }) => (
  <div className={`flex flex-wrap gap-2.5 *:flex-[1_1_130px] ${className}`}>{children}</div>
);
export const Panel = ({ className = "", children }: { className?: string; children: ReactNode }) => (
  <div className={`mx-auto max-w-[760px] border border-line bg-paper rounded-[6px] p-[clamp(14px,3vw,24px)] shadow-[0_1px_2px_#0002,0_6px_18px_#0002] ${className}`}>{children}</div>
);

// The cover of a book that was found, or nothing if it has none or it doesn't load.
export function Cover({ of, className }: { of: Source; className: string }) {
  const [broken, setBroken] = useState<string>(), url = coverUrl(of);
  return !url || broken === url ? null : <img key={url} src={url} alt="" onError={() => setBroken(url)} className={`bg-oak object-cover shadow-[0_1px_3px_#0006] ${className}`} />;
}

// Google's own picture, which it wants beside anything that comes from Google Books, unchanged. It has no sharper
// one, so it is shown small. In the dark it needs a light patch to be readable.
export const PoweredByGoogle = () => <img src="https://books.google.com/googlebooks/images/poweredby.png" alt="Powered by Google" className="box-content h-[22px] w-[46px] max-w-none flex-none rounded-[3px] bg-[light-dark(#0000,#e9e2d0)] px-1 py-0.5 text-[9px]" />;
// Open Library's own logo, unchanged, to match. It has black lettering, so it needs the same patch.
export const OpenLibraryLogo = () => <img src={openLibrary} alt="" className="box-content h-5 w-auto max-w-none flex-none rounded-[3px] bg-[light-dark(#0000,#e9e2d0)] px-1 py-0.5" />;
// On a book that couldn't be made out when its row was scanned.
export const UnclearMark = ({ className = "" }: { className?: string }) => (
  <span className={`w-fit rounded-[3px] border border-dashed border-current px-2 py-0.5 text-[13px]/[1.3] font-semibold text-mute ${className}`}>Marked unclear</span>
);
// On a book that is checked out. Someone with only a public link isn't told by whom.
export const OutNote = ({ of: { out }, className = "" }: { of: Pick<Book, "out">; className?: string }) => out
  ? <span className={`block font-semibold text-warn ${className}`}>Checked out{out.by && ` by ${out.by}`}, {when(out.at)}</span> : null;
// A link to where a saved book was found, if it was.
export function RecordLink({ of: { ol, gb }, className }: { of: Source; className: string }) {
  if (ol) return <span className="flex flex-wrap items-center gap-x-3"><a href={recordUrl(ol)} target="_blank" rel="noopener" className={className}>Open Library record</a><OpenLibraryLogo /></span>;
  return gb ? <span className="flex flex-wrap items-center gap-x-3"><a href={googleUrl(gb)} target="_blank" rel="noopener" className={className}>View on Google Books</a><PoweredByGoogle /></span> : null;
}
