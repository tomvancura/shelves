// Swiping sideways between the sections of a main screen, which are the tabs above it.
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";

export interface Beside { before?: () => void; after?: () => void } // opens the section on that side, if there is one

const EDGE = 24; // from here, the phone's own swipe goes back a page
export const LOCK = 10; // how far a finger goes before it is clear which way
export const sideways = (dx: number, dy: number) => Math.abs(dx) > 1.2 * Math.abs(dy);
// Whether a finger that is lifted here turns to the next section: far enough, or a flick. "speed" is in pixels a millisecond.
export const turns = (dx: number, speed: number, width: number) => Math.abs(dx) > width * .3 || (Math.abs(dx) > 30 && speed * Math.sign(dx) > .35);

// The floor plan is moved by dragging it. Only while all of it shows, as it does at first, can it be swiped away, and only to the right.
const mayStart = (on: Element, main: Element) => {
  const floor = on.closest<HTMLElement>(".floor");
  if (floor) return !!on.closest("svg") && "whole" in floor.dataset;
  return !on.closest(".touch-none") && !main.querySelector("input:not([type=file]), textarea"); // a book that is being edited would be lost
};

/* Follows a finger on "pane". Nothing can be swiped while "beside" is null. */
export function useSwipe(pane: { current: HTMLElement | null }, beside: Beside | null) {
  const latest = useRef(beside), on = !!beside;
  latest.current = beside;
  useEffect(() => {
    const main = pane.current;
    if (!on || !main) return;
    main.dataset.swipes = "";
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    // Not the pane itself, which clips what is beside it
    const sheet = () => main.querySelector<HTMLElement>(".floor") ?? main.firstElementChild as HTMLElement;
    let held: { id: number; x: number; y: number; sheet: HTMLElement; going: boolean; at: number; time: number; speed: number } | null = null, busy = false, swiped = false, gone = false;
    const reach = (dx: number) => (dx > 0 ? latest.current?.before : latest.current?.after) ? dx : dx / 5; // at the last one it gives only a little

    const down = (e: PointerEvent) => {
      if (held) { if (held.going) void settle(held, 0); held = null; return; } // a second finger
      swiped = false;
      if (busy || e.pointerType !== "touch" || !e.isPrimary || e.clientX < EDGE || e.clientX > innerWidth - EDGE || !mayStart(e.target as Element, main)) return;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, sheet: sheet(), going: false, at: 0, time: e.timeStamp, speed: 0 };
    };
    const move = (e: PointerEvent) => {
      const h = held;
      if (!h || e.pointerId !== h.id) return;
      const dx = e.clientX - h.x, dy = e.clientY - h.y;
      if (!h.going) {
        if (Math.hypot(dx, dy) < LOCK) return;
        if (!sideways(dx, dy) || (h.sheet.matches(".floor") && dx < 0)) { held = null; return; }
        h.going = swiped = true;
        main.dataset.swiping = "";
      }
      const passed = e.timeStamp - h.time;
      if (passed > 0) h.speed = .6 * (dx - h.at) / passed + .4 * h.speed;
      h.at = dx;
      h.time = e.timeStamp;
      h.sheet.style.translate = `${reach(dx)}px`;
    };
    const up = (e: PointerEvent) => {
      const h = held;
      if (!h || e.pointerId !== h.id) return;
      held = null;
      if (!h.going) return;
      const speed = e.timeStamp - h.time > 80 ? 0 : h.speed; // it had come to rest
      void settle(h, e.type === "pointerup" && turns(h.at, speed, main.clientWidth) ? Math.sign(h.at) : 0);
    };
    // Lets go: back to where it was, or off to one side while the next section comes in from the other.
    const settle = async (h: NonNullable<typeof held>, to: number) => {
      const go = to > 0 ? latest.current?.before : to < 0 ? latest.current?.after : undefined, from = `${reach(h.at)}px`, width = main.clientWidth;
      const slide = async (el: HTMLElement, start: string, end: string, duration: number, easing: string) => {
        el.style.translate = end;
        if (!still.matches) await el.animate({ translate: [start, end] }, { duration, easing }).finished.catch(() => {});
      };
      busy = true;
      if (!go) await slide(h.sheet, from, "0px", 200, "ease-out");
      else {
        await slide(h.sheet, from, `${to * width}px`, 130, "ease-in");
        if (!gone) flushSync(go);
        h.sheet.style.translate = "";
        if (!gone) {
          const next = sheet();
          await slide(next, `${-to * width}px`, "0px", 220, "ease-out");
          next.style.translate = "";
        }
      }
      h.sheet.style.translate = "";
      delete main.dataset.swiping;
      busy = false;
    };
    // The end of a swipe isn't a tap on what is under the finger.
    const click = (e: MouseEvent) => {
      if (!swiped) return;
      swiped = false;
      e.preventDefault();
      e.stopPropagation();
    };
    main.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    main.addEventListener("click", click, true);
    return () => {
      gone = true;
      if (held) held.sheet.style.translate = "";
      delete main.dataset.swiping;
      delete main.dataset.swipes;
      main.removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      main.removeEventListener("click", click, true);
    };
  }, [pane, on]);
}
