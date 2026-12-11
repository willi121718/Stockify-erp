import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { type Role, type User } from "@/features/auth/api";
import { roleLabel } from "@/features/auth/users";
import { masterResources } from "@/features/master/resources";
import { operations } from "@/features/inventory/operation-types";
import { visibleNavigation } from "./navigation";
import { useSidebar, useTheme } from "./preferences";

function Navigation({
  role,
  compact = false,
  onSelect,
}: {
  role: Role;
  compact?: boolean;
  onSelect?: () => void;
}) {
  return (
    <nav aria-label="Navigasi utama" className="space-y-5 px-3 pb-5">
      {visibleNavigation(role).map((group) => (
        <section key={group.label}>
          <h2
            className={
              compact
                ? "sr-only"
                : "mb-1.5 px-2 text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-muted"
            }
          >
            {group.label}
          </h2>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.label}>
                {item.path ? (
                  <NavLink
                    end={
                      item.path !== "/pembelian" &&
                      item.path !== "/penjualan" &&
                      !operations.some(
                        (operation) => operation.path === item.path,
                      )
                    }
                    to={item.path}
                    onClick={onSelect}
                    aria-label={item.label}
                    title={compact ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg border px-2 py-1.5 text-sm ${isActive ? "border-primary/20 bg-accent font-semibold text-link" : "border-transparent font-medium text-muted hover:bg-accent hover:text-ink"}`
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-6 shrink-0 place-items-center rounded-md bg-background text-[0.6rem] font-bold tracking-wide"
                    >
                      {item.short}
                    </span>
                    {!compact && item.label}
                  </NavLink>
                ) : (
                  <span
                    aria-disabled="true"
                    aria-label={`${item.label} · Segera hadir`}
                    title={`${item.label} · Segera hadir`}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-muted"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-6 shrink-0 place-items-center rounded-md border border-line text-[0.55rem] font-semibold tracking-wide"
                    >
                      {item.short}
                    </span>
                    {!compact && (
                      <>
                        <span className="flex-1">{item.label}</span>
                        <span className="whitespace-nowrap text-[0.62rem]">
                          Segera hadir
                        </span>
                      </>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-5">
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground"
      >
        S
      </span>
      <span
        className={
          compact ? "sr-only" : "whitespace-nowrap text-[0.94rem] font-semibold"
        }
      >
        Stockify ERP
      </span>
    </div>
  );
}

const pages: Record<string, string> = {
  "/laporan/ringkasan-keuangan": "Ringkasan Keuangan",
  "/pembelian": "Pembelian",
  "/penjualan": "Penjualan",
  "/inventaris": "Inventaris",
  "/riwayat-stok": "Riwayat Stok",
  ...Object.fromEntries(
    operations.map((operation) => [operation.path, operation.label]),
  ),
  ...Object.fromEntries(masterResources.map((item) => [item.path, item.label])),
  "/": "Dashboard",
  "/profil": "Profil saya",
  "/pengguna": "Pengguna",
  "/ganti-password": "Ganti password",
};

export function Shell({
  user,
  organization,
  busy,
  error,
  onLogout,
}: {
  user: User;
  organization?: string;
  busy: boolean;
  error: string;
  onLogout: () => void;
}) {
  const [theme, setTheme] = useTheme();
  const [collapsed, setCollapsed] = useSidebar();
  const drawer = useRef<HTMLDialogElement>(null);
  const account = useRef<HTMLDetailsElement>(null);
  const location = useLocation();

  useEffect(() => {
    if (drawer.current?.open) drawer.current.close();
    if (account.current) account.current.open = false;
  }, [location.key]);

  return (
    <div className="min-h-dvh lg:flex">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-panel focus:p-3"
      >
        Lewati ke konten
      </a>
      <aside
        id="sidebar-desktop"
        className={`sticky top-0 hidden h-dvh shrink-0 overflow-y-auto border-r border-line bg-panel lg:block ${collapsed ? "w-16" : "w-[248px]"}`}
      >
        <Brand compact={collapsed} />
        <Navigation role={user.role} compact={collapsed} />
      </aside>
      <dialog
        ref={drawer}
        aria-label="Navigasi seluler"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(86vw,296px)] max-w-none overflow-y-auto border-r border-line bg-panel text-ink backdrop:bg-slate-950/55 lg:hidden"
      >
        <div>
          <div className="flex items-center justify-between pr-3">
            <Brand />
            <Button
              variant="outline"
              type="button"
              onClick={() => drawer.current?.close()}
            >
              Tutup
            </Button>
          </div>
          <Navigation
            role={user.role}
            onSelect={() => drawer.current?.close()}
          />
        </div>
      </dialog>
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-panel">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-7">
            <Button
              variant="outline"
              className="lg:hidden"
              aria-haspopup="dialog"
              onClick={() => drawer.current?.showModal()}
            >
              Menu
            </Button>
            <Button
              variant="outline"
              className="hidden lg:inline-flex"
              aria-controls="sidebar-desktop"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? "Perluas menu" : "Ringkas menu"}
            </Button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-muted">
                {organization ?? "Ruang kerja"}
              </p>
              <p className="truncate text-sm font-semibold">
                {pages[location.pathname] ??
                  (location.pathname.startsWith("/pembelian/")
                    ? "Pembelian"
                    : undefined) ??
                  (location.pathname.startsWith("/penjualan/")
                    ? "Penjualan"
                    : undefined) ??
                  operations.find((operation) =>
                    location.pathname.startsWith(operation.path + "/"),
                  )?.label ??
                  "Halaman"}
              </p>
            </div>
            <label className="sr-only" htmlFor="theme-select">
              Tema
            </label>
            <select
              id="theme-select"
              className="max-w-24 rounded-md border border-line bg-panel px-1.5 py-2 text-xs sm:max-w-none sm:px-2 sm:text-sm"
              value={theme}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "light" || value === "dark" || value === "system")
                  setTheme(value);
              }}
            >
              <option value="system">Sistem</option>
              <option value="light">Terang</option>
              <option value="dark">Gelap</option>
            </select>
            <details
              ref={account}
              className="relative shrink-0"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary
                aria-label="Menu akun"
                className="grid size-9 cursor-pointer list-none place-items-center rounded-full border border-line bg-accent text-sm font-semibold text-link"
              >
                {user.name.trim().slice(0, 1).toUpperCase()}
              </summary>
              <div className="absolute top-11 right-0 z-20 w-52 space-y-2 rounded-xl border border-line bg-panel p-3 shadow-lg">
                <p className="break-words text-sm font-semibold">{user.name}</p>
                <p className="text-xs text-muted">{roleLabel(user.role)}</p>
                <Link
                  to="/profil"
                  className="block rounded px-1 py-1 text-sm hover:bg-accent"
                >
                  Profil saya
                </Link>
                <Link
                  to="/ganti-password"
                  className="block rounded px-1 py-1 text-sm hover:bg-accent"
                >
                  Ganti password
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start"
                  disabled={busy}
                  onClick={onLogout}
                >
                  {busy ? "Memproses…" : "Keluar"}
                </Button>
              </div>
            </details>
          </div>
        </header>
        <main
          id="konten-utama"
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 py-7 outline-none sm:px-7 sm:py-9"
        >
          {error && (
            <p role="alert" className="mb-4 text-sm text-danger">
              {error}
            </p>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
