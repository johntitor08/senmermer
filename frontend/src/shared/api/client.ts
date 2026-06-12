import { ApiMeta, ApiResponse } from "./api.types";
import { getBrowserDeviceId } from "./deviceId";

const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:4000/api";

export class ApiRequestError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details: Record<string, unknown>;

  constructor(code: string, message: string, statusCode: number, details: Record<string, unknown>) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

type RefreshHandler = () => Promise<boolean>;
type UnauthorizedHandler = () => void;

/**
 * Access token memory'de tutulur; modül kapsamındaki değişkende saklanır.
 * 401 durumunda single-flight refresh denemesi yapılır.
 */
let accessToken: string | null = null;
let refreshHandler: RefreshHandler | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setRefreshHandler(handler: RefreshHandler | null): void {
  refreshHandler = handler;
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

async function runSingleFlightRefresh(): Promise<boolean> {
  if (!refreshHandler) return false;
  if (!refreshInFlight) {
    refreshInFlight = refreshHandler().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export interface ApiResult<T> {
  data: T;
  meta: ApiMeta;
}

async function doFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; skipAuth?: boolean } = {},
  isRetry = false
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const deviceId = getBrowserDeviceId();
  if (deviceId) {
    headers["x-device-id"] = deviceId;
  }
  if (!options.skipAuth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(
      "NETWORK_ERROR",
      "Sunucuya ulaşılamıyor. Bağlantınızı kontrol edin.",
      0,
      {}
    );
  }

  let payload: ApiResponse<T>;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiRequestError(
      "INTERNAL_ERROR",
      "Sunucudan beklenmeyen yanıt alındı.",
      response.status,
      {}
    );
  }

  if (payload.success) {
    return { data: payload.data, meta: payload.meta };
  }

  // 401: kontrollü tek seferlik refresh denemesi
  if (response.status === 401 && !options.skipAuth && !isRetry) {
    const refreshed = await runSingleFlightRefresh();
    if (refreshed) {
      return doFetch<T>(path, options, true);
    }
    unauthorizedHandler?.();
  }

  throw new ApiRequestError(
    payload.error.code,
    payload.error.message,
    response.status,
    payload.error.details ?? {}
  );
}

export const api = {
  get: <T>(path: string) => doFetch<T>(path),
  post: <T>(path: string, body?: unknown, skipAuth = false) =>
    doFetch<T>(path, { method: "POST", body, skipAuth }),
  put: <T>(path: string, body?: unknown) => doFetch<T>(path, { method: "PUT", body }),
  delete: <T>(path: string) => doFetch<T>(path, { method: "DELETE" }),
};
