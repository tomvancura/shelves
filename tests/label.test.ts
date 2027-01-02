import test from "node:test";
import assert from "node:assert/strict";
import { cardAt, labelAt, openedAt } from "../src/label.ts";

const size = { w: 300, h: 120 }, screen = { w: 1280, h: 800 };

test("a book's label is below and to the right of the pointer", () => {
  assert.deepEqual(labelAt({ x: 400, y: 300 }, size, screen), { x: 418, y: 318 });
});

test("wherever the pointer is, the whole label is on the screen and not under it", () => {
  for (let x = 0; x <= screen.w; x += 5) for (let y = 0; y <= screen.h; y += 5) {
    const at = labelAt({ x, y }, size, screen);
    assert.ok(at.x >= 0 && at.x + size.w <= screen.w && at.y >= 0 && at.y + size.h <= screen.h, `cut off at ${x}, ${y}`);
    assert.ok(x < at.x || x > at.x + size.w || y < at.y || y > at.y + size.h, `under the pointer at ${x}, ${y}`);
  }
});

test("an opened label starts where the label was, and never covers the pointer or leaves the screen", () => {
  assert.deepEqual(openedAt({ x: 400, y: 300 }, { w: 360, h: 260 }, screen), { x: 418, y: 318 });
  for (let x = 0; x <= screen.w; x += 5) for (let y = 0; y <= screen.h; y += 5) for (const h of [200, 500, 780]) {
    const at = openedAt({ x, y }, { w: 360, h }, screen);
    assert.ok(at.x >= 0 && at.x + 360 <= screen.w && at.y >= 0 && at.y + h <= screen.h, `cut off at ${x}, ${y}`);
    assert.ok(x < at.x || x > at.x + 360, `under the pointer at ${x}, ${y}`);
  }
});

test("the card of a picked book is beside it, near the pointer, and all on the screen", () => {
  const card = { w: 400, h: 300 };
  assert.deepEqual(cardAt({ left: 300, right: 340 }, 400, card, screen), { x: 358, y: 340 });
  assert.deepEqual(cardAt({ left: 1000, right: 1040 }, 790, card, screen), { x: 582, y: 492 }); // no room at the right, or below
  for (let left = 0; left <= screen.w - 40; left += 5) for (let y = 0; y <= screen.h; y += 20) {
    const at = cardAt({ left, right: left + 40 }, y, card, screen);
    assert.ok(at.x >= 0 && at.x + card.w <= screen.w && at.y >= 0 && at.y + card.h <= screen.h, `cut off at ${left}, ${y}`);
    assert.ok(at.x > left + 40 || at.x + card.w < left, `over the book at ${left}`);
  }
});
