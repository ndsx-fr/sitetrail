import { expect, test } from "bun:test";
import { mapPool } from "../../src/core/pool";

test("mapPool keeps order and respects the limit", async () => {
  let active = 0;
  let peak = 0;
  const out = await mapPool([5, 1, 3, 2, 4], 2, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, n));
    active--;
    return n * 10;
  });
  expect(out).toEqual([50, 10, 30, 20, 40]);
  expect(peak).toBe(2);
});
