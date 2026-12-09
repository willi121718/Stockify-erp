import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiStatus } from "./ApiStatus";

function healthyResponse() {
  return Response.json({ status: "ok", service: "stockify-api" });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("status koneksi API", () => {
  it("menampilkan status loading dan membatalkan request saat komponen dilepas", () => {
    const fetchApi = vi.fn<typeof fetch>(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchApi);

    const { unmount } = render(<ApiStatus />);
    expect(screen.getByRole("status").textContent).toContain(
      "Sedang menghubungkan",
    );
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(
      true,
    );
    const signal = fetchApi.mock.calls[0][1]?.signal;
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("terhubung hanya jika API memberikan respons health valid", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValueOnce(healthyResponse()),
    );

    render(<ApiStatus />);

    await screen.findByText("Terhubung ke API");
    expect(screen.getByRole("status").dataset.state).toBe("connected");
  });

  it.each([
    ["HTTP error", () => new Response(null, { status: 503 })],
    ["service salah", () => Response.json({ status: "ok", service: "other" })],
    [
      "status salah",
      () => Response.json({ status: "down", service: "stockify-api" }),
    ],
    ["JSON rusak", () => new Response("{")],
  ])("menampilkan unavailable saat %s", async (_reason, response) => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValueOnce(response()),
    );

    render(<ApiStatus />);

    await screen.findByText("API tidak tersedia");
    expect(screen.getByRole("status").dataset.state).toBe("unavailable");
  });

  it("mencoba ulang setelah kegagalan jaringan tanpa mengganti halaman", async () => {
    const fetchApi = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Network request failed"))
      .mockResolvedValueOnce(healthyResponse());
    vi.stubGlobal("fetch", fetchApi);

    render(<ApiStatus />);
    await screen.findByText("API tidak tersedia");
    fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(screen.getByRole("status").dataset.state).toBe("loading");
    await screen.findByText("Terhubung ke API");
    expect(fetchApi).toHaveBeenCalledTimes(2);
    expect(fetchApi.mock.calls[0][0]).toMatch(/\/api\/health$/);
  });
});
