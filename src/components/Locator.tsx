import { hasHeight, hash, size, type Row } from "../books.ts";

const WIDE = 92, TALL = 24; // the bookshelf, and each of its rows

/* A small drawing of a book's whole bookshelf, with the book marked. "rows" are those of its library. */
export function Locator({ rows, row, index, className = "" }: { rows: Row[]; row: Row; index: number; className?: string }) {
  const own = rows.filter(r => r.bookcase === row.bookcase), high = own.length * TALL + 4;
  return (
    <svg viewBox={`0 0 ${WIDE} ${high}`} role="img" aria-label={`Row ${row.shelf}, book ${index + 1} of ${row.books.length}`} className={`flex-none text-[light-dark(#5f3b1f,#b9ab98)] ${className}`}>
      {own.map((r, k) => {
        const step = Math.min(6.5, (WIDE - 10) / Math.max(1, r.books.length)), here = r.id === row.id, foot = (k + 1) * TALL + 1;
        return (
          <g key={r.id} fill="currentColor">
            {r.books.map((b, i) => {
              const tall = 13 + (hasHeight(b) ? Math.min(1, size(b).h) * 7 : hash(b.title) % 7), chosen = here && i === index;
              return <rect key={i} x={5 + i * step} y={foot - tall} width={Math.max(step * .8, chosen ? 2.5 : .6)} height={tall} className={chosen ? "fill-brass" : ""} opacity={chosen ? 1 : here ? .45 : .2} />;
            })}
            <path d={`M1 ${foot + 1}H${WIDE - 1}`} stroke="currentColor" strokeWidth="2" />
          </g>
        );
      })}
      <rect x="1" y="1" width={WIDE - 2} height={high - 2} fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
