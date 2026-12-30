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
