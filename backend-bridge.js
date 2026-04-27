(function () {
  const CONFIG = window.CC_CONFIG || {};
  const CORE_SYNC_KEYS = [
    'cc_users',
    'cc_session',
    'cc_projects',
    'cc_trash_projects',
    'cc_modify',
    'cc_modreqs',
    'cc_years',
    'cc_theme',
    'cc_ai_config',
    'cc_clock_timer',
    'cc_stage_timer',
    'cc_music_state',
    'cc_employees',
    'cc_comm_config',
    'cc_api_accounts',
    'cc_chat_config',
    'cc_secret_items',
    'cc_secret_research',
    'cc_secret_meta'
  ];
  const SENSITIVE_SYNC_KEYS = [
    'cc_remember',
    'cc_ai_config',
    'cc_comm_config',
    'cc_api_accounts'
  ];

  let pushTimer = null;

  function safeJSONParse(raw, fallback) {
    if (raw == null) return fallback;
    try { return JSON.parse(raw); } catch { return fallback; }
  }

  function isEnabled() {
    return !!(CONFIG.SYNC_ENABLED && String(CONFIG.API_BASE_URL || '').trim());
  }

  function getBaseUrl() {
    return String(CONFIG.API_BASE_URL || '').replace(/\/+$/, '');
  }

  function getSessionUsername() {
    const session = safeJSONParse(localStorage.getItem('cc_session'), null);
    return session?.username || '';
  }

  function getSyncKeys() {
    const allowSensitive = CONFIG.SYNC_SENSITIVE_KEYS === true;
    return allowSensitive ? CORE_SYNC_KEYS.concat(SENSITIVE_SYNC_KEYS) : CORE_SYNC_KEYS.slice();
  }

  function shouldSyncKey(key) {
    return getSyncKeys().includes(String(key || ''));
  }

  function makeHeaders(extra) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, extra || {});
    const apiKey = String(CONFIG.API_KEY || '').trim();
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    if (CONFIG.PROJECT_ID) headers['X-Project-Id'] = String(CONFIG.PROJECT_ID);
    return headers;
  }

  async function request(path, options) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(CONFIG.REQUEST_TIMEOUT_MS) || 15000);
    try {
      const res = await fetch(`${getBaseUrl()}${path}`, Object.assign({}, options || {}, { signal: controller.signal }));
      const text = await res.text();
      const data = safeJSONParse(text, text);
      if (!res.ok) {
        const msg = typeof data === 'object' ? (data?.error || data?.message || JSON.stringify(data)) : String(data || 'Request failed');
        throw new Error(msg);
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  function collectSnapshot() {
    const payload = {};
    getSyncKeys().forEach((key) => {
      if (localStorage.getItem(key) !== null) {
        payload[key] = safeJSONParse(localStorage.getItem(key), localStorage.getItem(key));
      }
    });
    return payload;
  }

  function applySnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const allowed = new Set(getSyncKeys());
    Object.entries(snapshot).forEach(([key, value]) => {
      if (!allowed.has(key)) return;
      localStorage.setItem(key, JSON.stringify(value));
    });
    return true;
  }

  async function pull(username) {
    if (!isEnabled()) return null;
    const user = String(username || '').trim();
    if (!user) return null;
    const data = await request(`/api/sync/${encodeURIComponent(user)}`, {
      method: 'GET',
      headers: makeHeaders()
    });
    return data?.snapshot || null;
  }

  async function push(username, snapshot) {
    if (!isEnabled()) return null;
    const user = String(username || '').trim();
    if (!user) return null;
    const body = {
      username: user,
      projectId: String(CONFIG.PROJECT_ID || ''),
      updatedAt: new Date().toISOString(),
      snapshot: snapshot || collectSnapshot()
    };
    return request(`/api/sync/${encodeURIComponent(user)}`, {
      method: 'POST',
      headers: makeHeaders(),
      body: JSON.stringify(body)
    });
  }

  function schedulePush(reason) {
    if (!isEnabled()) return;
    const user = getSessionUsername();
    if (!user) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      push(user).catch((err) => {
        console.warn('[BackendBridge] push failed:', reason || 'sync', err?.message || err);
      });
    }, Number(CONFIG.SYNC_DEBOUNCE_MS) || 1200);
  }

  async function pullAndApplyForSession() {
    if (!isEnabled()) return false;
    const user = getSessionUsername();
    if (!user) return false;
    const snapshot = await pull(user);
    if (!snapshot) return false;
    return applySnapshot(snapshot);
  }

  window.BackendBridge = {
    config: CONFIG,
    syncKeys: getSyncKeys(),
    isEnabled,
    shouldSyncKey,
    collectSnapshot,
    applySnapshot,
    request,
    pull,
    push,
    schedulePush,
    pullAndApplyForSession
  };
})();
