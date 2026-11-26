import type {
  BacktestResponse,
  DefaultsResponse,
  RunRequest,
  RunResponse,
  SourcesResponse,
} from './types';

const RAW_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.trim() ?? '';
const BASE = RAW_BASE.replace(/\/+$/, '').replace(/\/api$/, '');

export type FailureKind = 'network' | 'http' | 'invalid' | 'unknown' | 'aborted';

export type Failure = {
  kind: FailureKind;
  status?: number;
  code?: string;
  message?: string;
  fields?: Record<string, string>;
};

export class ApiFailure extends Error {
  failure: Failure;
  constructor(failure: Failure) {
    super(failure.message ?? failure.kind);
    this.name = 'ApiFailure';
    this.failure = failure;
  }
}

export function apiBaseDisplay(): string {
  if (BASE) return `${BASE}/api`;
  if (typeof window === 'undefined') return '/api';
  return `${window.location.origin}/api`;
}

function url(path: string): string {
  return `${BASE}${path}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url(path), {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiFailure({ kind: 'aborted' });
    }
    throw new ApiFailure({
      kind: 'network',
      message: error instanceof Error ? error.message : undefined,
    });
  }

  if (!response.ok) {
    let detailMessage: string | undefined;
    let code: string | undefined;
    let fields: Record<string, string> | undefined;
    try {
      const body = (await response.json()) as {
        detail?: string | { code?: string; message?: string; fields?: Record<string, string> };
      };
      if (typeof body.detail === 'string') {
        detailMessage = body.detail;
      } else if (body.detail && typeof body.detail === 'object') {
        detailMessage = body.detail.message;
        code = body.detail.code;
        fields = body.detail.fields;
      }
    } catch {
      // Response body is not JSON: the status is still useful.
    }
    throw new ApiFailure({
      kind: 'http',
      status: response.status,
      code,
      message: detailMessage,
      fields,
    });
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiFailure({ kind: 'invalid', message: 'Response is not valid JSON' });
  }
}

function assertRecord(value: unknown, fields: string[], label: string): asserts value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ApiFailure({ kind: 'invalid', message: `${label} is not an object` });
  }
  for (const field of fields) {
    if (!(field in (value as Record<string, unknown>))) {
      throw new ApiFailure({ kind: 'invalid', message: `${label} is missing ${field}` });
    }
  }
}

export async function getDefaults(preset: string, signal?: AbortSignal): Promise<DefaultsResponse> {
  const data = await request<unknown>(`/api/defaults/${encodeURIComponent(preset)}`, { signal });
  assertRecord(data, ['preset', 'presets', 'financings', 'price_scenarios', 'inputs', 'simulation'], 'defaults');
  if (!Array.isArray((data as Record<string, unknown>).presets)) {
    throw new ApiFailure({ kind: 'invalid', message: 'defaults.presets is not an array' });
  }
  return data as unknown as DefaultsResponse;
}

export async function runCase(requestBody: RunRequest, signal?: AbortSignal): Promise<RunResponse> {
  const data = await request<unknown>('/api/run', {
    method: 'POST',
    body: JSON.stringify(requestBody),
    signal,
  });
  assertRecord(data, ['meta', 'resolved', 'kpis', 'distributions', 'cashflow', 'warnings'], 'run');
  return data as unknown as RunResponse;
}

export async function getSources(signal?: AbortSignal): Promise<SourcesResponse> {
  const data = await request<unknown>('/api/sources', { signal });
  assertRecord(data, ['sources', 'data_version'], 'sources');
  if (!Array.isArray((data as Record<string, unknown>).sources)) {
    throw new ApiFailure({ kind: 'invalid', message: 'sources is not an array' });
  }
  return data as unknown as SourcesResponse;
}

export async function getBacktest(signal?: AbortSignal): Promise<BacktestResponse> {
  const data = await request<unknown>('/api/backtest', { signal });
  assertRecord(data, ['targets', 'projects', 'class_summary', 'methodology'], 'backtest');
  return data as unknown as BacktestResponse;
}

export function failureFromError(error: unknown): Failure {
  if (error instanceof ApiFailure) return error.failure;
  if (error instanceof DOMException && error.name === 'AbortError') return { kind: 'aborted' };
  return { kind: 'unknown', message: error instanceof Error ? error.message : undefined };
}
