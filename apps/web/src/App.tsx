import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";
import { ApiError, request, send, type User } from "@/features/auth/api";
import {
  LoginForm,
  PasswordForm,
  panelClass,
} from "@/features/auth/credentials";
import { roleLabel, UsersPage } from "@/features/auth/users";
import { FinancePage } from "@/features/finance/FinancePage";
import { canReadFinance, financePath } from "@/features/finance/model";
import { ApiStatus } from "@/features/health/ApiStatus";
import { visibleNavigation } from "@/features/shell/navigation";
import {
  InventoryPage,
  StockHistoryPage,
} from "@/features/inventory/InventoryPage";
import { OperationsPage } from "@/features/inventory/OperationsPage";
import {
  canReadOperations,
  operations,
} from "@/features/inventory/operation-types";
import { MasterPage } from "@/features/master/MasterPage";
import { canReadMaster, masterResources } from "@/features/master/resources";
import { Shell } from "@/features/shell/Shell";
import { PageHeader, RouteState } from "@/features/shell/States";
import { SalesModule } from "@/features/sales/SalesPage";
import { canReadSales } from "@/features/sales/model";
import { PurchasingModule } from "@/features/purchasing/PurchasingPage";
import { canReadPurchasing } from "@/features/purchasing/model";

type Session = { user: User; organization?: { name: string } };

function Dashboard({
  user,
  organization,
}: {
  user: User;
  organization?: string;
}) {
  const planned = visibleNavigation(user.role)
    .flatMap((group) => group.items)
    .filter((item) => !item.path);
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Informasi ruang kerja dan akses yang tersedia."
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
          <section className={panelClass}>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-link">
              Ruang kerja
            </p>
            <h2 className="mt-3 break-words text-2xl font-semibold tracking-tight">
              Halo, {user.name}
            </h2>
            <dl className="mt-5 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Organisasi</dt>
                <dd className="mt-1 break-words font-medium">
                  {organization ?? "Memuat identitas organisasi"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Role</dt>
                <dd className="mt-1 font-medium">{roleLabel(user.role)}</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild>
                <Link to="/profil">Lihat profil</Link>
              </Button>
              {user.role === "ADMIN" && (
                <Button asChild variant="outline">
                  <Link to="/pengguna">Kelola pengguna</Link>
                </Button>
              )}
            </div>
          </section>
          <section className={panelClass}>
            <h2 className="font-semibold">Ketersediaan modul</h2>
            <ul className="mt-3 divide-y divide-line">
              {planned.map((item) => (
                <li
                  key={item.label}
                  className="flex flex-wrap justify-between gap-1 py-2 text-sm"
                >
                  <span>{item.label}</span>
                  <span className="text-muted">Segera hadir</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="grid content-start gap-5 sm:grid-cols-2 xl:grid-cols-1">
          <ApiStatus />
          <ApiStatus readiness />
        </div>
      </div>
    </>
  );
}

function Profile({
  user,
  organization,
}: {
  user: User;
  organization?: string;
}) {
  return (
    <>
      <PageHeader
        title="Profil saya"
        description="Identitas akun dari sesi aktif."
      />
      <section className={`${panelClass} max-w-xl`}>
        <dl className="grid gap-5 sm:grid-cols-2">
          {[
            ["Nama", user.name],
            ["Email", user.email],
            ["Role", roleLabel(user.role)],
            ["Organisasi", organization ?? "Belum tersedia"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className="mt-1 break-words text-sm font-semibold">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/ganti-password">Ganti password</Link>
        </Button>
      </section>
    </>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const user = session?.user;
  const organization = session?.organization?.name;

  const restore = useCallback(async (signal?: AbortSignal) => {
    setError("");
    try {
      const result = await request<Session>("/auth/me", { signal });
      if (!signal?.aborted) setSession(result);
    } catch (failure) {
      if (signal?.aborted) return;
      if (failure instanceof ApiError && failure.status === 401)
        setSession(null);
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
      setSession(null);
      setNotice("");
    } catch {
      setError("Keluar gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const password = (
    <PasswordForm
      onChanged={() => {
        setNotice("Password diganti. Silakan masuk kembali.");
        setSession(null);
      }}
    />
  );

  if (user && !user.mustChangePassword) {
    return (
      <Routes>
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route
          element={
            <Shell
              user={user}
              organization={organization}
              busy={busy}
              error={error}
              onLogout={() => void logout()}
            />
          }
        >
          <Route
            index
            element={<Dashboard user={user} organization={organization} />}
          />
          <Route
            path="/profil"
            element={<Profile user={user} organization={organization} />}
          />
          <Route path="/ganti-password" element={password} />
          <Route
            path="/pengguna"
            element={
              user.role === "ADMIN" ? (
                <UsersPage me={user} onSessionChanged={() => void restore()} />
              ) : (
                <RouteState type="forbidden" />
              )
            }
          />
          {masterResources.map((spec) => (
            <Route
              key={spec.resource}
              path={spec.path}
              element={
                canReadMaster(spec, user.role) ? (
                  <MasterPage
                    key={spec.resource}
                    spec={spec}
                    role={user.role}
                  />
                ) : (
                  <RouteState type="forbidden" />
                )
              }
            />
          ))}
          <Route
            path="/inventaris"
            element={<InventoryPage key={user.role} role={user.role} />}
          />
          {operations.map((operation) => (
            <Route
              key={operation.type}
              path={operation.path + "/:id?"}
              element={
                canReadOperations(user.role) ? (
                  <OperationsPage
                    key={operation.type + user.role}
                    operation={operation}
                    role={user.role}
                  />
                ) : (
                  <RouteState type="forbidden" />
                )
              }
            />
          ))}
          <Route
            path="/riwayat-stok"
            element={
              canReadOperations(user.role) ? (
                <StockHistoryPage role={user.role} />
              ) : (
                <RouteState type="forbidden" />
              )
            }
          />
          <Route
            path={financePath}
            element={
              canReadFinance(user.role) ? (
                <FinancePage />
              ) : (
                <RouteState type="forbidden" />
              )
            }
          />
          <Route
            path="/penjualan/*"
            element={
              canReadSales(user.role) ? (
                <SalesModule role={user.role} />
              ) : (
                <RouteState type="forbidden" />
              )
            }
          />
          <Route
            path="/pembelian/*"
            element={
              canReadPurchasing(user.role) ? (
                <PurchasingModule role={user.role} />
              ) : (
                <RouteState type="forbidden" />
              )
            }
          />
          <Route path="*" element={<RouteState type="missing" />} />
        </Route>
      </Routes>
    );
  }

  return (
    <main className="mx-auto w-full max-w-lg px-5 py-12">
      <PageHeader
        title="Stockify ERP"
        description="Aplikasi manajemen distributor barang."
      />
      {notice && (
        <p role="status" className="mb-4 text-sm text-link">
          {notice}
        </p>
      )}
      {error && (
        <div className="mb-4 space-y-3">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          {session === undefined && (
            <Button type="button" onClick={() => void restore()}>
              Coba lagi
            </Button>
          )}
        </div>
      )}
      {session === undefined ? (
        !error && (
          <p role="status" className="text-sm text-muted">
            Memeriksa sesi…
          </p>
        )
      ) : user ? (
        <Routes>
          <Route
            path="/ganti-password"
            element={
              <>
                {password}
                <Button
                  type="button"
                  variant="outline"
                  className="mt-4"
                  disabled={busy}
                  onClick={() => void logout()}
                >
                  Keluar
                </Button>
              </>
            }
          />
          <Route path="*" element={<Navigate to="/ganti-password" replace />} />
        </Routes>
      ) : (
        <Routes>
          <Route
            path="/login"
            element={
              <LoginForm
                onLogin={(identity) => {
                  setNotice("");
                  if (identity.mustChangePassword)
                    setSession({ user: identity });
                  else {
                    setSession(undefined);
                    void restore();
                  }
                }}
              />
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      )}
    </main>
  );
}
