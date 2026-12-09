import { expect, it } from "vitest";
import { signedQuantity } from "../src/modules/inventory/posting.js";

it("menjaga nilai kuantitas sampai batas NUMERIC(18,3)", () => {
  expect(signedQuantity("999999999999999.999", "INCREASE").toFixed(3)).toBe(
    "999999999999999.999",
  );
  expect(signedQuantity("-0.001", "DECREASE").toFixed(3)).toBe("-0.001");
  expect(
    signedQuantity("2.500", "INCREASE").equals(
      signedQuantity("2.5", "INCREASE"),
    ),
  ).toBe(true);
});

it.each([
  ["0", "INCREASE"],
  ["-0.000", "DECREASE"],
  ["-1", "INCREASE"],
  ["1", "DECREASE"],
  ["0.0001", "INCREASE"],
  ["1000000000000000", "INCREASE"],
  ["1e1", "INCREASE"],
  ["NaN", "INCREASE"],
] as const)("menolak kuantitas %s dengan arah %s", (quantity, direction) => {
  expect(() => signedQuantity(quantity, direction)).toThrow();
});
