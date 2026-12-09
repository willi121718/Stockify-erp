import { ApiStatus } from "@/features/health/ApiStatus";

export default function App() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-5 py-12 sm:px-10">
      <header className="mb-8 sm:mb-10">
        <span
          aria-hidden="true"
          className="mb-6 grid size-12 grid-cols-2 gap-1 rounded-xl bg-teal-950 p-3"
        >
          <span className="rounded-xs bg-teal-200" />
          <span className="rounded-xs bg-teal-400" />
          <span className="rounded-xs bg-teal-400" />
          <span className="rounded-xs bg-teal-600" />
        </span>
        <h1 className="text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
          Stockify ERP
        </h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-slate-600">
          Aplikasi manajemen distributor barang untuk mengelola persediaan,
          pembelian, dan penjualan.
        </p>
      </header>
      <ApiStatus />
    </main>
  );
}
