// Where the label of a book goes: below and to the right of the pointer, or on its other side where there is no room.
const OFF = 18, EDGE = 8; // from the pointer, and from the edge of the window
export function labelAt(mouse: { x: number; y: number }, size: { w: number; h: number }, screen: { w: number; h: number }) {
  const beside = (at: number, length: number, room: number) => {
    const after = at + OFF, before = at - OFF - length;
    if (after + length <= room - EDGE) return after;
    return before >= EDGE ? before : Math.max(EDGE, room - EDGE - length);
  };
  return { x: beside(mouse.x, size.w, screen.w), y: beside(mouse.y, size.h, screen.h) };
}
// The opened label is taller. It stays beside the pointer, and moves up only as far as it must to fit.
export function openedAt(mouse: { x: number; y: number }, size: { w: number; h: number }, screen: { w: number; h: number }) {
  return { x: labelAt(mouse, size, screen).x, y: Math.max(EDGE, Math.min(mouse.y + OFF, screen.h - EDGE - size.h)) };
}
// The card of a book that is picked on its bookshelf: as high as the pointer, and beside the book, so that the book still shows.
export function cardAt(book: { left: number; right: number }, y: number, size: { w: number; h: number }, screen: { w: number; h: number }) {
  const after = book.right + OFF, before = book.left - OFF - size.w;
  const x = after + size.w <= screen.w - EDGE ? after : before >= EDGE ? before : Math.max(EDGE, screen.w - EDGE - size.w);
  return { x, y: Math.max(EDGE, Math.min(y - 60, screen.h - EDGE - size.h)) };
}
