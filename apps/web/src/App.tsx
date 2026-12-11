import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router";
import {
  AuditPage,
  SettingsPage,
} from "@/features/administration/Administration";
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
import { Dashboard } from "@/features/dashboard/Dashboard";
import { ReportsPage } from "@/features/reports/ReportsPage";
import { reportsPath } from "@/features/reports/model";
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
            path="/audit"
            element={
              user.role === "MANAGER" ? (
                <AuditPage />
              ) : (
                <RouteState type="forbidden" />
              )
            }
          />
          <Route
            path="/pengaturan"
            element={
              user.role === "ADMIN" ? (
                <SettingsPage onSaved={() => void restore()} />
              ) : (
                <RouteState type="forbidden" />
              )
            }
          />{" "}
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
            path={reportsPath + "/:dataset?"}
            element={<ReportsPage role={user.role} />}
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
    <main className="login-background grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-7 flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-sm"
          >
            S
          </span>
          <PageHeader
            title="Stockify ERP"
            description="Operasional distribusi barang"
            compact
          />
        </div>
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
            <Route
              path="*"
              element={<Navigate to="/ganti-password" replace />}
            />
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
      </div>
    </main>
  );
}
