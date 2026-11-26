import { useCallback, useEffect, useRef, useState } from 'react';
import type { BacktestResponse, SourcesResponse } from '../api/types';
import {
  failureFromError,
  getBacktest,
  getSources,
  type Failure,
} from '../api/client';

export type Resource<T> = {
  data: T | null;
  loading: boolean;
  failure: Failure | null;
  reload: () => void;
};

let sourcesCache: SourcesResponse | null = null;
let backtestCache: BacktestResponse | null = null;

function useResource<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  getCached: () => T | null,
  setCached: (value: T) => void,
  enabled: boolean,
): Resource<T> {
  const [data, setData] = useState<T | null>(() => getCached());
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const getCachedRef = useRef(getCached);
  getCachedRef.current = getCached;
  const setCachedRef = useRef(setCached);
  setCachedRef.current = setCached;

  const load = useCallback(() => {
    const cached = getCachedRef.current();
    if (cached) {
      setData(cached);
      setFailure(null);
      setLoading(false);
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setFailure(null);
    fetcherRef.current(controller.signal)
      .then((value) => {
        setCachedRef.current(value);
        setData(value);
        setLoading(false);
      })
      .catch((error) => {
        const nextFailure = failureFromError(error);
        if (nextFailure.kind === 'aborted') return;
        setFailure(nextFailure);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    load();
    return () => controllerRef.current?.abort();
  }, [enabled, load]);

  return { data, loading, failure, reload: load };
}

export function useSources(enabled: boolean): Resource<SourcesResponse> {
  return useResource<SourcesResponse>(
    (signal) => getSources(signal),
    () => sourcesCache,
    (value) => {
      sourcesCache = value;
    },
    enabled,
  );
}

export function useBacktest(enabled: boolean): Resource<BacktestResponse> {
  return useResource<BacktestResponse>(
    (signal) => getBacktest(signal),
    () => backtestCache,
    (value) => {
      backtestCache = value;
    },
    enabled,
  );
}
