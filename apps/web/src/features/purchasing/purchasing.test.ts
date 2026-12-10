import { expect, it } from "vitest";
import { exactUnits, lineMoney, moneyString } from "./model";

it("menghitung pratinjau harga IDR dengan presisi eksak", () => {
  expect(lineMoney("0.005", "1.00")).toBe(1n);
  expect(lineMoney("0.001", "4.99")).toBe(0n);
  expect(moneyString(lineMoney("1", "9999999999999999.99")!)).toBe(
    "9999999999999999.99",
  );
  expect(exactUnits("1.0001", 3)).toBeUndefined();
  expect(exactUnits("1.", 3)).toBeUndefined();
});
