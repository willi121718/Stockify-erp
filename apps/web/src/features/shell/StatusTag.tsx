const completed = new Set(["POSTED", "RECEIVED", "FULFILLED", "ACTIVE"]);
const open = new Set([
  "CONFIRMED",
  "PARTIALLY_RECEIVED",
  "PARTIALLY_FULFILLED",
]);

export function StatusTag({
  status,
  label,
}: {
  status: string;
  label: string;
}) {
  const tone = completed.has(status)
    ? "bg-success-panel text-success"
    : open.has(status)
      ? "bg-warning-panel text-warning"
      : "bg-background text-muted";
  return (
    <span
      className={`inline-flex w-fit rounded-md px-2 py-1 text-xs font-semibold ${tone}`}
    >
      {label}
    </span>
  );
}
