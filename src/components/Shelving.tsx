// What to watch while a photo is read: books come up one at a time, are turned over and leafed through, then shelved.
import { useState, type CSSProperties } from "react";
import { LEATHERS } from "../books.ts";

const START = -100, REACH = -45; // from the middle of the picture: where the row begins, and how far right a book is shelved before the view moves along
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The row so far. Sizes and colours vary in a fixed order, and each book knows how far the view has moved when it is shelved.
function row(count: number) {
  let x = START;
  return Array.from({ length: count }, (_, i) => {
    const thick = 28 + i * 11 % 5 * 4, tall = 120 + i * 7 % 6 * 5, book = { i, x, thick, tall, pan: Math.max(0, x + thick / 2 - REACH) };
    x += thick + 1;
    return book;
  });
}

export function Shelving() {
  // The last book is the one in hand. If the device asks for less motion, a few books simply stand there.
  const [count, setCount] = useState(() => still() ? 6 : 1);
  const books = row(count), { pan } = books[count - 1];
  return (
    <div aria-hidden="true" className="case mx-auto mt-4 max-w-[460px] p-2">
      <div className="shelving recess">
        <div className="ledge" />
        <div className="track" style={{ transform: `translateX(${-pan}px)` }}>
          {books.filter(b => b.x > pan - 340).map(({ i, x, thick, tall, pan }) => {
            const inHand = i === count - 1;
            return (
              <div key={i} className="place" style={{ left: x, width: thick, height: tall, perspectiveOrigin: `${pan - x}px ${tall - 169}px` }}>
                <div className={`volume ${inHand ? "in-hand" : ""}`}
                  onAnimationEnd={e => { if (inHand && e.target === e.currentTarget) setCount(count + 1); }}
                  style={{ "--middle": `${pan - x - thick / 2}px`, "--leather": LEATHERS[i * 3 % LEATHERS.length] } as CSSProperties}>
                  {inHand && <><div className="back" /><div className="edges" /><div className="page" /></>}
                  {inHand && [1, 2, 3].map(n => <div key={n} className={`page leaf leaf-${n}`} style={{ "--n": n } as CSSProperties} />)}
                  <div className="top" />
                  <div className="cover" />
                  <div className="spine absolute inset-0 animate-none" style={{ backgroundColor: "var(--leather)" }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
