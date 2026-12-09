import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  formError,
  request,
  roles,
  send,
  type Role,
  type User,
} from "./api";
import { fieldClass, panelClass } from "./credentials";

const roleLabels: Record<Role, string> = {
  ADMIN: "Admin",
  WAREHOUSE: "Gudang",
  PURCHASING: "Pembelian",
  SALES: "Penjualan",
  MANAGER: "Manajer",
};
export const roleLabel = (role: Role) => roleLabels[role];

function RoleField({ role = "WAREHOUSE" }: { role?: Role }) {
  return (
    <label className="block space-y-1 text-sm font-medium">
      Role
      <select className={fieldClass} name="role" defaultValue={role}>
        {roles.map((value) => (
          <option key={value} value={value}>
            {roleLabel(value)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function UsersPage({
  me,
  onSessionChanged,
}: {
  me: User;
  onSessionChanged: () => void;
}) {
  const [users, setUsers] = useState<User[]>();
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = users?.find((user) => user.id === selected);

  useEffect(() => {
    const controller = new AbortController();
    void request<{ users: User[] }>("/users", { signal: controller.signal })
      .then((result) => setUsers(result.users))
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, []);

  function submit(action: "create" | "edit" | "reset") {
    return async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const target = event.currentTarget;
      const data = new FormData(target);
      setError("");
      setNotice("");
      setBusy(true);
      try {
        if (action === "create") {
          const { user } = await send<{ user: User }>(
            "/users",
            "POST",
            Object.fromEntries(data),
          );
          setUsers((current) => (current ? [...current, user] : [user]));
          target.reset();
          setNotice(
            "Akun dibuat. Pengguna perlu mengganti password sementara.",
          );
        } else if (chosen && action === "edit") {
          const { user } = await send<{ user: User }>(
            `/users/${chosen.id}`,
            "PATCH",
            {
              name: data.get("name"),
              role: data.get("role"),
              isActive: data.has("isActive"),
            },
          );
          setUsers((current) =>
            current?.map((entry) => (entry.id === user.id ? user : entry)),
          );
          setNotice("Perubahan akun disimpan.");
          if (user.id === me.id) onSessionChanged();
        } else if (chosen) {
          await send(`/users/${chosen.id}/reset-password`, "POST", {
            password: data.get("password"),
          });
          target.reset();
          setNotice("Password sementara diterapkan dan sesi akun dicabut.");
          if (chosen.id === me.id) onSessionChanged();
        }
      } catch (failure) {
        setError(formError(failure));
        if (failure instanceof ApiError && failure.status === 401)
          onSessionChanged();
      } finally {
        setBusy(false);
      }
    };
  }

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-semibold">Kelola pengguna</h2>
      {notice && (
        <p role="status" className="text-sm text-link">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <section className={panelClass}>
        <h3 className="font-semibold">Daftar pengguna</h3>
        {!users && !error && (
          <p role="status" className="mt-3 text-sm">
            Memuat pengguna…
          </p>
        )}
        {users?.length === 0 && (
          <p className="mt-3 text-sm text-muted">Belum ada pengguna.</p>
        )}
        <ul className="mt-2 divide-y divide-line">
          {users?.map((user) => (
            <li
              key={user.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium">{user.name}</p>
                <p className="break-all text-sm text-muted">{user.email}</p>
                <p className="text-xs text-muted">
                  {roleLabel(user.role)} ·{" "}
                  {user.isActive ? "Aktif" : "Nonaktif"}
                </p>
              </div>
              <Button
                variant="outline"
                aria-label={`Edit ${user.name}`}
                type="button"
                onClick={() => setSelected(user.id)}
              >
                Edit
              </Button>
            </li>
          ))}
        </ul>
      </section>
      {chosen && (
        <section className={panelClass} key={chosen.id}>
          <h3 className="font-semibold">Edit {chosen.name}</h3>
          <form
            aria-label="Edit pengguna"
            className="mt-4 space-y-3"
            onSubmit={submit("edit")}
          >
            <label className="block space-y-1 text-sm font-medium">
              Nama
              <input
                className={fieldClass}
                name="name"
                defaultValue={chosen.name}
                maxLength={120}
                required
              />
            </label>
            <RoleField role={chosen.role} />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={chosen.isActive}
              />{" "}
              Akun aktif
            </label>
            <Button type="submit" disabled={busy}>
              Simpan perubahan
            </Button>
          </form>
          <form
            aria-label="Reset password"
            className="mt-5 space-y-3 border-t border-line pt-4"
            onSubmit={submit("reset")}
          >
            <label className="block space-y-1 text-sm font-medium">
              Password sementara baru
              <input
                className={fieldClass}
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={15}
                maxLength={256}
                required
              />
            </label>
            <Button variant="outline" type="submit" disabled={busy}>
              Reset password
            </Button>
          </form>
        </section>
      )}
      <section className={panelClass}>
        <h3 className="font-semibold">Buat pengguna</h3>
        <form
          aria-label="Buat pengguna"
          className="mt-4 space-y-3"
          onSubmit={submit("create")}
        >
          <label className="block space-y-1 text-sm font-medium">
            Nama
            <input
              className={fieldClass}
              name="name"
              maxLength={120}
              required
            />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Email
            <input
              className={fieldClass}
              name="email"
              type="email"
              maxLength={254}
              required
            />
          </label>
          <RoleField />
          <label className="block space-y-1 text-sm font-medium">
            Password sementara
            <input
              className={fieldClass}
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={15}
              maxLength={256}
              required
            />
          </label>
          <p className="text-sm text-muted">Gunakan minimal 15 karakter.</p>
          <Button type="submit" disabled={busy}>
            Buat akun
          </Button>
        </form>
      </section>
    </div>
  );
}
