const DEFAULT_APK_BACKEND_URL =
  'https://ais-pre-ivgbpqv5wuvz6vxcmjrf6y-713594753807.asia-southeast1.run.app';

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const configuredBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configuredBase) {
    return `${configuredBase}${path}`;
  }
  if (typeof window !== 'undefined') {
    const isPackagedNative =
      window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && !window.location.port);
    if (isPackagedNative) {
      return `${DEFAULT_APK_BACKEND_URL}${path}`;
    }
  }
  return path;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(resolveApiUrl(path), {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return data as T;
}
