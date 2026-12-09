import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/App";
import type { User } from "./api";

const manager: User = {
  id: "test-user",
  email: "test@example.test",
  name: "Pengguna Uji",
  role: "MANAGER",
  isActive: true,
  mustChangePassword: false,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

it("mengarahkan halaman terlindungi ke login dan mengirim kredensial melalui cookie", async () => {
  const fetchApi = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ error: "Sesi tidak valid." }, { status: 401 }),
    )
    .mockResolvedValueOnce(
      Response.json({ user: { ...manager, mustChangePassword: true } }),
    );
  vi.stubGlobal("fetch", fetchApi);

  open("/pengguna");
  const submit = await screen.findByRole("button", { name: "Masuk" });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: manager.email },
  });
  fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
    target: { value: "passphrase uji aman" },
  });
  fireEvent.click(submit);
  await screen.findByRole("heading", { name: "Ganti password" });
  expect(fetchApi.mock.calls[1][1]?.credentials).toBe("include");
});

it("memulihkan sesi dan menolak halaman admin bagi non-admin", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ user: manager })),
  );
  open("/pengguna");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Akses ditolak",
  );
  expect(screen.queryByRole("link", { name: "Kelola pengguna" })).toBeNull();
});
