// The controls every screen shares.
import { useState, type ComponentProps, type ReactNode } from "react";
import { CATEGORIES } from "../books.ts";
import { coverUrl } from "../lookup.ts";

const control = "min-h-[46px] rounded-[5px] border border-line bg-paper px-3.5 py-2.5 text-base/[1.2]";
const looks = {
  plain: `${control} font-semibold`,
  go: "leather inline-flex min-h-[46px] items-center justify-center rounded-[5px] px-5 py-2.5 text-base/[1.2] font-semibold text-cream",
  link: "min-h-[46px] py-2.5 text-base/[1.2] font-semibold underline underline-offset-3",
};
export const goLook = looks.go;

export function Button({ look = "plain", className = "", ...rest }: ComponentProps<"button"> & { look?: keyof typeof looks }) {
  return <button type="button" className={`${looks[look]} disabled:opacity-45 ${className}`} {...rest} />;
}

// One of a few choices, side by side.
export function Segments<T extends string>({ value, options, onPick }: { value: T; options: Record<T, string>; onPick: (value: T) => void }) {
  return (
    <div className="inline-flex gap-5">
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

// Side by side where there is room.
export const Buttons = ({ className = "mt-3", children }: { className?: string; children: ReactNode }) => (
  <div className={`flex flex-wrap gap-2.5 *:flex-[1_1_130px] ${className}`}>{children}</div>
);
export const Panel = ({ className = "", children }: { className?: string; children: ReactNode }) => (
  <div className={`mx-auto max-w-[760px] border border-line bg-paper rounded-[6px] p-[clamp(14px,3vw,24px)] shadow-[0_1px_2px_#0002,0_6px_18px_#0002] ${className}`}>{children}</div>
);
export const TopRow = ({ className = "mb-[18px]", children }: { className?: string; children: ReactNode }) => (
  <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>{children}</div>
);

// A cover from Open Library, or nothing if it doesn't load.
export function Cover({ id, className }: { id: number; className: string }) {
  const [broken, setBroken] = useState(false);
  return broken ? null : <img src={coverUrl(id)} alt="" onError={() => setBroken(true)} className={`bg-oak object-cover shadow-[0_1px_3px_#0006] ${className}`} />;
}
