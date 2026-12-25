export function apiFetch(input, init = {}) {
  const headers = new Headers(init.headers || {});
  const householdId = localStorage.getItem('pantrypal-household');
  if (householdId) headers.set('X-Household-Id', householdId);
  const memberName = localStorage.getItem('pantrypal-member-name');
  if (memberName) headers.set('X-Member-Name', memberName);
  return fetch(input, { ...init, headers, credentials: 'same-origin' });
}
