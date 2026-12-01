"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { AvisoOficial, Button } from "@/components/ui";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-app px-4 py-10">
      <div
        role="alert"
        className="flex w-full max-w-[460px] flex-col gap-4 rounded-lg border border-n-200 bg-surface p-6"
      >
        <div className="flex items-center gap-2 text-brand">
          <AlertTriangle className="size-5 shrink-0" aria-hidden />
          <span className="font-cond text-xl font-semibold">TraumaNet</span>
        </div>
        <h1 className="font-cond text-2xl font-bold leading-[30px] text-n-900">
          Ocurrió un error inesperado
        </h1>
        <p className="text-sm text-n-700">
          No se pudo mostrar esta vista correctamente. Puedes intentar cargarla de nuevo o volver a tu vista inicial.
        </p>
        {error?.message && (
          <p className="rounded-md border border-n-200 bg-subtle px-3 py-2 font-mono text-xs text-n-700">
            {error.message}
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button onClick={reset}>Reintentar</Button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-n-300 bg-surface px-4 py-3 text-sm font-semibold text-n-900 hover:bg-n-50 max-sm:min-h-12"
          >
            Ir a mi vista inicial
          </Link>
        </div>
        <AvisoOficial className="pt-2" />
      </div>
    </div>
  );
}
