import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { formError, request } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { formatIdr } from "@/features/master/resources";
import { PageHeader } from "@/features/shell/States";
import { financeTitle, type Period, type Summary } from "./model";

type Metric = { label: string; amount: string };
function Metrics({ metrics }: { metrics: Metric[] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(({ label, amount }) => (
        <div
          key={label}
          className="min-w-0 rounded-lg border border-line bg-background px-4 py-3"
        >
          <dt className="text-sm font-medium text-muted">{label}</dt>
          <dd className="mt-2 text-xl font-semibold tabular-nums [overflow-wrap:anywhere]">
            {formatIdr(amount)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SummaryValues({ summary }: { summary: Summary }) {
  const activity: Metric[] = [];
  const outstanding: Metric[] = [];
  if (summary.purchase) {
    activity.push(
      { label: "Nilai pesanan pembelian", amount: summary.purchase.orderValue },
      {
        label: "Nilai penerimaan barang",
        amount: summary.purchase.receivedValue,
      },
    );
    outstanding.push({
      label: "Sisa nilai pesanan pembelian",
      amount: summary.purchase.outstandingValue,
    });
  }
  if (summary.sales) {
    activity.push(
      { label: "Nilai pesanan penjualan", amount: summary.sales.orderValue },
      { label: "Nilai pengeluaran barang", amount: summary.sales.issuedValue },
    );
    outstanding.push({
      label: "Sisa nilai pesanan penjualan",
      amount: summary.sales.outstandingValue,
    });
  }
  const { startDate, endDate } = summary.period;
  const snapshot = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: summary.timezone,
  }).format(new Date(summary.snapshotAt));
  return (
    <div className="space-y-4">
      <section className={panelClass} aria-labelledby="finance-activity">
        <h2 id="finance-activity" className="text-lg font-semibold">
          Aktivitas periode
        </h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          <time dateTime={startDate}>{startDate}</time> sampai{" "}
          <time dateTime={endDate}>{endDate}</time> · {summary.timezone}
        </p>
        {!(summary.purchase?.hasActivity || summary.sales?.hasActivity) && (
          <p className="mb-4 text-sm text-muted" role="status">
            Tidak ada aktivitas dalam periode ini.
          </p>
        )}
        <Metrics metrics={activity} />
      </section>
      <section className={panelClass} aria-labelledby="finance-outstanding">
        <h2 id="finance-outstanding" className="text-lg font-semibold">
          Sisa pesanan saat ini
        </h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          Snapshot <time dateTime={summary.snapshotAt}>{snapshot}</time>{" "}
          {summary.timezone === "Asia/Jakarta" ? "WIB" : summary.timezone}.
          Mencakup pesanan terbuka dari seluruh periode.
        </p>
        <Metrics metrics={outstanding} />
      </section>
    </div>
  );
}

export function FinancePage() {
  const [draft, setDraft] = useState<Period>();
  const [period, setPeriod] = useState<Period>();
  const [summary, setSummary] = useState<Summary>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const query = period ? "?" + new URLSearchParams(period) : "";
    setSummary(undefined);
    setError("");
    void request<Summary>("/finance/summary" + query, {
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        setDraft((current) => current ?? result.period);
        setSummary(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [period, attempt]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setSummary(undefined);
    setError("");
    setPeriod({ ...draft });
  }

  return (
    <>
      <PageHeader
        title={financeTitle}
        description="Nilai transaksi operasional dalam rupiah. Pembayaran, arus kas, dan laporan laba rugi berada di luar ringkasan ini."
      />
      <section className={panelClass + " mb-4"} aria-label="Filter periode">
        <form
          className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={apply}
        >
          <label className="text-sm font-medium">
            Tanggal mulai
            <input
              name="startDate"
              className={fieldClass}
              type="date"
              required
              value={draft?.startDate ?? ""}
              onChange={(event) =>
                setDraft({
                  startDate: event.target.value,
                  endDate: draft?.endDate ?? "",
                })
              }
            />
          </label>
          <label className="text-sm font-medium">
            Tanggal akhir
            <input
              name="endDate"
              className={fieldClass}
              type="date"
              required
              min={draft?.startDate || undefined}
              value={draft?.endDate ?? ""}
              onChange={(event) =>
                setDraft({
                  startDate: draft?.startDate ?? "",
                  endDate: event.target.value,
                })
              }
            />
          </label>
          <Button type="submit" className="sm:justify-self-start">
            Terapkan periode
          </Button>
        </form>
      </section>
      {!summary && !error && (
        <p role="status" className="text-sm text-muted">
          Memuat ringkasan keuangan…
        </p>
      )}
      {error && (
        <div className={panelClass + " space-y-2"}>
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <Button
            variant="outline"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Coba lagi
          </Button>
        </div>
      )}
      {summary && <SummaryValues summary={summary} />}
    </>
  );
}
