const DEFAULT_GATEWAY_URL = process.env.NEXT_PUBLIC_API_GATEWAY_URL || 'http://localhost:8080';

export const SERVICES = {
  auth: process.env.NEXT_PUBLIC_AUTH_SERVICE_URL || DEFAULT_GATEWAY_URL,
  menu: process.env.NEXT_PUBLIC_MENU_SERVICE_URL || DEFAULT_GATEWAY_URL,
  order: process.env.NEXT_PUBLIC_ORDER_SERVICE_URL || DEFAULT_GATEWAY_URL,
  billing: process.env.NEXT_PUBLIC_BILLING_SERVICE_URL || DEFAULT_GATEWAY_URL,
  audit: process.env.NEXT_PUBLIC_AUDIT_SERVICE_URL || DEFAULT_GATEWAY_URL,
  realtime: process.env.NEXT_PUBLIC_REALTIME_URL || 'http://localhost:4005',
};

export async function apiRequest(baseUrl, path, { method = 'GET', body, token, headers = {} } = {}) {
  const finalHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };

  if (token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}
