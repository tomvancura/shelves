// One field for each author, kept together in the book's one text.
import { useId, useRef, useState, type ComponentProps } from "react";
import { flushSync } from "react-dom";
import { authorsOf, joinAuthors } from "../authors.ts";
import { Button, Input } from "./ui.tsx";

const filled = (names: string[]) => names.map(n => n.trim()).filter(Boolean);
const start = (author: string) => { const names = authorsOf({ author }); return names.length ? names : [""]; };

interface Props extends Pick<ComponentProps<"input">, "enterKeyHint"> { value: string; onChange: (author: string) => void }
export function Authors({ value, onChange, enterKeyHint }: Props) {
  // Fields as they are being typed, with any empty one. They count until the text is changed from elsewhere.
  const [typed, setTyped] = useState({ value, names: start(value) }), box = useRef<HTMLDivElement>(null), id = useId();
  const names = typed.value === value ? typed.names : start(value), several = names.length > 1;
  const put = (next: string[]) => {
    // An empty field alone changes nothing, so the text stays as it was written.
    const same = String(filled(next)) === String(filled(names)), text = same ? value : joinAuthors(next);
    setTyped({ value: text, names: next });
    if (!same) onChange(text);
  };
  // Phones only open the keyboard while the tap is being handled, so the field has to be there by then.
  const go = (next: string[], to: number) => {
    flushSync(() => put(next));
    box.current?.querySelectorAll("input")[to]?.focus();
  };
  return (
    <div ref={box} role="group" aria-labelledby={id} className="text-sm/[1.5] text-mute">
      <span id={id}>{several ? "Authors" : "Author"}</span>
      <div className="mt-1 grid gap-2 text-ink">
        {names.map((name, i) => (
          <div key={i} className="flex gap-2">
            <Input autoCapitalize="words" enterKeyHint={enterKeyHint} aria-label={several ? `Author ${i + 1}` : "Author"} value={name} onChange={e => put(names.with(i, e.target.value))} className="min-w-0 flex-1" />
            {several && <Button aria-label={`Remove ${name.trim() || `author ${i + 1}`}`} onClick={() => go(names.toSpliced(i, 1), Math.max(0, i - 1))} className="w-[46px] flex-none px-0! text-2xl/none! font-normal! text-mute">×</Button>}
          </div>
        ))}
      </div>
      <Button look="link" className="text-[15px]! text-ink" onClick={() => go([...names, ""], names.length)}>Add another author</Button>
    </div>
  );
}
