// Shared axios instance for every service module.
//
// - Sends the httpOnly `access_token` cookie on every request
//   (`withCredentials`), as the backend's auth requires.
// - Unwraps the `{ success: true, data }` envelope so services return `T`.
// - Turns every failure (error envelope, network error, timeout) into an
//   `ApiError`, so hooks/components keep catching the same error shape the
//   mock layer used to throw.
import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import type { ApiErrorBody, ApiResult } from '@/types/api';
import { ApiError, ErrorCode } from './errors';

export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080';

export const http = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 30_000,
  headers: { Accept: 'application/json' },
  paramsSerializer: { serialize: (params) => serializeParams(params as Record<string, unknown>) },
});

function isErrorBody(body: unknown): body is ApiErrorBody {
  return typeof body === 'object' && body !== null && (body as ApiErrorBody).success === false && 'error' in body;
}

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof AxiosError) {
    const body = err.response?.data;
    if (isErrorBody(body)) {
      return new ApiError(body.error.code as ErrorCode, body.error.message, body.error.details);
    }
    if (!err.response) {
      return new ApiError(ErrorCode.INTERNAL_ERROR, 'Cannot reach the server. Check your connection and try again.');
    }
    if (err.response.status === 401) {
      return new ApiError(ErrorCode.UNAUTHENTICATED, 'Your session has expired. Please sign in again.');
    }
    if (err.response.status === 404) {
      return new ApiError(ErrorCode.NOT_FOUND, 'The requested resource was not found.');
    }
    return new ApiError(ErrorCode.INTERNAL_ERROR, `Request failed with status ${err.response.status}.`);
  }
  return new ApiError(ErrorCode.INTERNAL_ERROR, err instanceof Error ? err.message : 'Something went wrong. Please try again.');
}

/** Performs a JSON request and returns the envelope's `data`. */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const res = await http.request<ApiResult<T>>(config);
    const body = res.data;
    if (isErrorBody(body)) throw new ApiError(body.error.code as ErrorCode, body.error.message, body.error.details);
    return body.data;
  } catch (err) {
    throw toApiError(err);
  }
}

/** Performs a request whose response is not enveloped (CSV / file downloads). */
export async function requestRaw<T>(config: AxiosRequestConfig): Promise<{ data: T; headers: Record<string, unknown> }> {
  try {
    const res = await http.request<T>(config);
    return { data: res.data, headers: res.headers as Record<string, unknown> };
  } catch (err) {
    // Error responses to blob/text requests still carry a JSON envelope; parse it.
    if (err instanceof AxiosError && err.response) {
      const raw = err.response.data;
      const text = raw instanceof Blob ? await raw.text() : typeof raw === 'string' ? raw : null;
      if (text) {
        try {
          err.response.data = JSON.parse(text);
        } catch {
          /* not JSON — fall through */
        }
      }
    }
    throw toApiError(err);
  }
}

/** Drops `undefined`/`null`/empty-string values so they aren't sent as query params. */
export function cleanParams(params: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
}

/** Serializes arrays as repeated keys (`status=A&status=B`), which Express parses as an array. */
export function serializeParams(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(cleanParams(params))) {
    if (Array.isArray(value)) for (const v of value) search.append(key, String(v));
    else search.append(key, String(value));
  }
  return search.toString();
}
