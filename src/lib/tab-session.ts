const TAB_ID_KEY = 'arves-tab-id';
const WINDOW_NAME_PREFIX = 'arves-tab:';

function newTabId() {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function tabSessionHeaders(headers?: HeadersInit) {
  const next = new Headers(headers);
  let tabId = sessionStorage.getItem(TAB_ID_KEY) || '';
  const windowTabId = window.name.startsWith(WINDOW_NAME_PREFIX) ? window.name.slice(WINDOW_NAME_PREFIX.length) : '';
  if (!windowTabId) {
    // A duplicated tab may inherit sessionStorage, but starts with a new window.name.
    // Generate a fresh identity so it cannot reuse the original tab's refresh cookie.
    tabId = newTabId();
    window.name = `${WINDOW_NAME_PREFIX}${tabId}`;
  } else if (tabId !== windowTabId) {
    tabId = windowTabId;
  }
  sessionStorage.setItem(TAB_ID_KEY, tabId);
  next.set('X-Arves-Tab-Id', tabId);
  return next;
}
