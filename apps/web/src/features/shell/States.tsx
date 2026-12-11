import { Link } from "react-router";

export function PageHeader({
  title,
  description,
  compact = false,
}: {
  title: string;
  description?: string;
  compact?: boolean;
}) {
  return (
    <header className={compact ? undefined : "mb-6"}>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[2rem]">
        {title}
      </h1>
      {description && (
        <p
          className={
            compact
              ? "text-sm text-muted"
              : "mt-2 text-sm leading-relaxed text-muted"
          }
        >
          {description}
        </p>
      )}
    </header>
  );
}

const messages = {
  forbidden: [
    "Akses ditolak",
    "Akun Anda tidak memiliki izin untuk halaman ini.",
  ],
  missing: ["Halaman tidak ditemukan", "Alamat yang dibuka tidak tersedia."],
} as const;

export function RouteState({ type }: { type: keyof typeof messages }) {
  const [title, detail] = messages[type];
  return (
    <section className="rounded-xl border border-line bg-panel p-6">
      <div role="alert">
        <PageHeader title={title} description={detail} />
      </div>
      <Link className="font-medium text-link hover:underline" to="/">
        Kembali ke Dashboard
      </Link>
    </section>
  );
}
