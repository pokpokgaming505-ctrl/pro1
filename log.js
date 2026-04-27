    const store = {
      get(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
      },
      set(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
    };
    const LS_KEYS = { users: 'cc_users', remember: 'cc_remember', session: 'cc_session', theme: 'cc_theme' };
    const byId = (id) => document.getElementById(id);
    const hash = (str) => btoa(unescape(encodeURIComponent(str)));
    const THEME_DEFAULT = { mode: 'system', preset: 'default' };
    const THEME_PRESETS = {
      default: {
        dark: { '--accent': '#4dd6c1', '--accent-2': '#ff9f43', '--accent-contrast': '#041012', '--grad-a': 'rgba(77,214,193,0.18)', '--grad-b': 'rgba(255,159,67,0.12)', '--grad-c1': '#0b1115', '--grad-c2': '#101d24', '--grad-c3': '#0a0f13' },
        light: { '--accent': '#0b7f88', '--accent-2': '#d07a20', '--accent-contrast': '#f6ffff', '--grad-a': 'rgba(77,214,193,0.2)', '--grad-b': 'rgba(255,159,67,0.16)', '--grad-c1': '#eef8fa', '--grad-c2': '#e6f0f5', '--grad-c3': '#dfeaf0' }
      },
      neo: {
        dark: { '--accent': '#26f0cf', '--accent-2': '#5ab3ff', '--accent-contrast': '#03181a', '--grad-a': 'rgba(38,240,207,0.2)', '--grad-b': 'rgba(90,179,255,0.15)', '--grad-c1': '#091118', '--grad-c2': '#0d1f2a', '--grad-c3': '#080f15' },
        light: { '--accent': '#0f9c8d', '--accent-2': '#2277c5', '--accent-contrast': '#f2fcff', '--grad-a': 'rgba(38,240,207,0.18)', '--grad-b': 'rgba(90,179,255,0.16)', '--grad-c1': '#edf9f7', '--grad-c2': '#e8f4fb', '--grad-c3': '#e0ecf7' }
      },
      cobalt: {
        dark: { '--accent': '#61b0ff', '--accent-2': '#8be8ff', '--accent-contrast': '#041420', '--grad-a': 'rgba(97,176,255,0.18)', '--grad-b': 'rgba(139,232,255,0.14)', '--grad-c1': '#0a1119', '--grad-c2': '#11213a', '--grad-c3': '#0a0f18' },
        light: { '--accent': '#246bb2', '--accent-2': '#178aa4', '--accent-contrast': '#f2fbff', '--grad-a': 'rgba(97,176,255,0.2)', '--grad-b': 'rgba(139,232,255,0.18)', '--grad-c1': '#edf4fb', '--grad-c2': '#e4edf8', '--grad-c3': '#dde7f4' }
      },
      ember: {
        dark: { '--accent': '#ff9f43', '--accent-2': '#ffd166', '--accent-contrast': '#241006', '--grad-a': 'rgba(255,159,67,0.18)', '--grad-b': 'rgba(255,209,102,0.14)', '--grad-c1': '#16100a', '--grad-c2': '#2a1a11', '--grad-c3': '#0f0c09' },
        light: { '--accent': '#b76517', '--accent-2': '#c79820', '--accent-contrast': '#fff9f1', '--grad-a': 'rgba(255,159,67,0.18)', '--grad-b': 'rgba(255,209,102,0.18)', '--grad-c1': '#fcf4e8', '--grad-c2': '#f8edde', '--grad-c3': '#f2e5d3' }
      }
    };
    const THEME_MODE_VARS = {
      dark: { '--text': '#e9f1f5', '--muted': '#a8b8c2', '--card': 'rgba(255,255,255,0.06)', '--input-bg': 'rgba(255,255,255,0.04)', '--input-border': 'rgba(255,255,255,0.1)', '--overlay-1': 'rgba(255,255,255,0.1)', '--popup-bg': '#123035', '--shadow': '0 10px 40px rgba(0,0,0,0.25)' },
      light: { '--text': '#10222d', '--muted': '#546b78', '--card': 'rgba(255,255,255,0.82)', '--input-bg': 'rgba(255,255,255,0.82)', '--input-border': 'rgba(16,34,45,0.2)', '--overlay-1': 'rgba(16,34,45,0.1)', '--popup-bg': '#d6ecec', '--shadow': '0 10px 30px rgba(23,45,58,0.12)' }
    };
    const systemThemeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    function normalizeThemeState(raw) {
      const mode = raw?.mode === 'dark' || raw?.mode === 'light' || raw?.mode === 'system' ? raw.mode : 'system';
      const preset = THEME_PRESETS[raw?.preset] ? raw.preset : 'default';
      return { mode, preset };
    }
    function getEffectiveMode(mode) {
      if (mode === 'dark' || mode === 'light') return mode;
      if (systemThemeMedia?.matches) return 'dark';
      return 'light';
    }
    function applyTheme() {
      const state = normalizeThemeState(store.get(LS_KEYS.theme, THEME_DEFAULT));
      const mode = getEffectiveMode(state.mode);
      const preset = THEME_PRESETS[state.preset] || THEME_PRESETS.default;
      const vars = { ...THEME_MODE_VARS[mode], ...(preset[mode] || preset.dark) };
      Object.entries(vars).forEach(([key, val]) => document.documentElement.style.setProperty(key, val));
    }

    function popup(msg) {
      const el = byId('popup');
      el.textContent = msg;
      el.style.display = 'block';
      setTimeout(() => { el.style.display = 'none'; }, 1800);
    }

    function fillRemembered() {
      byId('auth-username').value = '';
      byId('auth-password').value = '';
      byId('remember').checked = false;
      const remembered = store.get(LS_KEYS.remember, null);
      if (!remembered) return;
      byId('auth-username').value = remembered.username || '';
      byId('auth-password').value = remembered.password || '';
      byId('remember').checked = true;
    }

    function redirectIfSessionExists() {
      const users = store.get(LS_KEYS.users, []);
      const session = store.get(LS_KEYS.session, null);
      if (!session) return;
      const user = users.find(u => u.username === session.username);
      if (user) window.location.href = 'Main.html';
    }

    function authWithMode(mode) {
      const username = byId('auth-username').value.trim();
      const password = byId('auth-password').value;
      const remember = byId('remember').checked;
      if (!username || !password) { popup('Username and password required'); return; }

      const users = store.get(LS_KEYS.users, []);
      const existing = users.find(u => u.username === username);
      let user = null;

      if (mode === 'create') {
        if (existing) { popup('Username exists. Use Login.'); return; }
        user = { username, password: hash(password), id: 'U' + Date.now(), avatar: null };
        users.push(user);
        store.set(LS_KEYS.users, users);
      } else {
        if (!existing) { popup('Account not found. Use Create Account.'); return; }
        if (existing.password !== hash(password)) { popup('Wrong password'); return; }
        user = existing;
      }

      store.set(LS_KEYS.session, { username: user.username });
      if (remember) store.set(LS_KEYS.remember, { username, password });
      else localStorage.removeItem(LS_KEYS.remember);
      window.location.href = 'Main.html';
    }

    byId('auth-form').addEventListener('submit', (e) => {
      e.preventDefault();
      authWithMode('login');
    });
    byId('create-btn').addEventListener('click', () => authWithMode('create'));

    applyTheme();
    fillRemembered();
    redirectIfSessionExists();
  
