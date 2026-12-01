"use client";

/** Lectura simple de la API con estados de carga/error y «Reintentar» manual (sin reintentos automáticos). */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, isApiError } from "@/lib/api";

export interface Query<T> {
  data: T | undefined;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
  /** Re-consulta en segundo plano sin activar `loading` ni parpadear esqueletos/spinners. */
  silentReload: () => void;
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

/**
 * @param key identifica la consulta; si cambia se vuelve a pedir. `null` = no consultar.
 */
export function useQuery<T>(key: string | null, fetcher: () => Promise<T>): Query<T> {
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [dataKey, setDataKey] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(key !== null);
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const prevKeyRef = useRef<string | null>(key);
  const activeKeyRef = useRef<string | null>(key);
  activeKeyRef.current = key;
  const mountedRef = useRef(true);
  const silentInFlightRef = useRef(false);
  const silentQueuedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const keyChanged = prevKeyRef.current !== key;
    prevKeyRef.current = key;

    if (key === null) {
      setDataState(undefined);
      setDataKey(null);
      setError(null);
      setErrorKey(null);
      setLoading(false);
      return;
    }

    if (keyChanged) {
      setDataState(undefined);
      setDataKey(null);
    }

    let alive = true;
    setLoading(true);
    setError(null);
    setErrorKey(null);
    fetcherRef
      .current()
      .then((d) => {
        if (alive) {
          setDataState(d);
          setDataKey(key);
        }
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(isApiError(e) ? e : new ApiError(-1, "Error inesperado", null));
        setErrorKey(key);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  const silentReload = useCallback(() => {
    const targetKey = activeKeyRef.current;
    if (targetKey === null) return;
    if (silentInFlightRef.current) {
      silentQueuedRef.current = true;
      return;
    }
    silentInFlightRef.current = true;
    fetcherRef
      .current()
      .then((d) => {
        if (!mountedRef.current || activeKeyRef.current !== targetKey) return;
        setDataState(d);
        setDataKey(targetKey);
        setError(null);
        setErrorKey(null);
      })
      .catch(() => {
        /* Error transitorio en refresco silencioso: conserva los datos visibles actuales. */
      })
      .finally(() => {
        silentInFlightRef.current = false;
        if (silentQueuedRef.current) {
          silentQueuedRef.current = false;
          if (mountedRef.current && activeKeyRef.current === targetKey) {
            silentReload();
          }
        }
      });
  }, []);

  const setData = useCallback(
    (updater: (prev: T | undefined) => T | undefined) => {
      setDataState((prev) => updater(dataKey === key ? prev : undefined));
      if (key !== null) setDataKey(key);
    },
    [dataKey, key]
  );

  const visibleData = key !== null && dataKey === key ? data : undefined;
  const visibleError = key !== null && errorKey === key ? error : null;
  const visibleLoading = key !== null && (loading || (dataKey !== key && errorKey !== key));

  return { data: visibleData, error: visibleError, loading: visibleLoading, reload, silentReload, setData };
}
