// Thin fetch wrapper for the Chereta JSON API. Same contract as the original site:
// cookie session, "X-Requested-With: chereta" header on every request (CSRF guard),
// errors carry the server's error code in `.code` and the full body in `.data`.
export class ApiError extends Error {
  constructor(code, status, data) {
    super(code);
    this.code = code;
    this.status = status;
    this.data = data || {};
  }
}

export async function api(method, url, body) {
  const r = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'chereta' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = {};
  try { j = await r.json(); } catch (_) { /* empty body */ }
  if (!r.ok) throw new ApiError(j.error || 'server', r.status, j);
  return j;
}

api.get = (url) => api('GET', url);
api.post = (url, body) => api('POST', url, body || {});
api.put = (url, body) => api('PUT', url, body || {});
api.patch = (url, body) => api('PATCH', url, body || {});
api.del = (url) => api('DELETE', url);
