"use client";

/**
 * Suscripción SSE en tiempo real contra GET ${API_BASE_URL}/events?token=${jwt}
 * con reconexión exponencial automática, limpieza al desmontar y polling suave
 * de respaldo cada 15 s únicamente cuando la pestaña está visible.
 */
import { useEffect, useRef } from "react";
import { API_BASE_URL, USE_MOCKS } from "@/lib/api";
import { useSession } from "@/lib/session";

export type RealtimeEventType =
  | "dispatch.assigned"
  | "dispatch.unassigned"
  | "reservation.confirmed"
  | "reservation.expired"
  | "capacity.updated"
  | "tramo.updated"
  | "connected";

export interface RealtimeEvent {
  type: RealtimeEventType | (string & {});
  timestamp?: string;
  data?: Record<string, unknown>;
  rol?: string;
  hospital_id?: number | null;
}

export interface UseRealtimeEventsOptions {
  /** Activa o pausa la suscripción (por defecto true). */
  enabled?: boolean;
  /** Intervalo del polling de respaldo cuando la pestaña está visible (ms, por defecto 15000). */
  pollIntervalMs?: number;
  /** Acción silenciosa ejecutada en cada ciclo del polling de respaldo y al volver a enfocar la pestaña. */
  onPoll?: () => void;
}

const DEFAULT_POLL_MS = 15_000;
const BASE_RETRY_MS = 2_000;
const MAX_RETRY_MS = 15_000;

export function useRealtimeEvents(
  onEvent: (event: RealtimeEvent) => void,
  options: UseRealtimeEventsOptions = {}
): void {
  const { enabled = true, pollIntervalMs = DEFAULT_POLL_MS, onPoll } = options;
  const { token } = useSession();

  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const onPollRef = useRef(onPoll);
  onPollRef.current = onPoll;

  // Conexión SSE con reconexión automática y limpieza.
  useEffect(() => {
    if (!enabled || USE_MOCKS || !token || typeof EventSource === "undefined") return;

    let disposed = false;
    let source: EventSource | null = null;
    let retryTimer: number | null = null;
    let retryMs = BASE_RETRY_MS;

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const closeSource = () => {
      if (source) {
        source.close();
        source = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      clearRetry();
      closeSource();

      const url = `${API_BASE_URL}/events?token=${encodeURIComponent(token)}`;
      const es = new EventSource(url);
      source = es;

      es.onopen = () => {
        retryMs = BASE_RETRY_MS;
      };

      es.onmessage = (msg) => {
        if (!msg.data) return;
        try {
          const parsed = JSON.parse(msg.data) as RealtimeEvent;
          if (!parsed || typeof parsed.type !== "string") return;
          if (parsed.type === "connected") {
            retryMs = BASE_RETRY_MS;
          }
          onEventRef.current(parsed);
        } catch {
          /* Ignora mensajes no JSON (p. ej. keepalive). */
        }
      };

      es.onerror = () => {
        if (disposed) return;
        closeSource();
        const wait = retryMs;
        retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
        retryTimer = window.setTimeout(() => {
          if (!disposed) connect();
        }, wait);
      };
    };

    const onVisibility = () => {
      if (disposed || document.visibilityState !== "visible") return;
      onPollRef.current?.();
      if (!source || source.readyState === EventSource.CLOSED) {
        retryMs = BASE_RETRY_MS;
        connect();
      }
    };

    connect();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      clearRetry();
      closeSource();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, token]);

  // Polling suave de respaldo cada 15 s únicamente con la pestaña visible.
  useEffect(() => {
    if (!enabled || !token || pollIntervalMs <= 0) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        onPollRef.current?.();
      }
    }, pollIntervalMs);

    return () => window.clearInterval(timer);
  }, [enabled, token, pollIntervalMs]);
}
