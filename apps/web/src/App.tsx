import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";
import { ApiError, request, send, type User } from "@/features/auth/api";
import {
  LoginForm,
  PasswordForm,
  panelClass,
} from "@/features/auth/credentials";
import { roleLabel, UsersPage } from "@/features/auth/users";
import { ApiStatus } from "@/features/health/ApiStatus";

export default function App() {
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const restore = useCallback(async (signal?: AbortSignal) => {
    setError("");
    try {
      const result = await request<{ user: User }>("/auth/me", { signal });
      if (!signal?.aborted) setUser(result.user);
    } catch (failure) {
      if (signal?.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) setUser(null);
      else setError("Sesi tidak dapat diperiksa. Coba lagi.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void restore(controller.signal);
    return () => controller.abort();
  }, [restore]);

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await send("/auth/logout", "POST");
      setUser(null);
      setNotice("");
    } catch {
      setError("Keluar gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function protectedPage(
    content: (identity: User) => ReactNode,
    passwordPage = false,
  ) {
    if (!user) return <Navigate to="/login" replace />;
    if (user.mustChangePassword && !passwordPage)
      return <Navigate to="/ganti-password" replace />;
    return content(user);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-10 sm:py-12">
      <header className="mb-7 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Stockify ERP
        </h1>
        <p className="text-sm text-slate-700">
          Aplikasi manajemen distributor barang.
        </p>
      </header>
      {notice && (
        <p role="status" className="mb-4 text-sm text-teal-900">
          {notice}
        </p>
      )}
      {error && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-red-800">
            {error}
          </p>
          {user === undefined && (
            <Button type="button" onClick={() => void restore()}>
              Coba lagi
            </Button>
          )}
        </div>
      )}
      {user === undefined ? (
        !error && (
          <p role="status" className="text-sm text-slate-700">
            Memeriksa sesi…
          </p>
        )
      ) : (
        <>
          {user && (
            <nav
              aria-label="Akun"
              className="mb-6 flex flex-wrap items-center gap-3 text-sm"
            >
              {!user.mustChangePassword && (
                <Link className="underline" to="/">
                  Beranda
                </Link>
              )}
              {!user.mustChangePassword && user.role === "ADMIN" && (
                <Link className="underline" to="/pengguna">
                  Kelola pengguna
                </Link>
              )}
              <Link className="underline" to="/ganti-password">
                Ganti password
              </Link>
              <Button
                variant="outline"
                type="button"
                disabled={busy}
                onClick={() => void logout()}
              >
                {busy ? "Memproses…" : "Keluar"}
              </Button>
            </nav>
          )}
          <Routes>
            <Route
              path="/login"
              element={
                user ? (
                  <Navigate
                    to={user.mustChangePassword ? "/ganti-password" : "/"}
                    replace
                  />
                ) : (
                  <LoginForm
                    onLogin={(identity) => {
                      setNotice("");
                      setUser(identity);
                    }}
                  />
                )
              }
            />
            <Route
              path="/"
              element={protectedPage((identity) => (
                <>
                  <section className={`${panelClass} mb-5`}>
                    <h2 className="text-xl font-semibold">
                      Halo, {identity.name}
                    </h2>
                    <p className="mt-2 text-sm text-slate-600">
                      {roleLabel(identity.role)}
                    </p>
                  </section>
                  <ApiStatus />
                </>
              ))}
            />
            <Route
              path="/ganti-password"
              element={protectedPage(
                () => (
                  <PasswordForm
                    onChanged={() => {
                      setNotice("Password diganti. Silakan masuk kembali.");
                      setUser(null);
                    }}
                  />
                ),
                true,
              )}
            />
            <Route
              path="/pengguna"
              element={protectedPage((identity) =>
                identity.role === "ADMIN" ? (
                  <UsersPage
                    me={identity}
                    onSessionChanged={() => void restore()}
                  />
                ) : (
                  <p role="alert">Akses ditolak. Halaman ini khusus admin.</p>
                ),
              )}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </>
      )}
    </main>
  );
}
