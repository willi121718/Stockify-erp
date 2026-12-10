import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { formError, request, send } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { PageHeader } from "@/features/shell/States";

type Organization = { name: string; currency: string; timezone: string };
const settingsPath = "/settings/organization";

export function SettingsPage({ onSaved }: { onSaved: () => void }) {
  const [organization, setOrganization] = useState<Organization>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void request<{ organization: Organization }>(settingsPath, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setOrganization(data.organization);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const data = await send<{ organization: Organization }>(
        settingsPath,
        "PATCH",
        { name },
      );
      setOrganization(data.organization);
      setNotice("Pengaturan organisasi disimpan.");
      onSaved();
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Pengaturan organisasi" />
      <section className={panelClass + " max-w-xl"}>
        {error && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mb-3 text-sm text-link">
            {notice}
          </p>
        )}
        {organization ? (
          <form
            key={organization.name}
            onSubmit={(event) => void save(event)}
            className="grid gap-4"
          >
            <label className="grid gap-1.5 text-sm">
              Nama organisasi
              <input
                name="name"
                className={fieldClass}
                defaultValue={organization.name}
                required
                maxLength={120}
              />
            </label>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-muted">Mata uang</dt>
                <dd>{organization.currency}</dd>
              </div>
              <div>
                <dt className="text-muted">Zona waktu</dt>
                <dd>{organization.timezone}</dd>
              </div>
            </dl>
            <Button
              type="submit"
              className="justify-self-start"
              disabled={busy}
            >
              Simpan
            </Button>
          </form>
        ) : error ? (
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              setAttempt((n) => n + 1);
            }}
          >
            Coba lagi
          </Button>
        ) : (
          <p role="status" className="text-sm text-muted">
            Memuat pengaturan…
          </p>
        )}
      </section>
    </>
  );
}

const actionLabels: Record<string, string> = {
  USER_CREATED: "Pengguna dibuat",
  USER_NAME_CHANGED: "Nama pengguna diubah",
  USER_ROLE_CHANGED: "Peran pengguna diubah",
  USER_STATUS_CHANGED: "Status pengguna diubah",
  USER_PASSWORD_RESET: "Password pengguna direset",
  PASSWORD_CHANGED: "Password pribadi diubah",
  ORGANIZATION_NAME_CHANGED: "Nama organisasi diubah",
};

type Event = {
  id: string;
  action: string;
  createdAt: string;
  actorId: string;
  targetUserId: string | null;
  actor: { name: string };
  targetUser: { name: string } | null;
};
const eventTime = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Jakarta",
});

export function AuditPage() {
  const [result, setResult] = useState<{ items: Event[]; hasNext: boolean }>();
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void request<{ items: Event[]; hasNext: boolean }>(`/audit?page=${page}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [page, attempt]);

  function changePage(next: number) {
    setResult(undefined);
    setError("");
    setPage(next);
    setAttempt((n) => n + 1);
  }

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Tindakan keamanan administratif dan perubahan password. Waktu Asia/Jakarta."
      />
      <section className={panelClass}>
        {error ? (
          <div className="grid justify-items-start gap-3">
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
            <Button variant="outline" onClick={() => changePage(page)}>
              Coba lagi
            </Button>
          </div>
        ) : !result ? (
          <p role="status" className="text-sm text-muted">
            Memuat audit…
          </p>
        ) : result.items.length ? (
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Kejadian audit"
          >
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="border-b border-line">
                <tr>
                  {["Waktu", "Tindakan", "Aktor", "Target"].map((label) => (
                    <th scope="col" key={label} className="px-3 py-2">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <time dateTime={item.createdAt}>
                        {eventTime.format(new Date(item.createdAt))}
                      </time>
                    </td>
                    <td className="px-3 py-2">
                      {actionLabels[item.action] ?? item.action}
                    </td>
                    <td className="px-3 py-2">
                      {item.actor.name}
                      <span className="block break-all text-xs text-muted">
                        {item.actorId}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {item.targetUser?.name ?? "Organisasi"}
                      {item.targetUserId && (
                        <span className="block break-all text-xs text-muted">
                          {item.targetUserId}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Belum ada kejadian audit pada halaman ini.
          </p>
        )}
        {result && (page > 1 || result.hasNext) && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => changePage(page - 1)}
            >
              Sebelumnya
            </Button>
            <span className="text-sm">Halaman {page}</span>
            <Button
              variant="outline"
              disabled={!result.hasNext}
              onClick={() => changePage(page + 1)}
            >
              Berikutnya
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
