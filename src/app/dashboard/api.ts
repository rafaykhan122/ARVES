import { apiBase } from '@/lib/api-base';
import { tabSessionHeaders } from '@/lib/tab-session';
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let refreshInFlight: Promise<string | null> | null = null;
let authGeneration = 0;

export function setSessionAccessToken(token: string) {
  authGeneration += 1;
  sessionStorage.setItem('access_token', token);
}

export function clearSessionAccessToken() {
  authGeneration += 1;
  sessionStorage.removeItem('access_token');
}

async function performRefreshAccessToken(): Promise<string | null> {
  const generationAtStart = authGeneration;
  try {
    const response = await fetch(`${apiBase()}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: tabSessionHeaders({ 'Content-Type': 'application/json' }),
    });
    if (!response.ok && ![401, 403].includes(response.status)) throw new ApiError(response.status, 'Authentication service unavailable');
    if (!response.ok) return null;
    const body = await response.json().catch(() => null) as { access_token?: unknown } | null;
    if (typeof body?.access_token !== 'string' || !body.access_token) return null;
    if (generationAtStart !== authGeneration) return sessionStorage.getItem('access_token');
    setSessionAccessToken(body.access_token);
    return body.access_token;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, 'Authentication service unavailable');
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = performRefreshAccessToken().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export async function dashboardApi<T>(path: string, options: Omit<RequestInit, 'body'> & { body?: unknown } = {}): Promise<T> {
  let token = sessionStorage.getItem('access_token');
  if (!token) token = await refreshAccessToken();
  if (!token) throw new ApiError(401, 'Authentication required');
  const { body, headers: initialHeaders, ...requestOptions } = options;
  const headers = tabSessionHeaders(initialHeaders);
  headers.set('Authorization', `Bearer ${token}`);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${apiBase()}${path}`, {
    ...requestOptions,
    headers,
    credentials: 'include',
    ...(body === undefined ? {} : { body: isFormData ? body as FormData : JSON.stringify(body) }),
  });
  const method = (requestOptions.method || 'GET').toUpperCase();
  if (response.status === 401 && ['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const refreshedToken = await refreshAccessToken();
    if (refreshedToken) {
      headers.set('Authorization', `Bearer ${refreshedToken}`);
      const retry = await fetch(`${apiBase()}${path}`, { ...requestOptions, headers, credentials: 'include' });
      if (retry.ok) {
        if (retry.status === 204) return undefined as T;
        return retry.json() as Promise<T>;
      }
      const retryBody = await retry.json().catch(() => null);
      throw new ApiError(retry.status, typeof retryBody?.detail === 'string' ? retryBody.detail : 'The request could not be completed.');
    }
  }
  if (!response.ok) {
    const responseBody = await response.json().catch(() => null);
    throw new ApiError(response.status, typeof responseBody?.detail === 'string' ? responseBody.detail : 'The request could not be completed.');
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function logoutApi(): Promise<void> {
  const response = await fetch(`${apiBase()}/api/auth/logout`, { method: 'POST', credentials: 'include', headers: tabSessionHeaders() });
  if (!response.ok) throw new ApiError(response.status, 'Sign out failed. Please retry.');
  clearSessionAccessToken();
}
