import test from "node:test";
import assert from "node:assert/strict";
import { sideways, turns } from "../src/components/useSwipe.ts";

test("turns to the next section after a long swipe or a flick", () => {
  assert.equal(turns(-150, 0, 390), true);
  assert.equal(turns(60, .8, 390), true);
  assert.equal(turns(60, 0, 390), false); // let go after a short, slow one
  assert.equal(turns(-60, .8, 390), false); // flicked back
  assert.equal(turns(10, 2, 390), false);
});
test("leaves scrolling alone", () => {
  assert.equal(sideways(-30, 8), true);
  assert.equal(sideways(20, 20), false);
  assert.equal(sideways(5, -60), false);
});
