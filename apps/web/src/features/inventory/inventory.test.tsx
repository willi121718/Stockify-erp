import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InventoryPage } from "./InventoryPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("memberi Sales tampilan saldo read-only dengan pemulihan error", async () => {
  const empty = { items: [], total: 0, page: 1, pageSize: 20 };
  let attempts = 0;
  const api = vi.fn<typeof fetch>(async (input) => {
    if (String(input).includes("/inventory/balances?") && attempts++ === 0) {
      return Response.json(
        { message: "Koneksi sementara gagal." },
        { status: 503 },
      );
    }
    return Response.json(empty);
  });
  vi.stubGlobal("fetch", api);

  render(<InventoryPage role="SALES" />);
  expect(screen.queryByRole("button", { name: "Pergerakan stok" })).toBeNull();
  await screen.findByRole("button", { name: "Muat ulang inventaris" });
  fireEvent.click(
    screen.getByRole("button", { name: "Muat ulang inventaris" }),
  );
  await screen.findByText("Belum ada saldo persediaan yang cocok.");
  expect(attempts).toBe(2);
  expect(
    api.mock.calls.some(([url]) =>
      String(url).includes("/inventory/movements"),
    ),
  ).toBe(false);
});
