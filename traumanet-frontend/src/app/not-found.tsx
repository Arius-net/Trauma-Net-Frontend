import Link from "next/link";
import { AvisoOficial } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-app px-4 py-10">
      <div className="flex w-full max-w-[460px] flex-col gap-4 rounded-lg border border-n-200 bg-surface p-6">
        <div className="flex items-center gap-2">
          <span aria-hidden className="block size-6 shrink-0 rounded-sm bg-accent" />
          <span className="font-cond text-xl font-semibold text-brand">TraumaNet</span>
        </div>
        <p className="font-mono text-xs font-medium text-link">Error 404</p>
        <h1 className="font-cond text-2xl font-bold leading-[30px] text-n-900">Página no encontrada</h1>
        <p className="text-sm text-n-700">
          La ruta solicitada no existe o no está disponible en TraumaNet. Regresa a tu vista inicial para continuar.
        </p>
        <div className="pt-1">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#13307a] max-sm:min-h-12"
          >
            Ir a mi vista inicial
          </Link>
        </div>
        <AvisoOficial className="pt-2" />
      </div>
    </div>
  );
}
