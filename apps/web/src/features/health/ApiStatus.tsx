import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const healthUrl = `${apiUrl.replace(/\/+$/, "")}/api/health`;

const statusContent = {
  loading: {
    title: "Sedang menghubungkan ke API",
    description: "Memeriksa apakah layanan dapat dijangkau.",
    action: "Memeriksa…",
  },
  connected: {
    title: "Terhubung ke API",
    description: "Layanan Stockify merespons.",
    action: "Periksa ulang",
  },
  unavailable: {
    title: "API tidak tersedia",
    description: "Koneksi gagal. Coba periksa kembali.",
    action: "Coba lagi",
  },
};

type Connection = keyof typeof statusContent;

function isHealthy(payload: unknown, expected: string): boolean {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "status" in payload &&
    payload.status === expected &&
    "service" in payload &&
    payload.service === "stockify-api"
  );
}

export function ApiStatus({ readiness = false }: { readiness?: boolean } = {}) {
  const heading = useId();
  const [connection, setConnection] = useState<Connection>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const cleanup = new AbortController();
    const signal = AbortSignal.any([
      cleanup.signal,
      AbortSignal.timeout(5_000),
    ]);

    async function checkHealth() {
      try {
        const response = await fetch(
          readiness ? healthUrl.replace(/health$/, "ready") : healthUrl,
          { signal, cache: "no-store" },
        );
        if (
          !response.ok ||
          !isHealthy(await response.json(), readiness ? "ready" : "ok")
        ) {
          throw new Error("Invalid health response");
        }
        if (!cleanup.signal.aborted) setConnection("connected");
      } catch {
        if (!cleanup.signal.aborted) setConnection("unavailable");
      }
    }

    void checkHealth();
    return () => cleanup.abort();
  }, [attempt, readiness]);

  const content = statusContent[connection];

  function retry() {
    setConnection("loading");
    setAttempt((current) => current + 1);
  }

  return (
    <section
      aria-labelledby={heading}
      className="rounded-2xl border border-line bg-panel shadow-sm"
    >
      <div className="px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
        <h2 id={heading} className="text-sm font-semibold text-muted">
          {readiness ? "Kesiapan database" : "Status koneksi backend"}
        </h2>
        <div
          role="status"
          data-state={connection}
          className="mt-4 flex items-start gap-3"
        >
          <span
            aria-hidden="true"
            className="mt-1.5 size-2.5 shrink-0 rounded-full bg-amber-500 [[data-state=connected]>&]:bg-emerald-600 [[data-state=unavailable]>&]:bg-red-600"
          />
          <div>
            <p className="font-semibold text-ink">
              {readiness
                ? {
                    loading: "Memeriksa database",
                    connected: "Database siap",
                    unavailable: "Database tidak tersedia",
                  }[connection]
                : content.title}
            </p>
            <p className="mt-1 text-sm text-muted">
              {readiness
                ? {
                    loading: "Memeriksa kesiapan penyimpanan.",
                    connected: "Pemeriksaan penyimpanan berhasil.",
                    unavailable: "Pemeriksaan penyimpanan gagal.",
                  }[connection]
                : content.description}
            </p>
          </div>
        </div>
      </div>
      <div className="border-t border-line px-5 py-4 sm:px-7">
        <Button
          type="button"
          onClick={retry}
          disabled={connection === "loading"}
        >
          {content.action}
        </Button>
      </div>
    </section>
  );
}
