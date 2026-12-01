"use client";

/**
 * Asistente de evaluación de despacho (5 pasos). Paramédico y CRUM («Nueva evaluación de despacho»).
 * POST /dispatch/evaluate-and-assign (crea un FRAP nuevo en cada envío; sin reintentos automáticos).
 * GET /network/hospitals solo para el CRUM (hospital preferido).
 */
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Zap } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  buildRequest,
  DESPACHO_PRESETS,
  initialForm,
  todosLosPasosValidos,
  validarPaso,
  type DespachoPreset,
  type FormState,
} from "@/components/despacho/form";
import { Paso1, Paso2, Paso3, Paso4, Paso5 } from "@/components/despacho/steps";
import { guardarResultado } from "@/components/despacho/store";
import { useNotify } from "@/components/Notifications";
import { AvisoOficial, Button, cx } from "@/components/ui";
import { api, isApiError } from "@/lib/api";
import { INCIDENTE_CORTO } from "@/lib/labels";
import { useSession } from "@/lib/session";
import { useQuery } from "@/lib/useQuery";
import type { DispatchEvaluateResponse, NivelTriage } from "@/types/api";

const TITULOS = ["Paciente y escena", "Signos vitales", "Tipo de incidente", "Detalle clínico", "Revisar y enviar"];

export default function DespachoPage() {
  return (
    <AppShell roles={["PARAMEDICO", "CRUM"]} narrow>
      <Asistente />
    </AppShell>
  );
}

function esRespuestaDespacho(b: unknown): b is DispatchEvaluateResponse {
  return !!b && typeof b === "object" && "estado_despacho" in b && "frap_id" in b;
}

function Asistente() {
  const { user } = useSession();
  const esCrum = user?.rol === "CRUM";
  const router = useRouter();
  const notify = useNotify();
  const [paso, setPaso] = useState(1);
  const [f, setF] = useState<FormState>(initialForm);
  const [presetActivo, setPresetActivo] = useState<DespachoPreset["id"] | null>(null);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [enviando, setEnviando] = useState(false);
  const enviado = useRef(false);
  const red = useQuery(esCrum ? "red" : null, () => api.networkHospitals());

  const errores = useMemo(() => validarPaso(paso, f, esCrum), [paso, f, esCrum]);
  const valido = Object.keys(errores).length === 0;
  const todoValido = useMemo(() => todosLosPasosValidos(f, esCrum), [f, esCrum]);

  // El error de un campo se muestra en cuanto el usuario sale de él (blur).
  const err = (k: string) => (touched.has(k) ? errores[k] : undefined);
  const touch = (k: string) => setTouched((t) => (t.has(k) ? t : new Set(t).add(k)));
  const set = (fn: (s: FormState) => FormState) => setF((s) => fn(s));

  function aplicarPreset(preset: DespachoPreset) {
    if (enviando) return;
    setF(preset.crear());
    setTouched(new Set());
    setPresetActivo(preset.id);
    notify(
      `Preset cargado: ${preset.label} (${preset.zona})`,
      "Todos los pasos fueron rellenados con valores de prueba válidos."
    );
  }

  function irA(n: number) {
    setPaso(n);
    window.scrollTo({ top: 0 });
  }

  async function enviar() {
    // Guardas contra doble envío: estado + ref síncrona.
    if (enviando || enviado.current || !todoValido) return;
    enviado.current = true;
    setEnviando(true);
    const payload = buildRequest(f, esCrum);
    const idManual = f.id_sintetico.trim();
    const metaPara = (frapId: string) => ({
      paciente: idManual || `FRAP ${frapId.slice(-8)}`,
      triage: f.triage as NivelTriage,
    });
    try {
      const respuesta = await api.evaluateAndAssign(payload);
      guardarResultado({ respuesta, recibidoEn: Date.now(), ...metaPara(respuesta.frap_id) });
      router.replace("/despacho/resultado");
    } catch (e) {
      if (isApiError(e) && e.kind === "conflict" && esRespuestaDespacho(e.body)) {
        // 409 = sin asignación con el mismo payload.
        guardarResultado({ respuesta: e.body, recibidoEn: Date.now(), ...metaPara(e.body.frap_id) });
        router.replace("/despacho/resultado");
        return;
      }
      if (isApiError(e) && e.kind === "unavailable") {
        // 503 PartialWriteError: el FRAP quedó guardado como sin_asignacion.
        const frapId = esRespuestaDespacho(e.body) ? e.body.frap_id : null;
        notify(
          "No se pudo guardar",
          "El FRAP quedó registrado como sin asignación. Revisa Expedientes antes de volver a enviar."
        );
        router.replace(frapId ? `/expedientes/${frapId}` : "/expedientes");
        return;
      }
      if (isApiError(e) && e.kind === "unauthorized") return;
      if (isApiError(e) && e.kind === "network") {
        notify(
          "No se confirmó el envío",
          "Se perdió la conexión. El FRAP pudo haberse registrado: revisa Expedientes antes de volver a enviar."
        );
      } else {
        notify("No se pudo enviar la evaluación", isApiError(e) ? e.message : undefined);
      }
      // Sin reintento automático: el usuario decide tras revisar.
      enviado.current = false;
      setEnviando(false);
    }
  }

  const titulo =
    paso === 4 && f.tipo ? `${TITULOS[3]} · ${INCIDENTE_CORTO[f.tipo]}` : TITULOS[paso - 1];
  const props = { f, set, err, touch };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full max-w-[640px] flex-col">
      <div className="flex flex-1 flex-col gap-4 px-4 pb-6 pt-4">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-link">
            Paso {paso} de 5{esCrum && paso === 1 ? " · Nueva evaluación de despacho" : ""}
          </p>
          <div className="flex gap-1" aria-hidden>
            {TITULOS.map((_, i) => (
              <span key={i} className={cx("h-1 flex-1 rounded-sm", i < paso ? "bg-accent" : "bg-n-200")} />
            ))}
          </div>
        </div>
        <section
          aria-label="Presets rápidos de prueba"
          className="flex flex-col gap-3 rounded-lg border border-n-200 bg-surface p-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Zap className="size-4 text-accent" aria-hidden />
              <h2 className="text-xs font-semibold uppercase tracking-wide text-n-800">Presets rápidos de prueba</h2>
            </div>
            {todoValido && paso < 5 && (
              <button
                type="button"
                disabled={enviando}
                onClick={() => irA(5)}
                className="inline-flex items-center gap-1 rounded-sm text-xs font-semibold text-link hover:underline disabled:opacity-60"
              >
                Ir a revisar y enviar (Paso 5)
                <ArrowRight className="size-3.5" aria-hidden />
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DESPACHO_PRESETS.map((p) => {
              const sel = presetActivo === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={enviando}
                  aria-pressed={sel}
                  onClick={() => aplicarPreset(p)}
                  className={cx(
                    "flex min-h-11 flex-col items-start gap-0.5 rounded-md border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                    sel
                      ? "border-2 border-accent bg-selected"
                      : "border-n-200 bg-subtle hover:border-n-300 hover:bg-surface"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={cx("text-xs font-semibold", sel ? "text-link" : "text-n-900")}>
                      {p.label} ({p.zona})
                    </span>
                    <span className="font-mono text-[11px] text-n-700">{p.protocolo}</span>
                  </div>
                  <span className="text-[11px] leading-4 text-n-700">{p.resumen}</span>
                </button>
              );
            })}
          </div>
        </section>

        <h1 className="font-cond text-[26px] font-bold leading-8 text-n-900">{titulo}</h1>

        {paso === 1 && <Paso1 {...props} />}
        {paso === 2 && <Paso2 {...props} />}
        {paso === 3 && <Paso3 {...props} />}
        {paso === 4 && <Paso4 {...props} />}
        {paso === 5 && <Paso5 {...props} esCrum={esCrum} hospitales={red.data?.hospitales} />}

        <AvisoOficial className="mt-2" />
      </div>

      <div className="sticky bottom-0 border-t border-n-200 bg-surface px-4 py-3">
        {!(paso < 5 ? valido : todoValido) && (
          <p className="mb-2 text-xs text-n-700" aria-live="polite">
            Completa o corrige los campos de este paso para continuar.
          </p>
        )}
        <div className="flex gap-3">
          {paso > 1 && (
            <Button variant="secondary" className="flex-1" disabled={enviando} onClick={() => irA(paso - 1)}>
              Atrás
            </Button>
          )}
          {paso < 5 ? (
            <Button className="flex-1" disabled={!valido} onClick={() => irA(paso + 1)}>
              Siguiente
            </Button>
          ) : (
            <Button className="flex-1" disabled={!todoValido} loading={enviando} onClick={enviar}>
              {enviando ? "Evaluando…" : "Evaluar y asignar"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
