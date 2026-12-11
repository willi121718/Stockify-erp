import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/features/shell/preferences";
import { formError, send, type User } from "./api";

export const fieldClass =
  "w-full rounded-md border border-input bg-panel px-3 py-2 text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const panelClass =
  "rounded-2xl border border-line bg-panel p-5 shadow-sm sm:p-7";

export function LoginForm({ onLogin }: { onLogin: (user: User) => void }) {
  useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      const { user } = await send<{ user: User }>("/auth/login", "POST", {
        email: form.get("email"),
        password: form.get("password"),
      });
      onLogin(user);
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={panelClass}>
      <h2 className="text-xl font-semibold tracking-tight">Masuk</h2>
      <p className="mt-1 text-sm text-muted">
        Gunakan akun yang diberikan oleh administrator.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <label className="block space-y-1 text-sm font-medium">
          Email
          <input
            className={fieldClass}
            type="email"
            name="email"
            autoComplete="username"
            maxLength={254}
            required
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          Password
          <input
            className={fieldClass}
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={256}
            required
          />
        </label>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {error}
          </p>
        )}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy ? "Memeriksa…" : "Masuk"}
        </Button>
      </form>
    </section>
  );
}

export function PasswordForm({ onChanged }: { onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (form.get("newPassword") !== form.get("confirmation")) {
      setError("Konfirmasi password belum cocok.");
      return;
    }
    setBusy(true);

    try {
      await send("/auth/change-password", "POST", {
        currentPassword: form.get("currentPassword"),
        newPassword: form.get("newPassword"),
      });
      onChanged();
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={panelClass}>
      <h2 className="text-xl font-semibold">Ganti password</h2>
      <p className="mt-2 text-sm text-muted">
        Gunakan minimal 15 karakter. Masuk kembali setelah password diganti.
      </p>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <label className="block space-y-1 text-sm font-medium">
          Password saat ini
          <input
            className={fieldClass}
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            maxLength={256}
            required
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          Password baru
          <input
            className={fieldClass}
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={15}
            maxLength={256}
            required
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          Konfirmasi password baru
          <input
            className={fieldClass}
            name="confirmation"
            type="password"
            autoComplete="new-password"
            minLength={15}
            maxLength={256}
            required
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan password"}
        </Button>
      </form>
    </section>
  );
}
