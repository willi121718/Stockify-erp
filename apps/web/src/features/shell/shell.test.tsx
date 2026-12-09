import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/App";
import type { User } from "@/features/auth/api";

const user: User = {
  id: "fixture",
  name: "Admin Uji",
  email: "admin@example.test",
  role: "ADMIN",
  isActive: true,
  mustChangePassword: false,
};

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}
function sessionFixture() {
  return Response.json({ user, organization: { name: "Organisasi Uji" } });
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.unstubAllGlobals();
});

it("menahan shell selama verifikasi dan memulihkan tema serta preferensi sidebar", async () => {
  let resolveSession: (response: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(
      () =>
        new Promise((resolve) => {
          resolveSession = resolve;
        }),
    ),
  );
  localStorage.setItem("stockify-theme", "dark");
  localStorage.setItem("stockify-sidebar", "collapsed");
  open("/profil");

  expect(screen.queryByRole("navigation")).toBeNull();
  await act(async () => resolveSession(sessionFixture()));
  await screen.findByRole("heading", { name: "Profil saya" });
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(screen.getByText(user.email)).toBeTruthy();
  expect(screen.getAllByText("Organisasi Uji")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Perluas menu" }));
  expect(localStorage.getItem("stockify-sidebar")).toBe("expanded");
  fireEvent.change(screen.getByLabelText("Tema"), {
    target: { value: "light" },
  });
  expect(document.documentElement.dataset.theme).toBe("light");
});

it("menampilkan not-found dalam shell yang terautentikasi", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockResolvedValueOnce(sessionFixture()),
  );
  open("/bukan-halaman");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Halaman tidak ditemukan",
  );
});

it("menampilkan kegagalan pemulihan sesi dan retry", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError())
      .mockResolvedValueOnce(sessionFixture()),
  );
  open("/profil");
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
  await screen.findByRole("heading", { name: "Profil saya" });
});

it("menampilkan empty state daftar pengguna", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(sessionFixture())
      .mockResolvedValueOnce(Response.json({ users: [] })),
  );
  open("/pengguna");
  await screen.findByText("Belum ada pengguna.");
});
