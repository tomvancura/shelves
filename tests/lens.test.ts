import test from "node:test";
import assert from "node:assert/strict";
import { LENS, lensAt } from "../src/lens.ts";

const phone = { w: 390, h: 844 }, sideways = { w: 844, h: 390 };

test("the lens is above the finger where there is room", () => {
  assert.deepEqual(lensAt({ x: 200, y: 500 }, phone), { x: 200, y: 388 });
});

test("near the top the lens moves to the side with more room", () => {
  assert.ok(lensAt({ x: 60, y: 30 }, phone).x > 60 + LENS / 2);
  assert.ok(lensAt({ x: 330, y: 30 }, phone).x < 330 - LENS / 2);
});

test("wherever the finger is, the whole lens is on the screen and clear of it", () => {
  for (const screen of [phone, sideways, { w: 1280, h: 800 }])
    for (let x = 0; x <= screen.w; x += 5) for (let y = 0; y <= screen.h; y += 5) {
      const at = lensAt({ x, y }, screen), r = LENS / 2;
      assert.ok(at.x >= r && at.x <= screen.w - r && at.y >= r && at.y <= screen.h - r, `cut off at ${x}, ${y}`);
      assert.ok(Math.hypot(at.x - x, at.y - y) > r + 20, `under the finger at ${x}, ${y}`);
    }
});
