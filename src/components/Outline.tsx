import type { MouseEvent } from "react";
import type { Standing } from "../review.ts";
import { bookAt, outline } from "../shape.ts";
import type { Place } from "../types.ts";

const pct = (v: number) => `${v * 100}%`;
// The corners of a book as shares of the box round it, in percent.
const inside = (b: Partial<Place>) => outline(b).map(([x, y]) => [(x - b.x0!) / (b.x1! - b.x0!) * 100, (y - b.y0!) / (b.y1! - b.y0!) * 100]);

/* Where a book's button goes on its row's photo. One that leans is cut to its own shape, so that it is only tapped there. */
export function outlined(b: Partial<Place>) {
  const { x0 = 0, x1 = 1, y0 = 0, y1 = 1 } = b.y1! > b.y0! ? b : { x0: b.x0, x1: b.x1 };
  return {
    left: pct(x0), top: pct(y0), width: pct(x1 - x0), height: pct(y1 - y0),
    ...(b.corners && { clipPath: `polygon(${inside(b).map(([x, y]) => `${x}% ${y}%`).join(",")})`, border: 0, boxShadow: "none" }),
  };
}
// The sign at the foot of a book in the review's row. On one that leans it moves along to stay on the spine.
export function foot(b: Partial<Place>) {
  if (!b.corners) return;
  const [tl, tr, br, bl] = inside(b), at = (i: number) => (tl[i] + tr[i]) / 2 * .12 + (bl[i] + br[i]) / 2 * .88;
  return { left: `${at(0)}%`, top: `${at(1)}%`, bottom: "auto", translate: "-50% -50%" };
}
// The colours that go with MARKS in Review.tsx.
export const EDGES: Record<Standing, string> = { accepted: "stroke-[#8fe0ae]", unclear: "stroke-[#f4efe5]", later: "stroke-[#f0b545]", open: "stroke-[#fff8]" };
// The edges of a book that leans, in place of its button's border. Half of each line is cut off. "chosen" marks it like the border of any other.
// So does the keyboard's focus, but only on the book's own button: the screen round it takes the focus too, for scrolling.
export const Edges = ({ of: b, line, chosen, lit }: { of: Partial<Place>; line: string; chosen: boolean; lit?: boolean }) => {
  if (!b.corners) return null;
  const points = inside(b).map(p => p.join()).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full fill-none *:[vector-effect:non-scaling-stroke]">
      {chosen && <polygon points={points} strokeWidth="9" className="stroke-black" />}
      <polygon points={points} strokeWidth={chosen ? 6 : lit ? 4 : 2} className={`${line} [button:focus-visible_&]:stroke-gold [button:focus-visible_&]:stroke-6`} />
    </svg>
  );
};
// The book at a point on a photo, given the button there. Outlines can overlap, and the one on top isn't always the one meant.
export function bookUnder(button: HTMLElement, { clientX, clientY }: { clientX: number; clientY: number }, books: Partial<Place>[], own: number) {
  const photo = button.closest("[data-photo]");
  if (!photo) return own; // a drawn book, or one without a photo
  const r = photo.getBoundingClientRect();
  const at = bookAt(books, (clientX - r.left - photo.clientLeft) / photo.clientWidth, (clientY - r.top - photo.clientTop) / photo.clientHeight);
  return at < 0 ? own : at;
}
// The book that was tapped. A key press has no place, so it counts for its own button.
export const tapped = (e: MouseEvent<HTMLElement>, books: Partial<Place>[], own: number) => e.detail ? bookUnder(e.currentTarget, e, books, own) : own;
// A photo with a book cut out of it, as a path in a box of 1 by 1: what goes dark round a chosen book.
export const lamplit = (b: Partial<Place>) => `M0 0H1V1H0Z M${outline(b.y1! > b.y0! ? b : { ...b, y0: 0, y1: 1 }).map(p => p.join(" ")).join(" L")}Z`;
