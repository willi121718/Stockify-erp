import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/App";
import { formatIdr } from "./resources";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("memformat IDR tanpa kehilangan digit besar", () => {
  expect(formatIdr("9999999999999999.99")).toBe("Rp 9.999.999.999.999.999,99");
});

it("menampilkan data Sales tanpa harga beli atau tindakan tulis", async () => {
  const ref = { id: "ref", name: "Referensi Uji", code: "REF", isActive: true };
  const product = {
    id: "p",
    sku: "SKU1",
    name: "Produk Uji",
    salePrice: "0.00",
    sellingPrice: "10.50",
    purchasePrice: "999.00",
    minimumStock: "0.000",
    category: ref,
    unit: ref,
    isActive: true,
  };
  const api = vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/me"))
      return Response.json({
        user: {
          id: "u",
          name: "Sales Uji",
          email: "sales@example.test",
          role: "SALES",
          isActive: true,
          mustChangePassword: false,
        },
        organization: { name: "Organisasi Uji" },
      });
    if (url.includes("/categories?"))
      return Response.json({ items: [ref], total: 1, page: 1, pageSize: 25 });
    return Response.json({ items: [product], total: 1, page: 1, pageSize: 20 });
  });
  vi.stubGlobal("fetch", api);
  render(
    <MemoryRouter initialEntries={["/produk"]}>
      <App />
    </MemoryRouter>,
  );
  await screen.findByText("Produk Uji");
  expect(screen.queryByText("Harga beli")).toBeNull();
  expect(screen.queryByText("Rp 999,00")).toBeNull();
  expect(
    screen.queryByRole("button", { name: /Tambah produk|Edit Produk Uji/ }),
  ).toBeNull();
  fireEvent.change(screen.getByLabelText("Pencarian"), {
    target: { value: "SKU1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cari" }));
  expect(
    api.mock.calls.some(([url]) => String(url).includes("search=SKU1")),
  ).toBe(true);
});
