import { useEffect, useState } from "react";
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

function isHealthy(payload: unknown): boolean {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "status" in payload &&
    payload.status === "ok" &&
    "service" in payload &&
    payload.service === "stockify-api"
  );
}

export function ApiStatus() {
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
        const response = await fetch(healthUrl, { signal, cache: "no-store" });
        if (!response.ok || !isHealthy(await response.json())) {
          throw new Error("Invalid health response");
        }
        if (!cleanup.signal.aborted) setConnection("connected");
      } catch {
        if (!cleanup.signal.aborted) setConnection("unavailable");
      }
    }

    void checkHealth();
    return () => cleanup.abort();
  }, [attempt]);

  const content = statusContent[connection];

  function retry() {
    setConnection("loading");
    setAttempt((current) => current + 1);
  }

  return (
    <section
      aria-labelledby="connection-heading"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
        <h2
          id="connection-heading"
          className="text-sm font-semibold text-slate-600"
        >
          Status koneksi backend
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
            <p className="font-semibold text-slate-900">{content.title}</p>
            <p className="mt-1 text-sm text-slate-600">{content.description}</p>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-100 px-5 py-4 sm:px-7">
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
