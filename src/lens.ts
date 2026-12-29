// The round lens that shows the corner under a finger.
export const LENS = 140, ZOOM = 2.5; // its width on screen, and how much larger it shows the photo
const REACH = 112, EDGE = LENS / 2 + 8; // from the finger to the lens's middle; from the screen's edge to its middle

// The middle of the lens: above the finger. Near the top of the screen it slides round to the roomier side,
// always as far from the finger, so that the thumb never covers it.
export function lensAt(finger: { x: number; y: number }, screen: { w: number; h: number }) {
  const within = (v: number, size: number) => Math.max(EDGE, Math.min(size - EDGE, v));
  const y = within(finger.y - REACH, screen.h), side = finger.x < screen.w / 2 ? 1 : -1;
  const across = Math.sqrt(Math.max(0, REACH ** 2 - (finger.y - y) ** 2));
  return { x: within(finger.x + side * across, screen.w), y };
}
