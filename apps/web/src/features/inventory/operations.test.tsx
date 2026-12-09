import { expect, it } from "vitest";
import { difference } from "./OperationEditor";

it("menampilkan selisih kuantitas tanpa kehilangan presisi", () => {
  expect(difference("999999999999999.999", "999999999999999.998")).toBe(
    "+0.001",
  );
  expect(difference("0", "1.001")).toBe("-1.001");
  expect(difference("2.00", "2.000")).toBe("0.000");
  expect(difference("1.0001", "1")).toBeUndefined();
});
