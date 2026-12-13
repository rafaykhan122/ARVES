import { apiBase } from '@/lib/api-base';
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let refreshInFlight: Promise<string | null> | null = null;

async function performRefreshAccessToken(): Promise<string | null> {
  try {
    const response = await fetch(`${apiBase()}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok && ![401, 403].includes(response.status)) throw new ApiError(response.status, 'Authentication service unavailable');
    if (!response.ok) return null;
    const body = await response.json().catch(() => null) as { access_token?: unknown } | null;
    if (typeof body?.access_token !== 'string' || !body.access_token) return null;
    sessionStorage.setItem('access_token', body.access_token);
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
  const headers = new Headers(initialHeaders);
  headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${apiBase()}${path}`, {
    ...requestOptions,
    headers,
    credentials: 'include',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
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
  const response = await fetch(`${apiBase()}/api/auth/logout`, { method: 'POST', credentials: 'include' });
  if (!response.ok) throw new ApiError(response.status, 'Sign out failed. Please retry.');
  sessionStorage.removeItem('access_token');
}
