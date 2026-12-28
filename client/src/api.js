export function apiFetch(input, init = {}) {
  const headers = new Headers(init.headers || {});
  const householdId = localStorage.getItem('pantrypal-household');
  if (householdId) headers.set('X-Household-Id', householdId);
  const memberName = localStorage.getItem('pantrypal-member-name');
  if (memberName) headers.set('X-Member-Name', memberName);
  const method = String(init.method || 'GET').toUpperCase();
  const offlineMutation = typeof navigator !== 'undefined' && navigator.onLine === false && method !== 'GET';
  if (offlineMutation) {
    const queued = JSON.parse(localStorage.getItem('pantrypal-offline-queue') || '[]');
    queued.push({ input: String(input), init: { ...init, headers: Object.fromEntries(headers.entries()) }, queuedAt: Date.now() });
    localStorage.setItem('pantrypal-offline-queue', JSON.stringify(queued));
    return Promise.resolve(new Response(JSON.stringify({ data: null, queued: true }), { status: 202, headers: { 'Content-Type': 'application/json' } }));
  }
  return fetch(input, { ...init, headers, credentials: 'same-origin' }).then(async response => {
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const text = (await response.text()).trim();
      return new Response(JSON.stringify({ error: text || 'The pantry service is unavailable.' }), {
        status: response.status,
        statusText: response.statusText,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return response;
  }).catch(error => {
    if (method !== 'GET') {
      const queued = JSON.parse(localStorage.getItem('pantrypal-offline-queue') || '[]');
      queued.push({ input: String(input), init: { ...init, headers: Object.fromEntries(headers.entries()) }, queuedAt: Date.now() });
      localStorage.setItem('pantrypal-offline-queue', JSON.stringify(queued));
      return new Response(JSON.stringify({ data: null, queued: true }), { status: 202, headers: { 'Content-Type': 'application/json' } });
    }
    throw error;
  });
}
