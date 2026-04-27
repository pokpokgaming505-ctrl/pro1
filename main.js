    // State helpers
    const store = {
      get(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
      },
      set(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
    };
    const LS_KEYS = { users: 'cc_users', projects: 'cc_projects', trash: 'cc_trash_projects', remember: 'cc_remember', modify: 'cc_modify', years: 'cc_years', session: 'cc_session', modReqs: 'cc_modreqs', theme: 'cc_theme', ai: 'cc_ai_config', clock: 'cc_clock_timer', stageTimer: 'cc_stage_timer', music: 'cc_music_state', employees: 'cc_employees', comm: 'cc_comm_config', apiAccounts: 'cc_api_accounts', chat: 'cc_chat_config' };
    let currentUser = null;
    let activeProjectId = null;
    let passwordCallback = null;
    let currentYear = 2026;
    let activeStageProjectId = null;
    let activeStageIndex = -1;
    let taskObjectUrls = [];
    let projectTimerInterval = null;
    let activeProjectTimer = null;
    let clockInterval = null;
    let alarmAudioContext = null;
    let alarmSourceStops = [];
    let alarmStopTimeout = null;
    let musicAudio = null;

    // Utility
    const hash = (str) => btoa(unescape(encodeURIComponent(str)));
    const formatDate = (d) => new Date(d).toLocaleDateString('en-GB');
    const byId = (id) => document.getElementById(id);
    const showModal = (el) => { el.style.display = 'flex'; };
    const hideModal = (el) => { el.style.display = 'none'; };
    const popup = (msg) => {
      const el = byId('popup');
      el.textContent = msg; el.style.display = 'block';
      setTimeout(() => { el.style.display = 'none'; }, 2000);
    };
    const uuid = () => 'p-' + Math.random().toString(36).slice(2,10);
    const escapeHtml = (str) => String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
    const fileToDataUrl = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('File read failed'));
      reader.readAsDataURL(file);
    });
    const getDataUrlPayload = (dataUrl) => {
      const idx = dataUrl.indexOf(',');
      return idx === -1 ? '' : dataUrl.slice(idx + 1);
    };
    const getProjectProgress = (project) => {
      const total = Array.isArray(project?.stages) ? project.stages.length : 0;
      if (!total) return 0;
      const done = project.stages.filter(s => s.done === true).length;
      return Math.round((done / total) * 100);
    };
    const clampNumber = (num, min, max) => Math.min(max, Math.max(min, Number(num) || 0));
    const formatHms = (totalSeconds) => {
      const safe = Math.max(0, Number(totalSeconds) || 0);
      const h = Math.floor(safe / 3600);
      const m = Math.floor((safe % 3600) / 60);
      const s = safe % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };
    const formatMinutesToHms = (minutes) => formatHms(Math.max(60, Math.round((Number(minutes) || 0) * 60)));
    const getDhakaDateKey = (date = new Date()) => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(date);
      const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
      return `${map.year}-${map.month}-${map.day}`;
    };
    const CLOCK_DEFAULT = { durationSec: 1500, remainingSec: 1500, status: 'idle', runningSince: null, sound: 'rain' };
    const STAGE_TIMER_DEFAULT = null;
    const MUSIC_TRACKS = [
      { id: 'helix1', label: 'Calm Flow', source: 'SoundHelix Free', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
      { id: 'helix2', label: 'Deep Focus', source: 'SoundHelix Free', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
      { id: 'helix3', label: 'Ambient Drive', source: 'SoundHelix Free', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' },
      { id: 'helix4', label: 'Night Work', source: 'SoundHelix Free', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3' }
    ];
    const MUSIC_DEFAULT = { trackId: MUSIC_TRACKS[0].id, volume: 45, playing: false, currentTime: 0 };
    const normalizeClockState = (raw) => {
      const durationSec = Math.max(1, Number(raw?.durationSec) || CLOCK_DEFAULT.durationSec);
      const remainingSec = Math.max(0, Number(raw?.remainingSec));
      const status = raw?.status === 'running' || raw?.status === 'paused' || raw?.status === 'done' ? raw.status : 'idle';
      const runningSince = status === 'running' && Number.isFinite(Number(raw?.runningSince)) ? Number(raw.runningSince) : null;
      const sound = ['rain', 'wind', 'forest', 'stream'].includes(String(raw?.sound || '')) ? String(raw.sound) : 'rain';
      return {
        durationSec,
        remainingSec: Number.isFinite(remainingSec) ? remainingSec : durationSec,
        status,
        runningSince,
        sound
      };
    };
    const normalizeStageTimerState = (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const projectId = String(raw.projectId || '');
      const stageIdx = Number(raw.stageIdx);
      const dateKey = String(raw.dateKey || '');
      const requiredSec = Math.max(1, Number(raw.requiredSec) || 0);
      const baseSpentSec = Math.max(0, Number(raw.baseSpentSec) || 0);
      const startedAt = Number(raw.startedAt);
      if (!projectId || !Number.isFinite(stageIdx) || !dateKey || !requiredSec || !Number.isFinite(startedAt)) return null;
      return { projectId, stageIdx, dateKey, requiredSec, baseSpentSec, startedAt };
    };
    const normalizeMusicState = (raw) => {
      const validTrack = MUSIC_TRACKS.some((item) => item.id === raw?.trackId);
      return {
        trackId: validTrack ? raw.trackId : MUSIC_DEFAULT.trackId,
        volume: clampNumber(raw?.volume ?? MUSIC_DEFAULT.volume, 0, 100),
        playing: raw?.playing === true,
        currentTime: Math.max(0, Number(raw?.currentTime) || 0)
      };
    };
    let clockState = normalizeClockState(store.get(LS_KEYS.clock, CLOCK_DEFAULT));
    let musicState = normalizeMusicState(store.get(LS_KEYS.music, MUSIC_DEFAULT));
    activeProjectTimer = normalizeStageTimerState(store.get(LS_KEYS.stageTimer, STAGE_TIMER_DEFAULT));
    const THEME_DEFAULT = { mode: 'system', preset: 'default' };
    const THEME_PRESETS = {
      default: {
        name: 'Default Aqua',
        desc: 'Current system default',
        sample: ['#4dd6c1', '#ff9f43'],
        dark: { '--accent': '#4dd6c1', '--accent-2': '#ff9f43', '--accent-contrast': '#041012', '--grad-a': 'rgba(77,214,193,0.18)', '--grad-b': 'rgba(255,159,67,0.12)', '--grad-c1': '#0b1115', '--grad-c2': '#101d24', '--grad-c3': '#0a0f13' },
        light: { '--accent': '#0b7f88', '--accent-2': '#d07a20', '--accent-contrast': '#f6ffff', '--grad-a': 'rgba(77,214,193,0.2)', '--grad-b': 'rgba(255,159,67,0.16)', '--grad-c1': '#eef8fa', '--grad-c2': '#e6f0f5', '--grad-c3': '#dfeaf0' }
      },
      neo: {
        name: 'Neo Mint',
        desc: 'Cool digital neon clean',
        sample: ['#26f0cf', '#5ab3ff'],
        dark: { '--accent': '#26f0cf', '--accent-2': '#5ab3ff', '--accent-contrast': '#03181a', '--grad-a': 'rgba(38,240,207,0.2)', '--grad-b': 'rgba(90,179,255,0.15)', '--grad-c1': '#091118', '--grad-c2': '#0d1f2a', '--grad-c3': '#080f15' },
        light: { '--accent': '#0f9c8d', '--accent-2': '#2277c5', '--accent-contrast': '#f2fcff', '--grad-a': 'rgba(38,240,207,0.18)', '--grad-b': 'rgba(90,179,255,0.16)', '--grad-c1': '#edf9f7', '--grad-c2': '#e8f4fb', '--grad-c3': '#e0ecf7' }
      },
      cobalt: {
        name: 'Cobalt Clean',
        desc: 'Sharp blue workstation',
        sample: ['#61b0ff', '#8be8ff'],
        dark: { '--accent': '#61b0ff', '--accent-2': '#8be8ff', '--accent-contrast': '#041420', '--grad-a': 'rgba(97,176,255,0.18)', '--grad-b': 'rgba(139,232,255,0.14)', '--grad-c1': '#0a1119', '--grad-c2': '#11213a', '--grad-c3': '#0a0f18' },
        light: { '--accent': '#246bb2', '--accent-2': '#178aa4', '--accent-contrast': '#f2fbff', '--grad-a': 'rgba(97,176,255,0.2)', '--grad-b': 'rgba(139,232,255,0.18)', '--grad-c1': '#edf4fb', '--grad-c2': '#e4edf8', '--grad-c3': '#dde7f4' }
      },
      ember: {
        name: 'Ember Tech',
        desc: 'Warm signal style',
        sample: ['#ff9f43', '#ffd166'],
        dark: { '--accent': '#ff9f43', '--accent-2': '#ffd166', '--accent-contrast': '#241006', '--grad-a': 'rgba(255,159,67,0.18)', '--grad-b': 'rgba(255,209,102,0.14)', '--grad-c1': '#16100a', '--grad-c2': '#2a1a11', '--grad-c3': '#0f0c09' },
        light: { '--accent': '#b76517', '--accent-2': '#c79820', '--accent-contrast': '#fff9f1', '--grad-a': 'rgba(255,159,67,0.18)', '--grad-b': 'rgba(255,209,102,0.18)', '--grad-c1': '#fcf4e8', '--grad-c2': '#f8edde', '--grad-c3': '#f2e5d3' }
      }
    };
    const THEME_MODE_VARS = {
      dark: {
        '--text': '#e9f1f5',
        '--muted': '#a8b8c2',
        '--card': 'rgba(255, 255, 255, 0.06)',
        '--overlay-1': 'rgba(255,255,255,0.08)',
        '--overlay-2': 'rgba(255,255,255,0.06)',
        '--overlay-3': 'rgba(255,255,255,0.05)',
        '--overlay-4': 'rgba(255,255,255,0.04)',
        '--input-bg': 'rgba(255,255,255,0.04)',
        '--input-border': 'rgba(255,255,255,0.1)',
        '--popup-bg': '#123035',
        '--shadow': '0 10px 40px rgba(0,0,0,0.25)'
      },
      light: {
        '--text': '#10222d',
        '--muted': '#546b78',
        '--card': 'rgba(255,255,255,0.82)',
        '--overlay-1': 'rgba(16,34,45,0.10)',
        '--overlay-2': 'rgba(16,34,45,0.08)',
        '--overlay-3': 'rgba(16,34,45,0.06)',
        '--overlay-4': 'rgba(16,34,45,0.05)',
        '--input-bg': 'rgba(255,255,255,0.82)',
        '--input-border': 'rgba(16,34,45,0.2)',
        '--popup-bg': '#d6ecec',
        '--shadow': '0 10px 30px rgba(23,45,58,0.12)'
      }
    };
    let themeState = normalizeThemeState(store.get(LS_KEYS.theme, THEME_DEFAULT));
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
    function applyTheme(next = themeState) {
      themeState = normalizeThemeState(next);
      const mode = getEffectiveMode(themeState.mode);
      const preset = THEME_PRESETS[themeState.preset] || THEME_PRESETS.default;
      const root = document.documentElement;
      const vars = { ...THEME_MODE_VARS[mode], ...(preset[mode] || preset.dark) };
      Object.entries(vars).forEach(([key, val]) => root.style.setProperty(key, val));
      root.dataset.themeMode = themeState.mode;
      root.dataset.themePreset = themeState.preset;
    }
    function persistTheme(next) {
      themeState = normalizeThemeState(next);
      store.set(LS_KEYS.theme, themeState);
      applyTheme(themeState);
    }
    function renderThemeSettings() {
      const modeButtons = document.querySelectorAll('#theme-mode-toggle button[data-theme-mode]');
      modeButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.themeMode === themeState.mode));
      const wrap = byId('theme-presets');
      if (!wrap) return;
      wrap.innerHTML = '';
      Object.entries(THEME_PRESETS).forEach(([key, preset]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `theme-preset-btn${themeState.preset === key ? ' active' : ''}`;
        const [sa, sb] = preset.sample || ['#4dd6c1', '#ff9f43'];
        btn.style.setProperty('--sample-a', sa);
        btn.style.setProperty('--sample-b', sb);
        btn.innerHTML = `<div class="theme-sample"></div><div class="theme-preset-name">${preset.name}</div><div class="theme-preset-desc">${preset.desc}</div>`;
        btn.addEventListener('click', () => {
          persistTheme({ ...themeState, preset: key });
          renderThemeSettings();
          popup('Theme preset updated');
        });
        wrap.appendChild(btn);
      });
    }
    function setupThemeControls() {
      document.querySelectorAll('#theme-mode-toggle button[data-theme-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          persistTheme({ ...themeState, mode: btn.dataset.themeMode });
          renderThemeSettings();
          popup('Theme mode updated');
        });
      });
      const syncSystemTheme = () => {
        if (themeState.mode === 'system') applyTheme(themeState);
      };
      if (systemThemeMedia?.addEventListener) systemThemeMedia.addEventListener('change', syncSystemTheme);
      else if (systemThemeMedia?.addListener) systemThemeMedia.addListener(syncSystemTheme);
    }
    const AI_DEFAULT = {
      includeContext: true,
      openaiUse: true,
      geminiUse: true,
      deepseekUse: false,
      openrouterUse: false,
      openaiKey: '',
      openaiModel: 'gpt-4.1-mini',
      geminiKey: '',
      geminiModel: 'gemini-2.0-flash',
      deepseekKey: '',
      deepseekModel: 'deepseek-chat',
      openrouterKey: '',
      openrouterModel: 'google/gemini-2.0-flash-exp:free'
    };
    const PROVIDER_INFO = {
      openai: { label: 'ChatGPT', defaultModel: 'gpt-4.1-mini' },
      gemini: { label: 'Gemini', defaultModel: 'gemini-2.0-flash' },
      deepseek: { label: 'DeepSeek', defaultModel: 'deepseek-chat' },
      openrouter: { label: 'OpenRouter', defaultModel: 'google/gemini-2.0-flash-exp:free' }
    };
    const PROVIDERS = ['openai', 'gemini', 'deepseek', 'openrouter'];
    const COMM_CHANNELS = ['whatsapp', 'telegram', 'discord', 'slack', 'messenger'];
    const COMM_DEFAULT = {
      whatsapp: { enabled: false, key: '', channel: '' },
      telegram: { enabled: false, key: '', channel: '' },
      discord: { enabled: false, key: '', channel: '' },
      slack: { enabled: false, key: '', channel: '' },
      messenger: { enabled: false, key: '', channel: '' }
    };
    const CHAT_CHANNELS = ['telegram', 'discord', 'whatsapp'];
    const CHAT_SLOT_IDS = [1, 2, 3];
    const PROVIDER_MODEL_OPTIONS = {
      openai: [
        { id: 'gpt-5', tier: 'Paid', plan: 'Paid API' },
        { id: 'gpt-5-mini', tier: 'Paid', plan: 'Paid API' },
        { id: 'gpt-5-nano', tier: 'Paid', plan: 'Paid API' },
        { id: 'gpt-4o', tier: 'Paid', plan: 'Paid API' },
        { id: 'gpt-4o-mini', tier: 'Paid', plan: 'Paid API' },
        { id: 'gpt-4.1', tier: 'Paid', plan: 'Paid API' },
        { id: 'gpt-4.1-mini', tier: 'Paid', plan: 'Paid API' },
        { id: 'gpt-4.1-nano', tier: 'Paid', plan: 'Paid API' },
        { id: 'o3', tier: 'Paid', plan: 'Paid API' },
        { id: 'o4-mini', tier: 'Paid', plan: 'Paid API' },
        { id: 'o3-mini', tier: 'Paid', plan: 'Paid API' },
        { id: 'o1', tier: 'Paid', plan: 'Paid API' }
      ],
      gemini: [
        { id: 'gemini-2.5-pro', tier: 'Paid', plan: 'Paid or Pro quota' },
        { id: 'gemini-2.5-flash', tier: 'Mixed', plan: 'Free/Paid tier' },
        { id: 'gemini-2.5-flash-lite', tier: 'Free', plan: 'Free tier available' },
        { id: 'gemini-2.0-flash', tier: 'Mixed', plan: 'Free/Paid tier' },
        { id: 'gemini-2.0-flash-lite', tier: 'Free', plan: 'Free tier available' },
        { id: 'gemini-1.5-pro', tier: 'Paid', plan: 'Paid or Pro quota' },
        { id: 'gemini-1.5-flash', tier: 'Mixed', plan: 'Free/Paid tier' }
      ],
      deepseek: [
        { id: 'deepseek-chat', tier: 'Paid', plan: 'Paid API' },
        { id: 'deepseek-reasoner', tier: 'Paid', plan: 'Paid API' }
      ],
      openrouter: [
        { id: 'google/gemini-2.0-flash-exp:free', tier: 'Free', plan: 'Free model' },
        { id: 'meta-llama/llama-3.3-70b-instruct:free', tier: 'Free', plan: 'Free model' },
        { id: 'mistralai/mistral-small-3.1-24b-instruct:free', tier: 'Free', plan: 'Free model' },
        { id: 'qwen/qwen-2.5-72b-instruct:free', tier: 'Free', plan: 'Free model' },
        { id: 'openai/gpt-4o-mini', tier: 'Paid', plan: 'Paid model' },
        { id: 'openai/gpt-4.1-mini', tier: 'Paid', plan: 'Paid model' },
        { id: 'anthropic/claude-3.5-haiku', tier: 'Paid', plan: 'Paid model' },
        { id: 'deepseek/deepseek-chat', tier: 'Paid', plan: 'Paid model' }
      ]
    };
    let providerModelOptions = JSON.parse(JSON.stringify(PROVIDER_MODEL_OPTIONS));
    PROVIDERS.forEach((provider) => {
      providerModelOptions[provider] = (providerModelOptions[provider] || []).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    });
    let aiState = normalizeAIState(store.get(LS_KEYS.ai, AI_DEFAULT));
    let commState = normalizeCommState(store.get(LS_KEYS.comm, COMM_DEFAULT));
    let brainTransitionTimer = null;
    let aiUiBound = false;
    let commUiBound = false;
    let aiModelsSyncedOnce = false;
    let aiModelSyncRunning = false;
    let activeSubmissionAction = null;
    let sendEmployeeContext = null;
    let selectedSendEmployeeId = null;
    let chatState = normalizeChatState(store.get(LS_KEYS.chat, { slots: {} }));
    let chatUiBound = false;
    let apiPickResolver = null;

    function normalizeAIState(raw) {
      const legacy = raw?.providers || {};
      return {
        includeContext: raw?.includeContext !== false,
        openaiUse: raw?.openaiUse !== false && legacy?.openai?.use !== false,
        geminiUse: raw?.geminiUse !== false && legacy?.gemini?.use !== false,
        deepseekUse: raw?.deepseekUse === true || legacy?.deepseek?.use === true,
        openrouterUse: raw?.openrouterUse === true || legacy?.openrouter?.use === true,
        openaiKey: String(raw?.openaiKey || legacy?.openai?.key || ''),
        openaiModel: String(raw?.openaiModel || legacy?.openai?.model || PROVIDER_INFO.openai.defaultModel),
        geminiKey: String(raw?.geminiKey || legacy?.gemini?.key || ''),
        geminiModel: String(raw?.geminiModel || legacy?.gemini?.model || PROVIDER_INFO.gemini.defaultModel),
        deepseekKey: String(raw?.deepseekKey || legacy?.deepseek?.key || ''),
        deepseekModel: String(raw?.deepseekModel || legacy?.deepseek?.model || PROVIDER_INFO.deepseek.defaultModel),
        openrouterKey: String(raw?.openrouterKey || legacy?.openrouter?.key || ''),
        openrouterModel: String(raw?.openrouterModel || legacy?.openrouter?.model || PROVIDER_INFO.openrouter.defaultModel)
      };
    }
    function persistAIState(next) {
      aiState = normalizeAIState(next);
      store.set(LS_KEYS.ai, aiState);
    }
    function normalizeCommState(raw) {
      const output = {};
      COMM_CHANNELS.forEach((name) => {
        output[name] = {
          enabled: raw?.[name]?.enabled === true,
          key: String(raw?.[name]?.key || ''),
          channel: String(raw?.[name]?.channel || '')
        };
      });
      return output;
    }
    function persistCommState(next) {
      commState = normalizeCommState(next);
      store.set(LS_KEYS.comm, commState);
    }
    function normalizeApiAccount(raw) {
      const provider = String(raw?.provider || '').toLowerCase();
      return {
        id: String(raw?.id || uuid()),
        provider,
        name: String(raw?.name || '').trim(),
        token: String(raw?.token || ''),
        target: String(raw?.target || '').trim(),
        detail: String(raw?.detail || '').trim(),
        purpose: String(raw?.purpose || '').trim(),
        createdAt: Number(raw?.createdAt || Date.now()),
        updatedAt: Number(raw?.updatedAt || Date.now())
      };
    }
    function getApiAccounts() {
      const list = store.get(LS_KEYS.apiAccounts, []);
      return Array.isArray(list) ? list.map(normalizeApiAccount) : [];
    }
    function setApiAccounts(list) {
      store.set(LS_KEYS.apiAccounts, list.map(normalizeApiAccount));
    }
    function normalizeChatState(raw) {
      const slots = {};
      CHAT_SLOT_IDS.forEach((id) => {
        const src = raw?.slots?.[id] || raw?.[id] || {};
        slots[id] = {
          provider: CHAT_CHANNELS.includes(String(src?.provider || '').toLowerCase()) ? String(src.provider).toLowerCase() : '',
          accountId: String(src?.accountId || ''),
          log: Array.isArray(src?.log) ? src.log.slice(-120) : []
        };
      });
      return { slots };
    }
    function persistChatState(next) {
      chatState = normalizeChatState(next);
      store.set(LS_KEYS.chat, chatState);
    }
    function getInUsedAccountIds() {
      const ids = new Set();
      CHAT_SLOT_IDS.forEach((id) => {
        const aid = chatState?.slots?.[id]?.accountId;
        if (aid) ids.add(aid);
      });
      return ids;
    }
    function getAccountsByProvider(provider) {
      return getApiAccounts().filter((item) => item.provider === provider);
    }
    function maskToken(token) {
      const t = String(token || '');
      if (!t) return '';
      if (t.length <= 8) return `${t.slice(0, 2)}...`;
      return `${t.slice(0, 4)}...${t.slice(-4)}`;
    }
    const commUseEl = (name) => byId(`comm-use-${name}`);
    const commKeyEl = (name) => byId(`comm-${name}-key`);
    const commChannelEl = (name) => byId(`comm-${name}-channel`);
    const commMetaEl = (name) => byId(`comm-${name}-meta`);
    function setCommMeta(name) {
      const enabled = commUseEl(name)?.checked;
      const hasKey = (commKeyEl(name)?.value || '').trim().length > 0;
      const hasChannel = (commChannelEl(name)?.value || '').trim().length > 0;
      const accountCount = getAccountsByProvider(name).length;
      commMetaEl(name).textContent = `Status: ${enabled ? 'Enabled' : 'Disabled'}${hasKey ? '' : ' | key missing'}${hasChannel ? '' : ' | channel missing'} | accounts: ${accountCount}`;
    }
    function renderCommSettings() {
      COMM_CHANNELS.forEach((name) => {
        commUseEl(name).checked = commState[name].enabled;
        commKeyEl(name).value = commState[name].key;
        commChannelEl(name).value = commState[name].channel;
        setCommMeta(name);
      });
    }
    function collectCommStateFromSettings() {
      const next = { ...commState };
      COMM_CHANNELS.forEach((name) => {
        next[name] = {
          enabled: commUseEl(name).checked,
          key: commKeyEl(name).value.trim(),
          channel: commChannelEl(name).value.trim()
        };
      });
      return normalizeCommState(next);
    }
    function bindCommSettingsEvents() {
      if (commUiBound) return;
      commUiBound = true;
      COMM_CHANNELS.forEach((name) => {
        commUseEl(name).addEventListener('change', () => setCommMeta(name));
        commKeyEl(name).addEventListener('input', () => setCommMeta(name));
        commChannelEl(name).addEventListener('input', () => setCommMeta(name));
      });
    }
    function clearApiAccountForm() {
      byId('api-account-edit-id').value = '';
      byId('api-account-provider').value = 'openai';
      byId('api-account-name').value = '';
      byId('api-account-token').value = '';
      byId('api-account-target').value = '';
      byId('api-account-detail').value = '';
      byId('api-account-purpose').value = '';
    }
    function fillApiAccountForm(account) {
      byId('api-account-edit-id').value = account.id;
      byId('api-account-provider').value = account.provider;
      byId('api-account-name').value = account.name;
      byId('api-account-token').value = account.token;
      byId('api-account-target').value = account.target;
      byId('api-account-detail').value = account.detail;
      byId('api-account-purpose').value = account.purpose;
    }
    function renderApiAccounts() {
      const wrap = byId('api-account-list');
      if (!wrap) return;
      const used = getInUsedAccountIds();
      const list = getApiAccounts().sort((a, b) => b.updatedAt - a.updatedAt);
      wrap.innerHTML = '';
      if (!list.length) {
        wrap.innerHTML = '<div class="muted">No API accounts added yet.</div>';
        return;
      }
      list.forEach((item) => {
        const inUsed = used.has(item.id);
        const div = document.createElement('div');
        div.className = 'api-account-item';
        div.innerHTML = `
          <div class="between">
            <strong>${escapeHtml(item.name || 'Unnamed Account')}</strong>
            <span class="pill">${escapeHtml(item.provider.toUpperCase())}</span>
          </div>
          <div class="meta">Token: ${escapeHtml(maskToken(item.token))} ${inUsed ? '| In Used' : ''}</div>
          <div class="meta">Target: ${escapeHtml(item.target || '-')}</div>
          <div class="meta">Detail: ${escapeHtml(item.detail || '-')}</div>
          <div class="meta">Purpose: ${escapeHtml(item.purpose || '-')}</div>
          <div class="actions">
            <button class="secondary" data-api-edit="${item.id}" type="button">Edit</button>
            <button class="secondary" data-api-use="${item.id}" type="button">Use In Settings</button>
            <button class="danger" data-api-delete="${item.id}" type="button">Delete</button>
          </div>
        `;
        wrap.appendChild(div);
      });
    }
    function applyApiAccountToSettings(accountId) {
      const account = getApiAccounts().find((item) => item.id === accountId);
      if (!account) return;
      if (PROVIDERS.includes(account.provider)) {
        aiState = normalizeAIState({
          ...aiState,
          [`${account.provider}Use`]: true,
          [`${account.provider}Key`]: account.token || aiState[`${account.provider}Key`]
        });
        store.set(LS_KEYS.ai, aiState);
        renderAISettings();
        popup(`Applied to ${account.provider} AI settings`);
        return;
      }
      if (COMM_CHANNELS.includes(account.provider)) {
        commState = normalizeCommState({
          ...commState,
          [account.provider]: {
            enabled: true,
            key: account.token,
            channel: account.target
          }
        });
        store.set(LS_KEYS.comm, commState);
        renderCommSettings();
        popup(`Applied to ${account.provider} communication settings`);
      }
    }
    const providerUseKey = (provider) => `${provider}Use`;
    const providerKeyKey = (provider) => `${provider}Key`;
    const providerModelKey = (provider) => `${provider}Model`;
    const providerUseEl = (provider) => byId(`ai-use-${provider}`);
    const providerKeyEl = (provider) => byId(`ai-${provider}-key`);
    const providerModelSelectEl = (provider) => byId(`ai-${provider}-model-select`);
    const providerModelCustomEl = (provider) => byId(`ai-${provider}-model-custom`);
    const providerMetaEl = (provider) => byId(`ai-${provider}-meta`);
    const brainStateEl = (provider) => byId(`brain-state-${provider}`);
    const brainResponseEl = (provider) => byId(`brain-response-${provider}`);
    function getSelectedProviderModel(provider) {
      const select = providerModelSelectEl(provider);
      const custom = providerModelCustomEl(provider);
      if (select?.value === '__custom__') return custom.value.trim() || PROVIDER_INFO[provider].defaultModel;
      return select?.value || PROVIDER_INFO[provider].defaultModel;
    }
    function getProviderModelMeta(provider, modelId) {
      return (providerModelOptions[provider] || []).find(m => m.id === modelId) || null;
    }
    function inferUsageFromTier(provider, tier) {
      if (provider === 'openai' || provider === 'deepseek') return 'Paid only';
      if (provider === 'gemini') {
        if (tier === 'Free') return 'Free tier';
        if (tier === 'Paid') return 'Paid / Pro';
        if (tier === 'Mixed') return 'Free or Paid (quota based)';
        return 'Depends on account';
      }
      if (provider === 'openrouter') {
        if (tier === 'Free') return 'Free model';
        if (tier === 'Paid') return 'Paid model';
        if (tier === 'Mixed') return 'Free/Paid mixed';
        return 'Depends on model';
      }
      return 'Unknown';
    }
    function setProviderMeta(provider) {
      const enabled = providerUseEl(provider).checked;
      const model = getSelectedProviderModel(provider);
      const meta = getProviderModelMeta(provider, model);
      const tier = meta?.tier || 'Unknown';
      const plan = meta?.plan || 'Custom model';
      const usage = inferUsageFromTier(provider, tier);
      const keyExists = providerKeyEl(provider).value.trim().length > 0;
      const source = meta?.source === 'api' ? 'API' : 'Catalog';
      providerMetaEl(provider).textContent = `Status: ${enabled ? 'Enabled' : 'Disabled'} | Selected: ${model} | Tier: ${tier} | Using: ${usage} | Source: ${source}${keyExists ? '' : ' | key missing'}`;
    }
    function renderProviderModelSelect(provider) {
      const select = providerModelSelectEl(provider);
      const custom = providerModelCustomEl(provider);
      const list = providerModelOptions[provider] || [];
      select.innerHTML = '';
      list.forEach((m) => {
        const option = document.createElement('option');
        option.value = m.id;
        option.textContent = `${m.id} [${m.tier}] (${m.plan})`;
        select.appendChild(option);
      });
      const customOption = document.createElement('option');
      customOption.value = '__custom__';
      customOption.textContent = 'Custom model id';
      select.appendChild(customOption);
      const current = aiState[providerModelKey(provider)];
      const has = list.some(m => m.id === current);
      if (has) {
        select.value = current;
        custom.value = '';
      } else {
        select.value = '__custom__';
        custom.value = current;
      }
      custom.classList.toggle('show', select.value === '__custom__');
    }
    function renderAISettings() {
      PROVIDERS.forEach((provider) => {
        providerUseEl(provider).checked = aiState[providerUseKey(provider)];
        providerKeyEl(provider).value = aiState[providerKeyKey(provider)];
        renderProviderModelSelect(provider);
        setProviderMeta(provider);
      });
      byId('brain-use-context').checked = aiState.includeContext;
    }
    function collectAIStateFromSettings() {
      const next = { ...aiState };
      next.includeContext = byId('brain-use-context').checked;
      PROVIDERS.forEach((provider) => {
        next[providerUseKey(provider)] = providerUseEl(provider).checked;
        next[providerKeyKey(provider)] = providerKeyEl(provider).value.trim();
        next[providerModelKey(provider)] = getSelectedProviderModel(provider);
      });
      return normalizeAIState(next);
    }
    function bindAISettingsEvents() {
      if (aiUiBound) return;
      aiUiBound = true;
      PROVIDERS.forEach((provider) => {
        providerModelSelectEl(provider).addEventListener('change', () => {
          providerModelCustomEl(provider).classList.toggle('show', providerModelSelectEl(provider).value === '__custom__');
          setProviderMeta(provider);
        });
        providerModelCustomEl(provider).addEventListener('input', () => setProviderMeta(provider));
        providerUseEl(provider).addEventListener('change', () => setProviderMeta(provider));
        providerKeyEl(provider).addEventListener('input', () => setProviderMeta(provider));
      });
    }
    function setBrainResponse(provider, text) {
      const el = brainResponseEl(provider);
      el.classList.remove('muted');
      el.textContent = text;
    }
    function resetBrainResponses() {
      PROVIDERS.forEach((provider) => {
        const enabled = aiState[providerUseKey(provider)];
        brainStateEl(provider).textContent = enabled ? 'Idle' : 'Off';
        brainResponseEl(provider).textContent = enabled ? 'No response yet.' : 'Disabled in Settings.';
        brainResponseEl(provider).classList.add('muted');
      });
      byId('brain-status').textContent = 'Ready';
      byId('brain-web-results').innerHTML = '';
    }
    function buildPlannerContext() {
      const projects = store.get(LS_KEYS.projects, []);
      const latestProjects = projects.slice(-8).map(p => ({
        id: p.id,
        number: p.number,
        name: p.name,
        type: p.type,
        durationDays: p.durationDays,
        startDate: p.startDate,
        endDate: p.endDate,
        progress: getProjectProgress(p),
        stages: (p.stages || []).slice(0, 10).map(s => ({ title: s.title, days: s.days, dailyMinutes: s.dailyMinutes || 60, done: !!s.done, note: (s.note || '').slice(0, 250), files: (s.attachments || []).length })),
        logsCount: (p.logs || []).length
      }));
      const modifyReqs = store.get(LS_KEYS.modReqs, []);
      const latestModify = modifyReqs.slice(-20).map(r => ({ mode: r.mode, completed: !!r.completed, text: String(r.text || '').slice(0, 220), date: r.date }));
      const marks = store.get(LS_KEYS.years, {});
      const marksSample = Object.entries(marks).slice(-40).map(([k, v]) => ({ date: k, status: v }));
      const secretSample = store.get('cc_secret_items', []).slice(-20).map(s => ({ type: s.type, title: s.title, priority: s.priority, purpose: s.purpose, updatedAt: s.updatedAt }));
      const researchSample = store.get('cc_secret_research', []).slice(-20).map(s => ({ type: s.type, title: s.title, priority: s.priority, purpose: s.purpose, updatedAt: s.updatedAt }));
      const ctx = {
        user: currentUser ? { username: currentUser.username, id: currentUser.id } : null,
        projectsTotal: projects.length,
        projects: latestProjects,
        modify: latestModify,
        calendarMarks: marksSample,
        secretVault: secretSample,
        secretResearch: researchSample
      };
      return JSON.stringify(ctx, null, 2);
    }
    function buildAIUserPrompt(question, includeContext) {
      const intro = 'Answer based on my content creation planning system. Be practical and specific.';
      if (!includeContext) return `${intro}\n\nQuestion:\n${question}`;
      const context = buildPlannerContext();
      return `${intro}\n\nQuestion:\n${question}\n\nSystem Data:\n${context}`;
    }
    function extractOpenAIText(payload) {
      if (!payload) return '';
      if (typeof payload.output_text === 'string' && payload.output_text.trim()) return payload.output_text.trim();
      if (Array.isArray(payload.output)) {
        const parts = [];
        payload.output.forEach(item => {
          (item?.content || []).forEach(c => {
            if (typeof c?.text === 'string' && c.text.trim()) parts.push(c.text.trim());
          });
        });
        if (parts.length) return parts.join('\n\n');
      }
      return '';
    }
    function extractGeminiText(payload) {
      const parts = payload?.candidates?.[0]?.content?.parts || [];
      const text = parts.map(p => p?.text || '').filter(Boolean).join('\n\n').trim();
      return text;
    }
    async function readErrorPayload(res) {
      try {
        return await res.json();
      } catch {
        try {
          return { raw: await res.text() };
        } catch {
          return {};
        }
      }
    }
    async function askOpenAI(question, includeContext) {
      if (!aiState.openaiKey) throw new Error('ChatGPT API key missing in Settings');
      const body = {
        model: aiState.openaiModel || 'gpt-4.1-mini',
        input: buildAIUserPrompt(question, includeContext)
      };
      const res = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${aiState.openaiKey}`
        },
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        const err = await readErrorPayload(res);
        const code = String(err?.error?.code || '');
        const msg = String(err?.error?.message || err?.raw || '');
        if (res.status === 429 && (code === 'insufficient_quota' || /insufficient_quota|current quota|billing/i.test(msg))) {
          throw new Error('ChatGPT quota শেষ বা billing active নেই. OpenAI Billing/Usage check করুন.');
        }
        if (res.status === 429) throw new Error('ChatGPT rate/quota limit reached. একটু পরে আবার চেষ্টা করুন.');
        if (res.status === 401) throw new Error('ChatGPT API key invalid or expired.');
        throw new Error(`ChatGPT error ${res.status}: ${(msg || 'Request failed').slice(0, 260)}`);
      }
      const data = await res.json();
      const text = extractOpenAIText(data);
      if (!text) throw new Error('ChatGPT returned empty response');
      return text;
    }
    async function askGemini(question, includeContext) {
      if (!aiState.geminiKey) throw new Error('Gemini API key missing in Settings');
      const model = aiState.geminiModel || 'gemini-2.0-flash';
      const prompt = buildAIUserPrompt(question, includeContext);
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(aiState.geminiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }]
        })
      });
      if (!res.ok) {
        const err = await readErrorPayload(res);
        const msg = String(err?.error?.message || err?.raw || '');
        if (res.status === 401 || res.status === 403) throw new Error('Gemini API key invalid or blocked.');
        if (res.status === 429) throw new Error('Gemini rate/quota limit reached. একটু পরে আবার চেষ্টা করুন.');
        throw new Error(`Gemini error ${res.status}: ${(msg || 'Request failed').slice(0, 260)}`);
      }
      const data = await res.json();
      const text = extractGeminiText(data);
      if (!text) throw new Error('Gemini returned empty response');
      return text;
    }
    function extractChatCompletionsText(payload) {
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content === 'string') return content.trim();
      if (Array.isArray(content)) return content.map(part => part?.text || '').filter(Boolean).join('\n\n').trim();
      return '';
    }
    async function askOpenAICompat(endpoint, key, model, question, includeContext, label, extraHeaders = {}) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`,
          ...extraHeaders
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: buildAIUserPrompt(question, includeContext) }],
          temperature: 0.4
        })
      });
      if (!res.ok) {
        const err = await readErrorPayload(res);
        const msg = String(err?.error?.message || err?.raw || '');
        if (res.status === 401 || res.status === 403) throw new Error(`${label} API key invalid or blocked.`);
        if (res.status === 429) throw new Error(`${label} rate/quota limit reached.`);
        throw new Error(`${label} error ${res.status}: ${(msg || 'Request failed').slice(0, 260)}`);
      }
      const text = extractChatCompletionsText(await res.json());
      if (!text) throw new Error(`${label} returned empty response`);
      return text;
    }
    async function askDeepSeek(question, includeContext) {
      if (!aiState.deepseekKey) throw new Error('DeepSeek API key missing in Settings');
      const model = aiState.deepseekModel || 'deepseek-chat';
      return askOpenAICompat('https://api.deepseek.com/v1/chat/completions', aiState.deepseekKey, model, question, includeContext, 'DeepSeek');
    }
    async function askOpenRouter(question, includeContext) {
      if (!aiState.openrouterKey) throw new Error('OpenRouter API key missing in Settings');
      const model = aiState.openrouterModel || 'google/gemini-2.0-flash-exp:free';
      return askOpenAICompat(
        'https://openrouter.ai/api/v1/chat/completions',
        aiState.openrouterKey,
        model,
        question,
        includeContext,
        'OpenRouter',
        { 'HTTP-Referer': window.location.href, 'X-Title': 'Content Creation Planner' }
      );
    }
    async function loadProviderModelsFromAPI(provider, key) {
      if (!key) return [];
      if (provider === 'openai') {
        const data = await fetchJSON('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
        return (data?.data || []).map(m => ({ id: m.id, tier: 'Paid', plan: 'Paid API', source: 'api' }));
      }
      if (provider === 'gemini') {
        const data = await fetchJSON(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
        return (data?.models || [])
          .filter(m => !Array.isArray(m?.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent'))
          .map(m => {
            const id = String(m?.name || '').replace(/^models\//, '');
            const free = /flash-lite|1\.5-flash|2\.0-flash-lite/i.test(id);
            return { id, tier: free ? 'Free' : 'Mixed', plan: 'Free/Paid tier', source: 'api' };
          });
      }
      if (provider === 'deepseek') {
        const data = await fetchJSON('https://api.deepseek.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
        return (data?.data || []).map(m => ({ id: m.id, tier: 'Paid', plan: 'Paid API', source: 'api' }));
      }
      if (provider === 'openrouter') {
        const data = await fetchJSON('https://openrouter.ai/api/v1/models', { headers: { Authorization: `Bearer ${key}` } });
        return (data?.data || []).map((m) => {
          const id = String(m?.id || '');
          const promptPrice = Number(m?.pricing?.prompt);
          const completionPrice = Number(m?.pricing?.completion);
          const free = /:free$/i.test(id) || (Number.isFinite(promptPrice) && Number.isFinite(completionPrice) && promptPrice === 0 && completionPrice === 0);
          return { id, tier: free ? 'Free' : 'Paid', plan: free ? 'Free model' : 'Paid model', source: 'api' };
        });
      }
      return [];
    }
    function mergeProviderModels(provider, items) {
      const map = new Map((providerModelOptions[provider] || []).map(item => [item.id, item]));
      items.forEach(item => {
        if (!item?.id) return;
        map.set(item.id, { ...map.get(item.id), ...item });
      });
      providerModelOptions[provider] = Array.from(map.values()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    }
    async function fetchJSON(url, options = {}) {
      const res = await fetch(url, options);
      if (!res.ok) {
        const err = await readErrorPayload(res);
        const msg = String(err?.error?.message || err?.raw || '');
        throw new Error(`${res.status}: ${(msg || 'Request failed').slice(0, 220)}`);
      }
      return res.json();
    }
    async function syncProviderModelsFromAPI(showPopup = true) {
      if (aiModelSyncRunning) return;
      persistAIState(collectAIStateFromSettings());
      aiModelSyncRunning = true;
      const btn = byId('ai-load-models');
      btn.disabled = true;
      const oldText = btn.textContent;
      btn.textContent = 'Loading...';
      const logs = [];
      let loadedAny = false;
      try {
        for (const provider of PROVIDERS) {
          try {
            const key = aiState[providerKeyKey(provider)];
            if (!key) { logs.push(`${PROVIDER_INFO[provider].label}: key missing`); continue; }
            const items = await loadProviderModelsFromAPI(provider, key);
            if (!items.length) { logs.push(`${PROVIDER_INFO[provider].label}: no models`); continue; }
            mergeProviderModels(provider, items);
            loadedAny = true;
            logs.push(`${PROVIDER_INFO[provider].label}: ${items.length} loaded`);
          } catch (err) {
            logs.push(`${PROVIDER_INFO[provider].label}: ${err?.message || 'failed'}`);
          }
        }
      } finally {
        aiModelsSyncedOnce = aiModelsSyncedOnce || loadedAny;
        renderAISettings();
        btn.disabled = false;
        btn.textContent = oldText;
        aiModelSyncRunning = false;
      }
      if (showPopup) popup(logs.join(' | ').slice(0, 260));
    }
    async function askBothAIs() {
      const question = byId('brain-query').value.trim();
      if (!question) { popup('Write a question first'); return; }
      const includeContext = byId('brain-use-context').checked;
      persistAIState({ ...collectAIStateFromSettings(), includeContext });
      const enabled = PROVIDERS.filter(provider => aiState[providerUseKey(provider)]);
      if (!enabled.length) { popup('Enable at least one AI in Settings'); return; }
      byId('brain-status').textContent = 'Request sent...';
      const askMap = { openai: askOpenAI, gemini: askGemini, deepseek: askDeepSeek, openrouter: askOpenRouter };
      PROVIDERS.forEach((provider) => {
        if (!aiState[providerUseKey(provider)]) {
          brainStateEl(provider).textContent = 'Off';
          brainResponseEl(provider).textContent = 'Disabled in Settings.';
          brainResponseEl(provider).classList.add('muted');
          return;
        }
        brainStateEl(provider).textContent = 'Loading...';
        brainResponseEl(provider).textContent = `Waiting for ${PROVIDER_INFO[provider].label}...`;
        brainResponseEl(provider).classList.add('muted');
      });
      const results = await Promise.allSettled(enabled.map(provider => askMap[provider](question, includeContext)));
      let hasError = false;
      enabled.forEach((provider, idx) => {
        const res = results[idx];
        if (res.status === 'fulfilled') {
          brainStateEl(provider).textContent = 'Done';
          setBrainResponse(provider, res.value);
        } else {
          brainStateEl(provider).textContent = 'Error';
          setBrainResponse(provider, `Failed: ${res.reason?.message || 'Unknown error'}`);
          hasError = true;
        }
      });
      byId('brain-status').textContent = hasError ? 'Completed with errors' : 'Completed';
    }
    function openBrainModal() {
      const modal = byId('brain-modal');
      renderAISettings();
      resetBrainResponses();
      modal.style.display = 'flex';
      clearTimeout(brainTransitionTimer);
      requestAnimationFrame(() => modal.classList.add('show'));
      setTimeout(() => byId('brain-query').focus(), 40);
    }
    function closeBrainModal() {
      const modal = byId('brain-modal');
      modal.classList.remove('show');
      clearTimeout(brainTransitionTimer);
      brainTransitionTimer = setTimeout(() => { modal.style.display = 'none'; }, 170);
    }
    const FILE_DB_NAME = 'cc_task_files_db';
    const FILE_STORE = 'files';

    function openFileDB() {
      return new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) {
          reject(new Error('IndexedDB not supported'));
          return;
        }
        const req = indexedDB.open(FILE_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(FILE_STORE)) db.createObjectStore(FILE_STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('DB open failed'));
      });
    }
    async function saveTaskFileBlob(file) {
      const db = await openFileDB();
      return new Promise((resolve, reject) => {
        const id = `f-${uuid()}`;
        const tx = db.transaction(FILE_STORE, 'readwrite');
        tx.oncomplete = () => { db.close(); resolve({ id, name: file.name, type: file.type, size: file.size }); };
        tx.onerror = () => { db.close(); reject(tx.error || new Error('File save failed')); };
        tx.objectStore(FILE_STORE).put({ id, name: file.name, type: file.type, blob: file, size: file.size, createdAt: Date.now() });
      });
    }
    async function getTaskFileBlob(fileId) {
      const db = await openFileDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(FILE_STORE, 'readonly');
        const req = tx.objectStore(FILE_STORE).get(fileId);
        req.onsuccess = () => { db.close(); resolve(req.result || null); };
        req.onerror = () => { db.close(); reject(req.error || new Error('File read failed')); };
      });
    }
    async function deleteTaskFileBlob(fileId) {
      const db = await openFileDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(FILE_STORE, 'readwrite');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error || new Error('File delete failed')); };
        tx.objectStore(FILE_STORE).delete(fileId);
      });
    }
    function collectProjectStageFileIds(project) {
      const ids = [];
      (project?.stages || []).forEach(stage => {
        (stage.attachments || []).forEach(att => {
          if (att && att.fileId) ids.push(att.fileId);
        });
      });
      return ids;
    }
    function base64ToBlob(base64, mimeType) {
      const binary = atob(base64 || '');
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) bytes[i] = binary.charCodeAt(i);
      return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
    }
    async function migrateProjectLegacyTaskFiles(project) {
      let migrated = 0;
      for (const stage of (project?.stages || [])) {
        stage.attachments = Array.isArray(stage.attachments) ? stage.attachments : [];
        for (const att of stage.attachments) {
          if (!att || !att.data || att.fileId) continue;
          try {
            const blob = base64ToBlob(att.data, att.type || 'application/octet-stream');
            const file = new File([blob], att.name || `file-${uuid()}`, { type: att.type || 'application/octet-stream' });
            const meta = await saveTaskFileBlob(file);
            att.fileId = meta.id;
            att.size = meta.size;
            delete att.data;
            migrated += 1;
          } catch {}
        }
      }
      return migrated;
    }
    function startDhakaClock() {
      const clock = byId('dhaka-clock');
      if (!clock) return;
      const tick = () => {
        const dt = new Date().toLocaleString('en-GB', {
          timeZone: 'Asia/Dhaka',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        });
        clock.textContent = `Asia/Dhaka ${dt}`;
      };
      tick();
      setInterval(tick, 1000);
    }

    function renderWebResults(targetId, results, query, sourceLabel = 'Google Proxy') {
      const wrap = byId(targetId);
      if (!wrap) return;
      wrap.innerHTML = '';
      if (!results.length) {
        const fallback = document.createElement('div');
        fallback.className = 'web-result-item';
        fallback.innerHTML = `<div><strong>No in-app result parsed.</strong></div><div class="web-result-snippet">Try refining query: ${escapeHtml(query)}</div><div style="margin-top:6px;"><a href="https://www.google.com/search?q=${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer">Open Google in new tab</a></div>`;
        wrap.appendChild(fallback);
        return;
      }
      results.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'web-result-item';
        const title = escapeHtml(item.title || item.url);
        const snippet = escapeHtml(item.snippet || '');
        card.innerHTML = `<a href="${item.url}" target="_blank" rel="noopener noreferrer">${title}</a><div class="web-result-snippet">${snippet}</div><div class="web-result-snippet">${escapeHtml(sourceLabel)}</div>`;
        wrap.appendChild(card);
      });
    }

    function parseProxySearchResults(text) {
      const results = [];
      const seen = new Set();
      const blockedHosts = ['google.com', 'gstatic.com', 'youtube.com/shorts'];
      const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
      let match;
      while ((match = linkRegex.exec(text)) && results.length < 12) {
        const title = String(match[1] || '').trim();
        const url = String(match[2] || '').trim();
        if (!url || seen.has(url)) continue;
        if (blockedHosts.some((host) => url.includes(host))) continue;
        seen.add(url);
        results.push({ title: title || url, url, snippet: '' });
      }
      if (results.length) return results;
      const rawUrlRegex = /(https?:\/\/[^\s<>"')\]]+)/g;
      while ((match = rawUrlRegex.exec(text)) && results.length < 12) {
        const url = String(match[1] || '').trim();
        if (!url || seen.has(url)) continue;
        if (blockedHosts.some((host) => url.includes(host))) continue;
        seen.add(url);
        let title = url;
        try { title = new URL(url).hostname.replace(/^www\./, ''); } catch {}
        results.push({ title, url, snippet: '' });
      }
      return results;
    }

    async function searchGoogleInSystem(query, targetId, statusEl = null) {
      if (!query) { renderWebResults(targetId, [], '', 'Google Proxy'); return; }
      if (statusEl) statusEl.textContent = 'Searching web...';
      const endpoint = `https://r.jina.ai/http://www.google.com/search?q=${encodeURIComponent(query)}&hl=en`;
      const res = await fetch(endpoint);
      if (!res.ok) throw new Error(`Search error ${res.status}`);
      const text = await res.text();
      const items = parseProxySearchResults(text);
      renderWebResults(targetId, items, query, 'Google (in-system view)');
      if (statusEl) statusEl.textContent = 'Web search done';
    }

    function getMusicTrackById(id) {
      return MUSIC_TRACKS.find((item) => item.id === id) || MUSIC_TRACKS[0];
    }

    function ensureMusicAudio() {
      if (!musicAudio) {
        musicAudio = new Audio();
        musicAudio.loop = true;
        musicAudio.preload = 'none';
        musicAudio.addEventListener('timeupdate', () => {
          if (!musicAudio) return;
          musicState.currentTime = musicAudio.currentTime || 0;
          store.set(LS_KEYS.music, musicState);
        });
        musicAudio.addEventListener('ended', () => {
          musicState.playing = false;
          store.set(LS_KEYS.music, musicState);
          updateMusicStatus();
        });
      }
      return musicAudio;
    }

    function updateMusicStatus() {
      const track = getMusicTrackById(musicState.trackId);
      const stateText = musicState.playing ? 'Playing' : 'Stopped';
      byId('music-status').textContent = `${stateText} | Source: ${track.source}`;
    }

    function renderMusicControls() {
      const select = byId('music-track');
      if (!select.options.length) {
        select.innerHTML = MUSIC_TRACKS.map((item) => `<option value="${item.id}">${item.label}</option>`).join('');
      }
      select.value = musicState.trackId;
      byId('music-volume').value = String(musicState.volume);
      updateMusicStatus();
    }

    async function playMusicTrack() {
      const audio = ensureMusicAudio();
      const track = getMusicTrackById(musicState.trackId);
      if (audio.src !== track.url) {
        audio.src = track.url;
        audio.currentTime = 0;
      } else if (musicState.currentTime > 0 && Number.isFinite(musicState.currentTime)) {
        try { audio.currentTime = musicState.currentTime; } catch {}
      }
      audio.volume = clampNumber(musicState.volume, 0, 100) / 100;
      await audio.play();
      musicState.playing = true;
      store.set(LS_KEYS.music, musicState);
      updateMusicStatus();
    }

    function pauseMusicTrack() {
      const audio = ensureMusicAudio();
      audio.pause();
      musicState.playing = false;
      musicState.currentTime = audio.currentTime || 0;
      store.set(LS_KEYS.music, musicState);
      updateMusicStatus();
    }

    function stopMusicTrack() {
      const audio = ensureMusicAudio();
      audio.pause();
      try { audio.currentTime = 0; } catch {}
      musicState.playing = false;
      musicState.currentTime = 0;
      store.set(LS_KEYS.music, musicState);
      updateMusicStatus();
    }

    function stopAlarmSound() {
      if (alarmStopTimeout) clearTimeout(alarmStopTimeout);
      alarmStopTimeout = null;
      alarmSourceStops.forEach((stopFn) => {
        try { stopFn(); } catch {}
      });
      alarmSourceStops = [];
    }

    function getAudioContext() {
      if (!window.AudioContext && !window.webkitAudioContext) throw new Error('Audio not supported');
      if (!alarmAudioContext || alarmAudioContext.state === 'closed') {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        alarmAudioContext = new Ctx();
      }
      return alarmAudioContext;
    }

    async function playNaturalAlarm(kind = clockState.sound, preview = false) {
      stopAlarmSound();
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      const now = ctx.currentTime;
      const duration = preview ? 6 : 14;
      const noiseBuffer = (() => {
        const length = Math.floor(ctx.sampleRate * 2);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.5;
        return buffer;
      })();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.03, now + 1.8);
      master.gain.exponentialRampToValueAtTime(0.12, now + duration - 0.4);
      master.connect(ctx.destination);
      const registerStop = (...nodes) => {
        alarmSourceStops.push(() => {
          nodes.forEach((node) => {
            try { if (node?.stop) node.stop(); } catch {}
            try { node?.disconnect(); } catch {}
          });
        });
      };
      const addNoiseLayer = (freq, q, gainVal, lfoRate, lfoDepth) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(freq, now);
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(gainVal, now);
        src.connect(filter).connect(gain).connect(master);
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = lfoRate;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = lfoDepth;
        lfo.connect(lfoGain).connect(filter.frequency);
        src.start(now);
        lfo.start(now);
        src.stop(now + duration + 0.2);
        lfo.stop(now + duration + 0.2);
        registerStop(src, lfo, filter, gain, lfoGain);
      };
      if (kind === 'rain') {
        addNoiseLayer(1400, 0.8, 0.32, 0.09, 120);
        addNoiseLayer(3200, 0.7, 0.2, 0.13, 180);
      } else if (kind === 'wind') {
        addNoiseLayer(420, 0.5, 0.34, 0.07, 85);
        addNoiseLayer(780, 0.4, 0.22, 0.05, 65);
      } else if (kind === 'stream') {
        addNoiseLayer(900, 0.6, 0.28, 0.11, 140);
        addNoiseLayer(1900, 1.1, 0.16, 0.16, 210);
      } else {
        addNoiseLayer(560, 0.55, 0.22, 0.08, 90);
        addNoiseLayer(1600, 0.95, 0.12, 0.13, 180);
        for (let i = 0; i < (preview ? 3 : 7); i += 1) {
          const t = now + 0.8 + i * (preview ? 1.4 : 1.7);
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(0.06, t + 0.05);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
          osc.frequency.setValueAtTime(1300 + Math.random() * 220, t);
          osc.frequency.exponentialRampToValueAtTime(2100 + Math.random() * 320, t + 0.23);
          osc.connect(gain).connect(master);
          osc.start(t);
          osc.stop(t + 0.45);
          registerStop(osc, gain);
        }
      }
      alarmStopTimeout = setTimeout(() => stopAlarmSound(), Math.ceil((duration + 0.5) * 1000));
    }

    function getClockLiveRemaining() {
      if (clockState.status !== 'running' || !clockState.runningSince) return Math.max(0, clockState.remainingSec);
      const elapsed = Math.max(0, Math.floor((Date.now() - clockState.runningSince) / 1000));
      return Math.max(0, clockState.remainingSec - elapsed);
    }

    function saveClockState(nextState) {
      clockState = normalizeClockState(nextState);
      store.set(LS_KEYS.clock, clockState);
    }

    function syncClockInputs(durationSec = clockState.durationSec) {
      const h = Math.floor(durationSec / 3600);
      const m = Math.floor((durationSec % 3600) / 60);
      const s = durationSec % 60;
      byId('clock-hours').value = String(h);
      byId('clock-minutes').value = String(m);
      byId('clock-seconds').value = String(s);
      byId('clock-sound-select').value = clockState.sound || 'rain';
    }

    function getClockDurationFromInputs() {
      const h = clampNumber(byId('clock-hours').value, 0, 23);
      const m = clampNumber(byId('clock-minutes').value, 0, 59);
      const s = clampNumber(byId('clock-seconds').value, 0, 59);
      const total = (h * 3600) + (m * 60) + s;
      return Math.max(1, total);
    }

    function renderClockTimer() {
      const remaining = getClockLiveRemaining();
      byId('clock-display').textContent = formatHms(remaining);
      const status = clockState.status;
      let statusText = 'Set time and start.';
      if (status === 'running') statusText = 'Running...';
      if (status === 'paused') statusText = 'Paused.';
      if (status === 'done') statusText = 'Completed. Today marked Yes.';
      byId('clock-status').textContent = statusText;
      byId('clock-start').disabled = false;
      byId('clock-pause').disabled = status !== 'running';
      byId('clock-resume').disabled = status !== 'paused' || remaining <= 0;
    }

    function stopClockInterval() {
      if (clockInterval) clearInterval(clockInterval);
      clockInterval = null;
    }

    function finishClockTimer() {
      stopClockInterval();
      saveClockState({ ...clockState, status: 'done', remainingSec: 0, runningSince: null, sound: byId('clock-sound-select').value || clockState.sound || 'rain' });
      const todayKey = getDhakaDateKey();
      markMainCalendarDay(todayKey, 'yes');
      playNaturalAlarm(clockState.sound, false).catch(() => {});
      renderClockTimer();
      popup('Timer completed. Today marked Yes.');
    }

    function tickClockTimer() {
      const remaining = getClockLiveRemaining();
      if (clockState.status === 'running' && remaining <= 0) {
        finishClockTimer();
        return;
      }
      renderClockTimer();
    }

    function ensureClockInterval() {
      stopClockInterval();
      if (clockState.status === 'running') clockInterval = setInterval(tickClockTimer, 1000);
    }

    function startClockTimer() {
      const durationSec = getClockDurationFromInputs();
      const sound = byId('clock-sound-select').value || clockState.sound || 'rain';
      saveClockState({ durationSec, remainingSec: durationSec, status: 'running', runningSince: Date.now(), sound });
      ensureClockInterval();
      renderClockTimer();
      popup('Timer started.');
    }

    function pauseClockTimer() {
      if (clockState.status !== 'running') return;
      const remaining = getClockLiveRemaining();
      saveClockState({ ...clockState, remainingSec: remaining, status: 'paused', runningSince: null });
      ensureClockInterval();
      renderClockTimer();
      popup('Timer paused.');
    }

    function resumeClockTimer() {
      if (clockState.status !== 'paused') return;
      saveClockState({ ...clockState, status: 'running', runningSince: Date.now() });
      ensureClockInterval();
      renderClockTimer();
      popup('Timer resumed.');
    }

    function resetClockTimer() {
      const durationSec = getClockDurationFromInputs();
      const sound = byId('clock-sound-select').value || clockState.sound || 'rain';
      saveClockState({ durationSec, remainingSec: durationSec, status: 'idle', runningSince: null, sound });
      ensureClockInterval();
      renderClockTimer();
      popup('Timer reset.');
    }

    function initClockTimer() {
      clockState = normalizeClockState(store.get(LS_KEYS.clock, CLOCK_DEFAULT));
      if (clockState.status === 'running' && getClockLiveRemaining() <= 0) {
        finishClockTimer();
      } else {
        ensureClockInterval();
      }
      syncClockInputs(clockState.durationSec);
      renderClockTimer();
    }

    function loadSession() {
      const users = store.get(LS_KEYS.users, []);
      const session = store.get(LS_KEYS.session, null);
      if (session) {
        const user = users.find(u => u.username === session.username);
        if (user) currentUser = user;
      }
    }

    function setAvatar() {
      const av = byId('avatar');
      av.textContent = currentUser?.username?.slice(0,2)?.toUpperCase() || 'U';
      if (currentUser?.avatar) {
        av.style.backgroundImage = `url(${currentUser.avatar})`;
        av.style.backgroundSize = 'cover';
        av.textContent = '';
      }
    }
    function updateProfileCard() {
      byId('profile-name').textContent = currentUser?.username || '';
      byId('profile-id').textContent = currentUser?.id || '';
      const big = byId('profile-avatar');
      big.textContent = currentUser?.username?.slice(0,2)?.toUpperCase() || 'U';
      big.style.backgroundImage = '';
      if (currentUser?.avatar) {
        big.style.backgroundImage = `url(${currentUser.avatar})`;
        big.style.backgroundSize = 'cover';
        big.textContent = '';
      }
    }
    function positionProfileCard() {
      const card = byId('profile-card');
      const anchor = byId('profile-btn');
      if (!card || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = card.offsetWidth || 320;
      const height = card.offsetHeight || 360;
      const left = Math.max(10, Math.min(window.innerWidth - width - 10, rect.right - width));
      const preferredTop = rect.bottom + 8;
      const maxTop = window.innerHeight - height - 10;
      let top = preferredTop;
      if (top > maxTop) {
        const above = rect.top - height - 8;
        top = above >= 10 ? above : Math.max(10, maxTop);
      }
      card.style.left = `${left}px`;
      card.style.right = 'auto';
      card.style.top = `${top}px`;
    }
    function logoutUser() {
      stopClockInterval();
      clearProjectTimerRuntime();
      stopAlarmSound();
      if (musicAudio) {
        musicAudio.pause();
      }
      currentUser = null;
      localStorage.removeItem(LS_KEYS.session);
      byId('profile-card').classList.add('hidden');
      window.location.href = 'Log.html';
    }

    // Modify modal content
    const modifyState = store.get(LS_KEYS.modify, { mode: 'idea', idea: '', final: '' });
    const modifyButtons = document.querySelectorAll('#modify-mode-toggle button');
    const modifyReqKey = LS_KEYS.modReqs;
    function renderModifyBox() {
      byId('modify-req-text').value = modifyState.mode === 'idea' ? (modifyState.idea || '') : (modifyState.final || '');
      modifyButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.mod === modifyState.mode));
    }
    modifyButtons.forEach(btn => btn.addEventListener('click', () => {
      modifyState.mode = btn.dataset.mod === 'final' ? 'final' : 'idea';
      renderModifyBox();
      renderModifyRequests();
    }));
    function renderModifyRequests() {
      const list = store.get(modifyReqKey, []).filter(item => item.mode === modifyState.mode);
      const wrap = byId('modify-list');
      wrap.innerHTML = '';
      if (!list.length) { wrap.innerHTML = '<div class="muted">No saved requests.</div>'; return; }
      list.slice().reverse().forEach(item => {
        const div = document.createElement('div');
        const isCompleted = item.mode === 'final' && item.completed === true;
        div.className = `modify-item${isCompleted ? ' completed' : ''}`;
        const modeText = item.mode === 'final' ? 'Final & Implement' : 'Idea';
        const statusPill = item.mode === 'final'
          ? (isCompleted ? '<span class="pill">Completed</span>' : '<span class="pill">Pending</span>')
          : '';
        const completeBtn = item.mode === 'final' && !isCompleted
          ? `<button class="secondary" data-complete-id="${item.id}">Complete</button>`
          : '';
        div.innerHTML = `<strong>${new Date(item.date).toLocaleString()}</strong> <span class="pill">${modeText}</span> ${statusPill}<div class="task-text">${item.text}</div><div class="actions">${completeBtn}<button class="secondary" data-delete-id="${item.id}">Delete</button></div>`;
        wrap.appendChild(div);
      });
      wrap.querySelectorAll('button[data-complete-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.completeId;
          const listNow = store.get(modifyReqKey, []);
          const next = listNow.map(item => item.id === id ? { ...item, completed: true, completedAt: Date.now() } : item);
          store.set(modifyReqKey, next);
          renderModifyRequests();
          popup('Marked completed');
        });
      });
      wrap.querySelectorAll('button[data-delete-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.deleteId;
          const listNow = store.get(modifyReqKey, []);
          const next = listNow.filter(item => item.id !== id);
          store.set(modifyReqKey, next);
          renderModifyRequests();
          popup('Deleted');
        });
      });
    }
    byId('modify-btn').addEventListener('click', () => { renderModifyBox(); renderModifyRequests(); showModal(byId('modify-modal')); });
    byId('close-modify').addEventListener('click', () => hideModal(byId('modify-modal')));
    byId('save-modify-req').addEventListener('click', () => {
      const text = byId('modify-req-text').value.trim();
      if (!text) { popup('Write something'); return; }
      const list = store.get(modifyReqKey, []);
      list.push({ id: uuid(), mode: modifyState.mode, text, date: Date.now(), completed: false, completedAt: null });
      store.set(modifyReqKey, list);
      if (modifyState.mode === 'idea') modifyState.idea = ''; else modifyState.final = '';
      store.set(LS_KEYS.modify, modifyState);
      byId('modify-req-text').value = '';
      renderModifyRequests();
      popup('Saved request');
    });
    byId('delete-current-modify').addEventListener('click', () => {
      if (modifyState.mode === 'idea') modifyState.idea = ''; else modifyState.final = '';
      store.set(LS_KEYS.modify, modifyState);
      byId('modify-req-text').value = '';
      popup('Current text cleared');
    });
    byId('secret-btn').addEventListener('click', () => {
      window.location.href = 'Secrate.html';
    });
    byId('chat-btn').addEventListener('click', openChatModal);
    byId('close-chat').addEventListener('click', closeChatModal);
    byId('chat-modal').addEventListener('click', (e) => {
      if (e.target === byId('chat-modal')) closeChatModal();
    });
    document.querySelectorAll('#chat-tabs button[data-chat-tab]').forEach((btn) => {
      btn.addEventListener('click', () => activateChatTab(Number(btn.dataset.chatTab)));
    });
    byId('api-account-pick-close').addEventListener('click', closeApiAccountPickModal);
    byId('api-account-pick-modal').addEventListener('click', (e) => {
      if (e.target === byId('api-account-pick-modal')) closeApiAccountPickModal();
    });
    byId('clock-btn').addEventListener('click', () => {
      syncClockInputs(clockState.durationSec);
      renderClockTimer();
      showModal(byId('clock-modal'));
    });
    byId('close-clock').addEventListener('click', () => hideModal(byId('clock-modal')));
    byId('clock-modal').addEventListener('click', (e) => {
      if (e.target === byId('clock-modal')) hideModal(byId('clock-modal'));
    });
    byId('clock-start').addEventListener('click', startClockTimer);
    byId('clock-pause').addEventListener('click', pauseClockTimer);
    byId('clock-resume').addEventListener('click', resumeClockTimer);
    byId('clock-reset').addEventListener('click', resetClockTimer);
    byId('clock-sound-select').addEventListener('change', () => {
      saveClockState({ ...clockState, sound: byId('clock-sound-select').value || 'rain' });
    });
    byId('clock-sound-preview').addEventListener('click', () => {
      saveClockState({ ...clockState, sound: byId('clock-sound-select').value || 'rain' });
      playNaturalAlarm(clockState.sound, true).catch(() => popup('Audio preview blocked'));
    });
    ['clock-hours', 'clock-minutes', 'clock-seconds'].forEach((id) => {
      byId(id).addEventListener('input', () => {
        if (clockState.status === 'running') return;
        const preview = getClockDurationFromInputs();
        byId('clock-display').textContent = formatHms(preview);
      });
    });
    byId('brain-btn').addEventListener('click', openBrainModal);
    byId('close-brain').addEventListener('click', closeBrainModal);
    byId('brain-modal').addEventListener('click', (e) => {
      if (e.target === byId('brain-modal')) closeBrainModal();
    });
    byId('brain-ask').addEventListener('click', () => {
      askBothAIs().catch((err) => {
        byId('brain-status').textContent = 'Failed';
        popup(err?.message || 'AI request failed');
      });
    });
    byId('brain-query').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        byId('brain-ask').click();
      }
    });
    byId('brain-web-search').addEventListener('click', () => {
      const query = byId('brain-web-query').value.trim();
      if (!query) { popup('Write search query'); return; }
      searchGoogleInSystem(query, 'brain-web-results', byId('brain-status')).catch((err) => {
        byId('brain-status').textContent = 'Web search failed';
        renderWebResults('brain-web-results', [], query, `Search failed: ${err?.message || 'Unknown'}`);
      });
    });
    byId('brain-web-query').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        byId('brain-web-search').click();
      }
    });
    byId('save-ai-config').addEventListener('click', () => {
      persistAIState(collectAIStateFromSettings());
      renderAISettings();
      renderEmployeeLists();
      updateEmployeeConnectionHint();
      popup('AI settings saved');
    });
    byId('ai-load-models').addEventListener('click', () => syncProviderModelsFromAPI(true));
    byId('save-comm-config').addEventListener('click', () => {
      persistCommState(collectCommStateFromSettings());
      renderCommSettings();
      renderEmployeeLists();
      updateEmployeeConnectionHint();
      popup('Communication settings saved');
    });
    byId('api-account-save').addEventListener('click', () => {
      const id = byId('api-account-edit-id').value || uuid();
      const provider = byId('api-account-provider').value;
      const name = byId('api-account-name').value.trim();
      const token = byId('api-account-token').value.trim();
      if (!provider || !name || !token) { popup('Provider, account name, and token required'); return; }
      const list = getApiAccounts();
      const entry = normalizeApiAccount({
        id,
        provider,
        name,
        token,
        target: byId('api-account-target').value.trim(),
        detail: byId('api-account-detail').value.trim(),
        purpose: byId('api-account-purpose').value.trim(),
        createdAt: list.find((item) => item.id === id)?.createdAt || Date.now(),
        updatedAt: Date.now()
      });
      const next = list.some((item) => item.id === id)
        ? list.map((item) => (item.id === id ? entry : item))
        : [...list, entry];
      setApiAccounts(next);
      clearApiAccountForm();
      renderApiAccounts();
      renderCommSettings();
      renderEmployeeLists();
      popup('API account saved');
    });
    byId('api-account-clear').addEventListener('click', clearApiAccountForm);
    byId('emp-project-access').addEventListener('change', () => {
      renderEmployeeStageOptions(byId('emp-project-access').value, 'all');
    });
    byId('emp-connector').addEventListener('change', updateEmployeeConnectionHint);
    byId('emp-api-key').addEventListener('input', updateEmployeeConnectionHint);
    byId('emp-api-endpoint').addEventListener('input', updateEmployeeConnectionHint);
    byId('save-employee').addEventListener('click', () => {
      const id = byId('emp-edit-id').value || uuid();
      const name = byId('emp-name').value.trim();
      const role = byId('emp-role').value.trim();
      if (!name || !role) { popup('Employee name and role required'); return; }
      const employees = getEmployees();
      const entry = normalizeEmployee({
        id,
        type: byId('emp-type').value,
        name,
        role,
        permission: byId('emp-permission').value,
        projectId: byId('emp-project-access').value,
        stageScope: byId('emp-stage-access').value,
        connector: byId('emp-connector').value,
        handle: byId('emp-handle').value,
        apiKey: byId('emp-api-key').value,
        apiEndpoint: byId('emp-api-endpoint').value,
        createdAt: employees.find((e) => e.id === id)?.createdAt || Date.now(),
        updatedAt: Date.now()
      });
      const next = employees.some((e) => e.id === id)
        ? employees.map((e) => (e.id === id ? entry : e))
        : [...employees, entry];
      setEmployees(next);
      renderEmployeeLists();
      clearEmployeeForm();
      popup('Employee saved');
    });
    byId('clear-employee').addEventListener('click', clearEmployeeForm);
    document.body.addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-emp-edit]');
      if (editBtn) {
        const emp = getEmployees().find((item) => item.id === editBtn.dataset.empEdit);
        if (emp) fillEmployeeForm(emp);
        return;
      }
      const delBtn = e.target.closest('[data-emp-delete]');
      if (delBtn) {
        const id = delBtn.dataset.empDelete;
        setEmployees(getEmployees().filter((item) => item.id !== id));
        renderEmployeeLists();
        popup('Employee deleted');
        return;
      }
      const apiEdit = e.target.closest('[data-api-edit]');
      if (apiEdit) {
        const account = getApiAccounts().find((item) => item.id === apiEdit.dataset.apiEdit);
        if (account) fillApiAccountForm(account);
        return;
      }
      const apiUse = e.target.closest('[data-api-use]');
      if (apiUse) {
        applyApiAccountToSettings(apiUse.dataset.apiUse);
        renderApiAccounts();
        return;
      }
      const apiDelete = e.target.closest('[data-api-delete]');
      if (apiDelete) {
        const id = apiDelete.dataset.apiDelete;
        setApiAccounts(getApiAccounts().filter((item) => item.id !== id));
        CHAT_SLOT_IDS.forEach((slotId) => {
          if (chatState.slots[slotId].accountId === id) chatState.slots[slotId].accountId = '';
        });
        persistChatState(chatState);
        renderApiAccounts();
        renderAllChatPanels();
        renderCommSettings();
        popup('API account deleted');
      }
    });
    byId('close-send-employee').addEventListener('click', closeSendEmployeeModal);
    byId('send-employee-modal').addEventListener('click', (e) => {
      if (e.target === byId('send-employee-modal')) closeSendEmployeeModal();
    });
    byId('send-employee-submit').addEventListener('click', () => {
      submitSendEmployeeTask().catch((err) => popup(err?.message || 'Failed to send task'));
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        try { tickClockTimer(); } catch {}
        try { tickProjectTimer(); } catch {}
      }
    });
    window.addEventListener('focus', () => {
      try { tickClockTimer(); } catch {}
      try { tickProjectTimer(); } catch {}
    });

    // Year calendar (2026-2030)
    const minYear = 2026, maxYear = 2030;
    byId('year-prev').addEventListener('click', () => { if (currentYear > minYear) { currentYear--; renderYearCalendar(); } });
    byId('year-next').addEventListener('click', () => { if (currentYear < maxYear) { currentYear++; renderYearCalendar(); } });

    function renderYearCalendar() {
      byId('year-label').textContent = currentYear;
      const wrap = byId('year-months');
      wrap.innerHTML = '';
      const marks = store.get(LS_KEYS.years, {});
      for (let m = 0; m < 12; m++) {
        const monthCard = document.createElement('div');
        monthCard.className = 'month';
        const monthName = new Date(currentYear, m, 1).toLocaleString('en', { month: 'short' });
        const title = document.createElement('div');
        title.className = 'between';
        title.innerHTML = `<strong>${monthName}</strong><span class="muted">${currentYear}</span>`;
        monthCard.appendChild(title);
        const daysWrap = document.createElement('div');
        daysWrap.className = 'days';
        const firstWeekday = new Date(currentYear, m, 1).getDay();
        for (let pad = 0; pad < firstWeekday; pad++) {
          const ghost = document.createElement('div');
          ghost.className = 'day empty';
          ghost.textContent = '.';
          daysWrap.appendChild(ghost);
        }
        const daysInMonth = new Date(currentYear, m+1, 0).getDate();
        for (let d = 1; d <= daysInMonth; d++) {
          const btn = document.createElement('div');
          btn.className = 'day';
          const key = `${currentYear}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
          const status = marks[key];
          if (status === 'yes') btn.classList.add('yes');
          if (status === 'no') btn.classList.add('no');
          btn.textContent = d;
          btn.onclick = () => openDayStatus(key, 'Did you work this day?', (nextStatus) => {
            const latest = store.get(LS_KEYS.years, {});
            if (nextStatus) latest[key] = nextStatus;
            else delete latest[key];
            store.set(LS_KEYS.years, latest);
            renderYearCalendar();
          });
          daysWrap.appendChild(btn);
        }
        monthCard.appendChild(daysWrap);
        wrap.appendChild(monthCard);
      }
    }

    function markMainCalendarDay(dateKey, status = 'yes') {
      if (!dateKey) return;
      const marks = store.get(LS_KEYS.years, {});
      marks[dateKey] = status;
      store.set(LS_KEYS.years, marks);
      const y = Number(String(dateKey).slice(0, 4));
      if (y === currentYear) renderYearCalendar();
    }

    function markProjectCalendarDay(projectId, dateKey, status = 'yes') {
      if (!projectId || !dateKey) return;
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === projectId);
      if (!project) return;
      project.calendar = project.calendar || {};
      project.calendar[dateKey] = status;
      store.set(LS_KEYS.projects, projects);
      if (activeProjectId === projectId) {
        byId('view-progress').textContent = `${getProjectProgress(project)}% complete`;
        renderProjectCalendar(project);
        renderProjects();
      }
    }

    function openDayStatus(dateKey, label, cb) {
      byId('day-status-title').textContent = `${label} (${dateKey})`;
      const modal = byId('day-status-modal');
      showModal(modal);
      const close = () => hideModal(modal);
      byId('day-status-yes').onclick = () => { close(); cb('yes'); };
      byId('day-status-no').onclick = () => { close(); cb('no'); };
      byId('day-status-clear').onclick = () => { close(); cb(null); };
    }

    function normalizeEmployee(raw) {
      const type = raw?.type === 'human' ? 'human' : 'ai';
      const connector = String(raw?.connector || 'manual').toLowerCase();
      const stageScope = raw?.stageScope === 'all' ? 'all' : String(raw?.stageScope ?? 'all');
      return {
        id: String(raw?.id || uuid()),
        type,
        name: String(raw?.name || '').trim(),
        role: String(raw?.role || '').trim(),
        permission: raw?.permission === 'suggest' ? 'suggest' : 'read',
        projectId: raw?.projectId ? String(raw.projectId) : 'all',
        stageScope,
        connector,
        handle: String(raw?.handle || '').trim(),
        apiKey: String(raw?.apiKey || '').trim(),
        apiEndpoint: String(raw?.apiEndpoint || '').trim(),
        createdAt: Number(raw?.createdAt || Date.now()),
        updatedAt: Number(raw?.updatedAt || Date.now())
      };
    }
    function getEmployees() {
      const list = store.get(LS_KEYS.employees, []);
      return Array.isArray(list) ? list.map(normalizeEmployee) : [];
    }
    function setEmployees(list) {
      store.set(LS_KEYS.employees, list.map(normalizeEmployee));
    }
    function connectorTypeForEmployee(emp) {
      if (PROVIDERS.includes(emp.connector)) return 'ai';
      if (COMM_CHANNELS.includes(emp.connector)) return 'comm';
      return 'manual';
    }
    function isConnectorReady(connector) {
      if (PROVIDERS.includes(connector)) {
        return !!aiState[providerKeyKey(connector)] || getAccountsByProvider(connector).length > 0;
      }
      if (COMM_CHANNELS.includes(connector)) {
        const cfg = commState[connector] || {};
        if (cfg.enabled === true && !!String(cfg.key || '').trim()) return true;
        return getAccountsByProvider(connector).length > 0;
      }
      return true;
    }
    function employeeProjectLabel(emp) {
      if (emp.projectId === 'all') return 'All Projects';
      const project = store.get(LS_KEYS.projects, []).find((p) => p.id === emp.projectId);
      return project ? project.name : 'Unknown Project';
    }
    function employeeStageLabel(emp) {
      if (emp.stageScope === 'all') return 'All Tasks';
      const project = store.get(LS_KEYS.projects, []).find((p) => p.id === emp.projectId);
      const idx = Number(emp.stageScope);
      const stage = project?.stages?.[idx];
      return stage ? `Task: ${stage.title}` : 'Task: Unknown';
    }
    function renderEmployeeProjectOptions(selected = 'all') {
      const select = byId('emp-project-access');
      const projects = store.get(LS_KEYS.projects, []);
      select.innerHTML = '<option value="all">All Projects</option>' + projects.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
      select.value = projects.some((p) => p.id === selected) ? selected : 'all';
      renderEmployeeStageOptions(select.value, 'all');
    }
    function renderEmployeeStageOptions(projectId, selected = 'all') {
      const select = byId('emp-stage-access');
      if (projectId === 'all') {
        select.innerHTML = '<option value="all">All Tasks</option>';
        select.value = 'all';
        return;
      }
      const project = store.get(LS_KEYS.projects, []).find((p) => p.id === projectId);
      const stages = project?.stages || [];
      select.innerHTML = '<option value="all">All Tasks</option>' + stages.map((stage, idx) => `<option value="${idx}">${idx + 1}. ${escapeHtml(stage.title)}</option>`).join('');
      select.value = stages[Number(selected)] ? String(selected) : 'all';
    }
    function updateEmployeeConnectionHint() {
      const connector = byId('emp-connector').value;
      const ready = isConnectorReady(connector);
      const kind = connectorTypeForEmployee({ connector });
      const hasCustomApi = (byId('emp-api-key').value || '').trim().length > 0;
      const text = kind === 'manual'
        ? 'Manual connector: employee submissions added directly in task panel.'
        : hasCustomApi
          ? `Dedicated employee API key is set for ${connector}.`
          : ready
            ? `Connector ready: ${connector} API is configured in Settings.`
            : `Connector not ready: configure ${connector} API in Settings first.`;
      byId('emp-conn-status').textContent = text;
    }
    function clearEmployeeForm() {
      byId('emp-edit-id').value = '';
      byId('emp-type').value = 'ai';
      byId('emp-name').value = '';
      byId('emp-role').value = '';
      byId('emp-permission').value = 'read';
      renderEmployeeProjectOptions('all');
      byId('emp-connector').value = 'manual';
      byId('emp-handle').value = '';
      byId('emp-api-key').value = '';
      byId('emp-api-endpoint').value = '';
      updateEmployeeConnectionHint();
    }
    function fillEmployeeForm(emp) {
      byId('emp-edit-id').value = emp.id;
      byId('emp-type').value = emp.type;
      byId('emp-name').value = emp.name;
      byId('emp-role').value = emp.role;
      byId('emp-permission').value = emp.permission;
      renderEmployeeProjectOptions(emp.projectId);
      renderEmployeeStageOptions(emp.projectId, emp.stageScope);
      byId('emp-connector').value = emp.connector || 'manual';
      byId('emp-handle').value = emp.handle || '';
      byId('emp-api-key').value = emp.apiKey || '';
      byId('emp-api-endpoint').value = emp.apiEndpoint || '';
      updateEmployeeConnectionHint();
    }
    function renderEmployeeLists() {
      const employees = getEmployees().sort((a, b) => b.updatedAt - a.updatedAt);
      const ai = employees.filter((e) => e.type === 'ai');
      const human = employees.filter((e) => e.type === 'human');
      byId('emp-ai-count').textContent = String(ai.length);
      byId('emp-human-count').textContent = String(human.length);
      const renderTarget = (targetId, items) => {
        const wrap = byId(targetId);
        wrap.innerHTML = '';
        if (!items.length) {
          wrap.innerHTML = '<div class="muted">No employees.</div>';
          return;
        }
        items.forEach((emp) => {
          const ready = isConnectorReady(emp.connector);
          const div = document.createElement('div');
          div.className = 'employee-item';
          div.innerHTML = `
            <div class="between">
              <strong>${escapeHtml(emp.name || 'Unnamed')}</strong>
              <span class="pill">${escapeHtml(emp.permission === 'suggest' ? 'Suggest' : 'Read')}</span>
            </div>
            <div class="meta">Role: ${escapeHtml(emp.role || '-')}</div>
            <div class="meta">${escapeHtml(employeeProjectLabel(emp))} | ${escapeHtml(employeeStageLabel(emp))}</div>
            <div class="meta">Connector: ${escapeHtml(emp.connector || 'manual')} ${ready ? '(Ready)' : '(Setup needed)'}</div>
            <div class="meta">Handle: ${escapeHtml(emp.handle || '-')}</div>
            <div class="meta">Employee API: ${emp.apiKey ? 'Provided' : 'Not set'} ${emp.apiEndpoint ? '| Endpoint set' : ''}</div>
            <div class="actions">
              <button class="secondary" data-emp-edit="${emp.id}">Edit</button>
              <button class="danger" data-emp-delete="${emp.id}">Delete</button>
            </div>
          `;
          wrap.appendChild(div);
        });
      };
      renderTarget('emp-ai-list', ai);
      renderTarget('emp-human-list', human);
    }
    function employeeHasAccess(emp, projectId, stageIdx) {
      if (emp.projectId !== 'all' && emp.projectId !== projectId) return false;
      if (emp.stageScope !== 'all' && Number(emp.stageScope) !== Number(stageIdx)) return false;
      return true;
    }
    function getAllowedEmployees(projectId, stageIdx) {
      return getEmployees().filter((emp) => employeeHasAccess(emp, projectId, stageIdx));
    }

    function resolveConnectorCredentials(provider, preferredAccountId = '') {
      if (PROVIDERS.includes(provider)) {
        const key = aiState[providerKeyKey(provider)] || '';
        if (key) return { key, target: '', source: 'settings' };
      }
      if (COMM_CHANNELS.includes(provider)) {
        const cfg = commState[provider] || {};
        if (cfg.enabled && cfg.key) return { key: cfg.key, target: cfg.channel || '', source: 'settings' };
      }
      const accounts = getAccountsByProvider(provider);
      if (!accounts.length) return null;
      const preferred = accounts.find((a) => a.id === preferredAccountId);
      const account = preferred || accounts[0];
      return { key: account.token, target: account.target, source: 'account', accountId: account.id, account };
    }

    async function sendTaskMessageByConnector(provider, credentials, payload, overrideTarget = '') {
      const key = String(credentials?.key || '').trim();
      const target = String(overrideTarget || credentials?.target || '').trim();
      const text = String(payload?.text || '').trim();
      if (!text) throw new Error('Message text missing');
      if (provider === 'telegram') {
        if (!key) throw new Error('Telegram bot token missing');
        if (!target) throw new Error('Telegram chat id missing');
        const endpoint = `https://api.telegram.org/bot${key}/sendMessage`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: target, text })
        });
        if (!res.ok) throw new Error(`Telegram send failed (${res.status})`);
        return;
      }
      if (provider === 'discord') {
        if (String(target).startsWith('https://')) {
          const res = await fetch(target, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: text })
          });
          if (!res.ok) throw new Error(`Discord webhook failed (${res.status})`);
          return;
        }
        if (!key) throw new Error('Discord bot token missing');
        if (!target) throw new Error('Discord channel id missing');
        const endpoint = `https://discord.com/api/v10/channels/${encodeURIComponent(target)}/messages`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bot ${key}`
          },
          body: JSON.stringify({ content: text })
        });
        if (!res.ok) throw new Error(`Discord send failed (${res.status})`);
        return;
      }
      if (provider === 'whatsapp') {
        if (String(target).startsWith('https://')) {
          const res = await fetch(target, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, text })
          });
          if (!res.ok) throw new Error(`WhatsApp webhook failed (${res.status})`);
          return;
        }
        throw new Error('WhatsApp direct send requires provider-specific endpoint. Use webhook target.');
      }
      if (provider === 'slack') {
        if (String(target).startsWith('https://')) {
          const res = await fetch(target, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text })
          });
          if (!res.ok) throw new Error(`Slack webhook failed (${res.status})`);
          return;
        }
        if (!key) throw new Error('Slack token missing');
        if (!target) throw new Error('Slack channel missing');
        const res = await fetch('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${key}`
          },
          body: JSON.stringify({ channel: target, text })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.ok !== true) throw new Error(`Slack send failed (${res.status})`);
        return;
      }
      if (provider === 'messenger') {
        if (String(target).startsWith('https://')) {
          const res = await fetch(target, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, text })
          });
          if (!res.ok) throw new Error(`Messenger webhook failed (${res.status})`);
          return;
        }
        throw new Error('Messenger direct send not configured. Use webhook target.');
      }
      if (String(target).startsWith('https://')) {
        const headers = { 'Content-Type': 'application/json' };
        if (key) headers.Authorization = `Bearer ${key}`;
        const res = await fetch(target, {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...payload, text })
        });
        if (!res.ok) throw new Error(`Webhook send failed (${res.status})`);
        return;
      }
      if (!key) throw new Error('API token/key missing');
      throw new Error(`Connector ${provider} send method not configured`);
    }

    async function sendWorkToEmployee(emp, project, stage, message) {
      const payload = {
        type: 'work_task',
        projectId: project.id,
        projectName: project.name,
        stageTitle: stage.title,
        role: emp.role,
        note: message
      };
      const text = `WORK TASK\nProject: ${project.name}\nTask: ${stage.title}\nRole: ${emp.role}\n\n${message}`;
      const connector = emp.connector || 'manual';
      if (connector === 'manual') return { ok: true, info: 'Manual mode: no external API send' };
      if (PROVIDERS.includes(connector)) {
        const askMap = { openai: askOpenAI, gemini: askGemini, deepseek: askDeepSeek, openrouter: askOpenRouter };
        const askFn = askMap[connector];
        if (!askFn) throw new Error(`AI connector ${connector} is not supported`);
        const prompt = `You are employee "${emp.name}" (${emp.role}).\nWork task from manager:\n${text}\n\nReturn your improved result only, in clear actionable format.`;
        const generatedText = await askFn(prompt, true);
        return { ok: true, info: `AI response generated via ${connector}`, generatedText };
      }
      const key = emp.apiKey || '';
      const target = emp.apiEndpoint || emp.handle || '';
      if (key || target) {
        await sendTaskMessageByConnector(connector, { key, target }, { ...payload, text }, target);
        return { ok: true, info: 'Sent via employee API' };
      }
      const fallback = resolveConnectorCredentials(connector);
      if (!fallback) throw new Error(`No API token found for ${connector}. Add token in Settings.`);
      await sendTaskMessageByConnector(connector, fallback, { ...payload, text }, emp.handle || fallback.target || '');
      return { ok: true, info: `Sent via ${fallback.source}` };
    }

    function openSendEmployeeModal(projectId, stageIdx) {
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === projectId);
      const stage = project?.stages?.[stageIdx];
      if (!project || !stage) return;
      const candidates = getAllowedEmployees(projectId, stageIdx);
      sendEmployeeContext = { projectId, stageIdx };
      selectedSendEmployeeId = null;
      byId('send-employee-title').textContent = `Send Task: ${stage.title}`;
      byId('send-employee-message').value = stage.note || '';
      const wrap = byId('send-employee-list');
      wrap.innerHTML = '';
      if (!candidates.length) {
        wrap.innerHTML = '<div class="muted">No employee has access to this task.</div>';
        byId('send-employee-status').textContent = 'Add employee role/access first.';
        showModal(byId('send-employee-modal'));
        return;
      }
      candidates.forEach((emp) => {
        const div = document.createElement('div');
        div.className = 'employee-send-item';
        const ready = isConnectorReady(emp.connector) || !!emp.apiKey;
        div.innerHTML = `
          <div class="between">
            <strong>${escapeHtml(emp.name)}</strong>
            <span class="pill">${escapeHtml(emp.permission === 'suggest' ? 'Suggest' : 'Read')}</span>
          </div>
          <div class="meta">ID: ${escapeHtml(emp.id)}</div>
          <div class="meta">Role: ${escapeHtml(emp.role)}</div>
          <div class="meta">Connector: ${escapeHtml(emp.connector || 'manual')} ${ready ? '(Ready)' : '(Setup needed)'}</div>
          <button class="secondary" data-send-emp-id="${emp.id}" type="button">Select</button>
        `;
        wrap.appendChild(div);
      });
      wrap.querySelectorAll('[data-send-emp-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedSendEmployeeId = btn.dataset.sendEmpId;
          wrap.querySelectorAll('.employee-send-item').forEach((el) => el.classList.remove('selected'));
          btn.closest('.employee-send-item').classList.add('selected');
          const emp = candidates.find((e) => e.id === selectedSendEmployeeId);
          byId('send-employee-status').textContent = emp ? `Selected: ${emp.name} (${emp.role})` : 'Select one employee';
        });
      });
      byId('send-employee-status').textContent = 'Select one employee';
      showModal(byId('send-employee-modal'));
    }

    function closeSendEmployeeModal() {
      sendEmployeeContext = null;
      selectedSendEmployeeId = null;
      hideModal(byId('send-employee-modal'));
    }

    async function submitSendEmployeeTask() {
      if (!sendEmployeeContext) return;
      const message = byId('send-employee-message').value.trim();
      if (!message) { popup('Write task message first'); return; }
      if (!selectedSendEmployeeId) { popup('Select employee first'); return; }
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === sendEmployeeContext.projectId);
      const stage = project?.stages?.[sendEmployeeContext.stageIdx];
      if (!project || !stage) { popup('Task not found'); return; }
      const emp = getEmployees().find((item) => item.id === selectedSendEmployeeId);
      if (!emp) { popup('Employee not found'); return; }
      let result = { ok: true, info: 'Task sent' };
      try {
        result = await sendWorkToEmployee(emp, project, stage, message);
      } catch (err) {
        popup(err?.message || 'Send failed');
        return;
      }
      stage.submissions = Array.isArray(stage.submissions) ? stage.submissions : [];
      stage.submissions.push({
        id: uuid(),
        employeeId: emp.id,
        employeeName: emp.name,
        employeeRole: emp.role,
        connector: emp.connector,
        permission: emp.permission,
        text: result.generatedText || `Task sent to ${emp.name}:\n${message}`,
        status: 'pending',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        decision: result.generatedText ? 'ai-generated' : 'sent'
      });
      store.set(LS_KEYS.projects, projects);
      popup(result.info || 'Task sent to employee');
      closeSendEmployeeModal();
      if (activeProjectId === project.id) openProjectView(project.id);
    }

    function getAvailableChatProviders(slotId) {
      const selectedElsewhere = new Set();
      CHAT_SLOT_IDS.forEach((id) => {
        if (id === slotId) return;
        const provider = chatState?.slots?.[id]?.provider;
        if (provider) selectedElsewhere.add(provider);
      });
      const current = chatState?.slots?.[slotId]?.provider || '';
      return CHAT_CHANNELS.filter((name) => !selectedElsewhere.has(name) || name === current);
    }
    function isChatSlotConfigured(slotId) {
      const slot = chatState?.slots?.[slotId];
      return !!(slot?.provider && slot?.accountId);
    }
    function renderChatPanel(slotId) {
      const panel = byId(`chat-panel-${slotId}`);
      const slot = chatState.slots[slotId];
      const providers = getAvailableChatProviders(slotId);
      const providerOptions = ['<option value="">Select app</option>']
        .concat(providers.map((name) => `<option value="${name}">${name[0].toUpperCase() + name.slice(1)}</option>`)).join('');
      const accountOptions = ['<option value="">Select account</option>']
        .concat(getAccountsByProvider(slot.provider || '').map((acc) => {
          const inUsed = getInUsedAccountIds().has(acc.id) ? ' (In Used)' : '';
          return `<option value="${acc.id}">${escapeHtml(acc.name || 'Unnamed')}${inUsed}</option>`;
        })).join('');
      panel.innerHTML = `
        <div class="grid-2">
          <div>
            <label>App</label>
            <select id="chat-provider-${slotId}">${providerOptions}</select>
          </div>
          <div>
            <label>Account</label>
            <select id="chat-account-${slotId}">${accountOptions}</select>
          </div>
        </div>
        <div id="chat-meta-${slotId}" class="muted"></div>
        <div class="assist-row">
          <input id="chat-message-${slotId}" placeholder="Write communication message..." />
          <button id="chat-send-${slotId}" type="button">Send</button>
        </div>
        <div id="chat-log-${slotId}" class="chat-log"></div>
      `;
      byId(`chat-provider-${slotId}`).value = slot.provider || '';
      byId(`chat-account-${slotId}`).value = slot.accountId || '';
      updateChatMeta(slotId);
      renderChatLog(slotId);
      bindChatPanelEvents(slotId);
    }
    function updateChatMeta(slotId) {
      const slot = chatState.slots[slotId];
      const meta = byId(`chat-meta-${slotId}`);
      if (!slot.provider) {
        meta.textContent = 'Select app first.';
        return;
      }
      const accounts = getAccountsByProvider(slot.provider);
      if (!accounts.length) {
        meta.textContent = `No ${slot.provider} token found. Add API account in Settings.`;
        return;
      }
      const account = accounts.find((a) => a.id === slot.accountId);
      if (!account) {
        meta.textContent = `Choose one ${slot.provider} account.`;
        return;
      }
      const inUsed = getInUsedAccountIds().has(account.id) ? 'In Used' : 'Ready';
      meta.textContent = `Using: ${account.name || 'Unnamed'} | ${inUsed}`;
    }
    function renderChatLog(slotId) {
      const slot = chatState.slots[slotId];
      const wrap = byId(`chat-log-${slotId}`);
      wrap.innerHTML = '';
      const logs = Array.isArray(slot.log) ? slot.log.slice().reverse() : [];
      if (!logs.length) {
        wrap.innerHTML = '<div class="muted">No communication yet.</div>';
        return;
      }
      logs.forEach((item) => {
        const div = document.createElement('div');
        div.className = 'chat-log-item';
        div.innerHTML = `<div class="meta">${new Date(item.time).toLocaleString()} | ${escapeHtml(item.provider || '-')}</div><div>${escapeHtml(item.text || '')}</div>`;
        wrap.appendChild(div);
      });
    }
    function openApiAccountPick(provider, slotId) {
      const accounts = getAccountsByProvider(provider);
      if (!accounts.length) return Promise.resolve('');
      if (accounts.length === 1) return Promise.resolve(accounts[0].id);
      return new Promise((resolve) => {
        apiPickResolver = resolve;
        byId('api-account-pick-title').textContent = `Select ${provider} account for Chat_${slotId}`;
        const wrap = byId('api-account-pick-list');
        const used = getInUsedAccountIds();
        wrap.innerHTML = '';
        accounts.forEach((acc) => {
          const btn = document.createElement('button');
          btn.className = 'secondary';
          btn.type = 'button';
          btn.textContent = `${acc.name || 'Unnamed'}${used.has(acc.id) ? ' (In Used)' : ''}`;
          btn.addEventListener('click', () => {
            hideModal(byId('api-account-pick-modal'));
            const cb = apiPickResolver;
            apiPickResolver = null;
            if (cb) cb(acc.id);
          });
          wrap.appendChild(btn);
        });
        showModal(byId('api-account-pick-modal'));
      });
    }
    function closeApiAccountPickModal() {
      hideModal(byId('api-account-pick-modal'));
      const cb = apiPickResolver;
      apiPickResolver = null;
      if (cb) cb('');
    }
    function bindChatPanelEvents(slotId) {
      byId(`chat-provider-${slotId}`).addEventListener('change', async () => {
        const provider = byId(`chat-provider-${slotId}`).value;
        chatState.slots[slotId].provider = provider;
        chatState.slots[slotId].accountId = '';
        persistChatState(chatState);
        if (!provider) {
          renderAllChatPanels();
          return;
        }
        const accounts = getAccountsByProvider(provider);
        if (!accounts.length) {
          popup(`No ${provider} token/API found. Go to Settings > API Accounts Manager and add one.`);
          renderAllChatPanels();
          return;
        }
        const pick = await openApiAccountPick(provider, slotId);
        if (pick) {
          chatState.slots[slotId].accountId = pick;
          persistChatState(chatState);
        }
        renderAllChatPanels();
        renderApiAccounts();
        const nextSlot = CHAT_SLOT_IDS.find((id) => !isChatSlotConfigured(id));
        if (nextSlot && nextSlot !== slotId) {
          activateChatTab(nextSlot);
          popup(`Now setup Chat_${nextSlot}`);
        }
      });
      byId(`chat-account-${slotId}`).addEventListener('change', () => {
        chatState.slots[slotId].accountId = byId(`chat-account-${slotId}`).value;
        persistChatState(chatState);
        updateChatMeta(slotId);
        renderApiAccounts();
        const nextSlot = CHAT_SLOT_IDS.find((id) => !isChatSlotConfigured(id));
        if (nextSlot && nextSlot !== slotId) activateChatTab(nextSlot);
      });
      byId(`chat-send-${slotId}`).addEventListener('click', async () => {
        const slot = chatState.slots[slotId];
        const text = byId(`chat-message-${slotId}`).value.trim();
        if (!text) { popup('Write message first'); return; }
        if (!slot.provider) { popup('Select app first'); return; }
        const account = getApiAccounts().find((a) => a.id === slot.accountId);
        if (!account) {
          popup('Select account first. If missing, add API account in Settings.');
          return;
        }
        try {
          await sendTaskMessageByConnector(slot.provider, { key: account.token, target: account.target }, { text, type: 'communication' }, account.target);
        } catch (err) {
          popup(`${slot.provider} send failed: ${err?.message || 'Unknown error'}`);
          return;
        }
        slot.log.push({ id: uuid(), time: Date.now(), provider: slot.provider, accountName: account.name, text });
        slot.log = slot.log.slice(-120);
        persistChatState(chatState);
        byId(`chat-message-${slotId}`).value = '';
        renderChatLog(slotId);
        updateChatMeta(slotId);
        renderApiAccounts();
        popup(`Sent via ${slot.provider}`);
      });
      byId(`chat-message-${slotId}`).addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          byId(`chat-send-${slotId}`).click();
        }
      });
    }
    function renderAllChatPanels() {
      CHAT_SLOT_IDS.forEach((slotId) => renderChatPanel(slotId));
    }
    function activateChatTab(slotId) {
      document.querySelectorAll('#chat-tabs button[data-chat-tab]').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.chatTab) === slotId);
      });
      CHAT_SLOT_IDS.forEach((id) => {
        byId(`chat-panel-${id}`).classList.toggle('active', id === slotId);
      });
    }
    function openChatModal() {
      renderAllChatPanels();
      activateChatTab(1);
      showModal(byId('chat-modal'));
      const firstMissing = CHAT_SLOT_IDS.find((slotId) => !isChatSlotConfigured(slotId));
      if (firstMissing) {
        popup(`Setup Chat_${firstMissing}: choose one app and account`);
      }
    }
    function closeChatModal() {
      hideModal(byId('chat-modal'));
    }

    function getStageDailyMinutes(stage) {
      return Math.max(1, Number(stage?.dailyMinutes || 60));
    }

    function getStageDaySpent(stage, dateKey) {
      const val = Number(stage?.dailyProgress?.[dateKey]?.spentSec || 0);
      return Number.isFinite(val) ? Math.max(0, val) : 0;
    }

    function getStageTimerSnapshot(projectId, stageIdx, stage, dateKey = getDhakaDateKey()) {
      const requiredSec = getStageDailyMinutes(stage) * 60;
      const storedSpent = getStageDaySpent(stage, dateKey);
      const isRunning = !!activeProjectTimer && activeProjectTimer.projectId === projectId && activeProjectTimer.stageIdx === stageIdx;
      let liveSpent = storedSpent;
      if (isRunning) {
        const elapsed = Math.max(0, Math.floor((Date.now() - activeProjectTimer.startedAt) / 1000));
        liveSpent = Math.max(storedSpent, activeProjectTimer.baseSpentSec + elapsed);
      }
      const clampedSpent = Math.min(requiredSec, liveSpent);
      const remainingSec = Math.max(0, requiredSec - clampedSpent);
      let actionLabel = 'Start';
      if (isRunning) actionLabel = 'Pause';
      else if (clampedSpent >= requiredSec) actionLabel = 'Completed';
      else if (clampedSpent > 0) actionLabel = 'Resume';
      return { requiredSec, spentSec: clampedSpent, remainingSec, isRunning, actionLabel, dateKey };
    }

    function persistActiveProjectTimer(nextState) {
      activeProjectTimer = normalizeStageTimerState(nextState);
      if (activeProjectTimer) store.set(LS_KEYS.stageTimer, activeProjectTimer);
      else localStorage.removeItem(LS_KEYS.stageTimer);
    }

    function clearProjectTimerRuntime() {
      if (projectTimerInterval) clearInterval(projectTimerInterval);
      projectTimerInterval = null;
      persistActiveProjectTimer(null);
    }

    function persistStageSpent(projectId, stageIdx, dateKey, spentSec, requiredSec) {
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === projectId);
      if (!project || !project.stages?.[stageIdx]) return null;
      const stage = project.stages[stageIdx];
      stage.dailyProgress = stage.dailyProgress || {};
      stage.dailyProgress[dateKey] = {
        spentSec: Math.max(0, Math.floor(spentSec)),
        requiredSec,
        updatedAt: Date.now(),
        completed: spentSec >= requiredSec,
        completedAt: spentSec >= requiredSec ? Date.now() : null
      };
      store.set(LS_KEYS.projects, projects);
      return project;
    }

    function stopActiveProjectTimer(showPopupMessage = false) {
      if (!activeProjectTimer) return;
      const running = activeProjectTimer;
      const elapsed = Math.max(0, Math.floor((Date.now() - running.startedAt) / 1000));
      const spentNow = Math.max(0, running.baseSpentSec + elapsed);
      const capped = Math.min(running.requiredSec, spentNow);
      const project = persistStageSpent(running.projectId, running.stageIdx, running.dateKey, capped, running.requiredSec);
      if (project && capped >= running.requiredSec) {
        markMainCalendarDay(running.dateKey, 'yes');
        markProjectCalendarDay(running.projectId, running.dateKey, 'yes');
      }
      clearProjectTimerRuntime();
      if (project && activeProjectId === project.id) renderStages(project);
      if (showPopupMessage) popup(capped >= running.requiredSec ? 'Task timer completed.' : 'Task timer paused.');
    }

    function completeActiveProjectTimer() {
      if (!activeProjectTimer) return;
      const running = activeProjectTimer;
      persistStageSpent(running.projectId, running.stageIdx, running.dateKey, running.requiredSec, running.requiredSec);
      markMainCalendarDay(running.dateKey, 'yes');
      markProjectCalendarDay(running.projectId, running.dateKey, 'yes');
      playNaturalAlarm(clockState.sound, false).catch(() => {});
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === running.projectId) || null;
      clearProjectTimerRuntime();
      if (project && activeProjectId === project.id) renderStages(project);
      renderProjects();
      popup('Task timer completed. Today marked Yes.');
    }

    function tickProjectTimer() {
      if (!activeProjectTimer) {
        if (projectTimerInterval) clearInterval(projectTimerInterval);
        projectTimerInterval = null;
        return;
      }
      const elapsed = Math.max(0, Math.floor((Date.now() - activeProjectTimer.startedAt) / 1000));
      const liveSpent = activeProjectTimer.baseSpentSec + elapsed;
      if (liveSpent >= activeProjectTimer.requiredSec) {
        completeActiveProjectTimer();
        return;
      }
      if (activeProjectId === activeProjectTimer.projectId) {
        const projects = store.get(LS_KEYS.projects, []);
        const project = projects.find((p) => p.id === activeProjectTimer.projectId);
        if (project) renderStages(project);
      }
    }

    function ensureProjectTimerInterval() {
      if (projectTimerInterval) clearInterval(projectTimerInterval);
      projectTimerInterval = setInterval(tickProjectTimer, 1000);
    }

    function initStageTimerRuntime() {
      persistActiveProjectTimer(store.get(LS_KEYS.stageTimer, STAGE_TIMER_DEFAULT));
      if (!activeProjectTimer) return;
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === activeProjectTimer.projectId);
      if (!project || !project.stages?.[activeProjectTimer.stageIdx]) {
        clearProjectTimerRuntime();
        return;
      }
      const elapsed = Math.max(0, Math.floor((Date.now() - activeProjectTimer.startedAt) / 1000));
      if (activeProjectTimer.baseSpentSec + elapsed >= activeProjectTimer.requiredSec) {
        completeActiveProjectTimer();
        return;
      }
      ensureProjectTimerInterval();
    }

    function startStageTimer(projectId, stageIdx) {
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === projectId);
      const stage = project?.stages?.[stageIdx];
      if (!project || !stage) return;
      const dateKey = getDhakaDateKey();
      const snapshot = getStageTimerSnapshot(projectId, stageIdx, stage, dateKey);
      if (snapshot.spentSec >= snapshot.requiredSec) {
        popup('Today target already completed. Reset to run again.');
        return;
      }
      if (activeProjectTimer && (activeProjectTimer.projectId !== projectId || activeProjectTimer.stageIdx !== stageIdx)) {
        stopActiveProjectTimer(false);
      }
      activeProjectTimer = {
        projectId,
        stageIdx,
        dateKey,
        requiredSec: snapshot.requiredSec,
        baseSpentSec: snapshot.spentSec,
        startedAt: Date.now()
      };
      persistActiveProjectTimer(activeProjectTimer);
      ensureProjectTimerInterval();
      if (activeProjectId === projectId) renderStages(project);
      popup(snapshot.spentSec > 0 ? 'Task timer resumed.' : 'Task timer started.');
    }

    function resetStageToday(projectId, stageIdx) {
      if (activeProjectTimer && activeProjectTimer.projectId === projectId && activeProjectTimer.stageIdx === stageIdx) {
        clearProjectTimerRuntime();
      }
      const dateKey = getDhakaDateKey();
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === projectId);
      const stage = project?.stages?.[stageIdx];
      if (!project || !stage) return;
      stage.dailyProgress = stage.dailyProgress || {};
      delete stage.dailyProgress[dateKey];
      store.set(LS_KEYS.projects, projects);
      if (activeProjectId === projectId) renderStages(project);
      popup('Today task timer reset.');
    }

    // Projects
    const projectModal = byId('project-modal');
    const projectView = byId('project-view');
    const durationPresets = { long: [30, 60, 90], short: [6, 14, 29] };
    byId('new-project').addEventListener('click', () => openProjectModal());
    byId('close-project-modal').addEventListener('click', () => hideModal(projectModal));

    function setupDurationOptions(type, selectedValue = null) {
      const durationSelect = byId('proj-duration');
      const presets = durationPresets[type] || [];
      durationSelect.innerHTML = presets.map(v => `<option value="${v}">${v} days</option>`).join('') + '<option value="custom">Custom</option>';
      if (selectedValue && presets.includes(Number(selectedValue))) durationSelect.value = String(selectedValue);
      else if (selectedValue && !presets.includes(Number(selectedValue))) {
        durationSelect.value = 'custom';
        byId('proj-duration-custom').value = selectedValue;
      } else durationSelect.value = String(presets[0]);
      toggleCustomDuration();
      updateEndDateFromDuration();
    }

    function toggleCustomDuration() {
      const custom = byId('proj-duration-custom');
      if (byId('proj-duration').value === 'custom') custom.classList.remove('hidden');
      else custom.classList.add('hidden');
    }

    function getDurationDays() {
      const selected = byId('proj-duration').value;
      if (selected === 'custom') return Math.max(1, Number(byId('proj-duration-custom').value || 1));
      return Math.max(1, Number(selected || 1));
    }

    function updateEndDateFromDuration() {
      const start = byId('proj-start').value;
      if (!start) return;
      const days = getDurationDays();
      const end = new Date(start);
      end.setDate(end.getDate() + days - 1);
      byId('proj-end').valueAsDate = end;
    }

    byId('proj-type').addEventListener('change', () => setupDurationOptions(byId('proj-type').value));
    byId('proj-duration').addEventListener('change', () => { toggleCustomDuration(); updateEndDateFromDuration(); });
    byId('proj-duration-custom').addEventListener('input', updateEndDateFromDuration);
    byId('proj-start').addEventListener('change', updateEndDateFromDuration);

    function emptyStages(defaults=[]) {
      const list = byId('stage-list');
      list.innerHTML = '';
      defaults.forEach(addStageRow);
      if (!defaults.length) addStageRow({ title: 'Idea & Script', days: 3, dailyMinutes: 90 });
    }

    function addStageRow(data={title:'', days:1, dailyMinutes:60}) {
      const row = document.createElement('div');
      row.className = 'stage-row';
      row.innerHTML = `
        <input class="stage-title" placeholder="Stage title" value="${data.title||''}">
        <input class="stage-days" type="number" min="1" value="${data.days||1}">
        <input class="stage-minutes" type="number" min="1" value="${data.dailyMinutes||60}" title="Daily required minutes" placeholder="Daily min">
        <button class="secondary remove-stage">&times;</button>
      `;
      row.querySelector('.remove-stage').onclick = () => row.remove();
      byId('stage-list').appendChild(row);
    }
    byId('add-stage').addEventListener('click', () => addStageRow());
    byId('template-long').addEventListener('click', () => {
      emptyStages([
        { title: 'Idea + Script Writing', days: 3, dailyMinutes: 120 },
        { title: 'Research', days: 2, dailyMinutes: 90 },
        { title: 'Voice Record', days: 5, dailyMinutes: 70 },
        { title: 'Edit & Motion', days: 10, dailyMinutes: 150 },
        { title: 'Review & Fix', days: 5, dailyMinutes: 90 },
        { title: 'Publish & Promo', days: 5, dailyMinutes: 45 }
      ]);
      byId('proj-type').value = 'long';
      setupDurationOptions('long', 30);
    });
    byId('template-short').addEventListener('click', () => {
      emptyStages([
        { title: 'Idea + Script', days: 2, dailyMinutes: 45 },
        { title: 'Shoot / Record', days: 2, dailyMinutes: 60 },
        { title: 'Edit & Post', days: 2, dailyMinutes: 75 }
      ]);
      byId('proj-type').value = 'short';
      setupDurationOptions('short', 6);
    });

    function openProjectModal(project=null) {
      showModal(projectModal);
      byId('project-modal-title').textContent = project ? 'Edit Project' : 'New Project';
      if (project) {
        byId('proj-name').value = project.name;
        byId('proj-type').value = project.type;
        setupDurationOptions(project.type, project.durationDays || 1);
        byId('proj-start').value = project.startDate;
        byId('proj-end').value = project.endDate;
        emptyStages(project.stages);
        byId('save-project').onclick = () => requirePassword('Confirm to save changes', () => saveProject(project.id));
      } else {
        byId('proj-name').value = '';
        byId('proj-type').value = 'long';
        byId('proj-start').valueAsDate = new Date();
        setupDurationOptions('long', 30);
        emptyStages();
        byId('save-project').onclick = () => saveProject();
      }
    }

    function collectStages(existingStages = []) {
      return Array.from(document.querySelectorAll('#stage-list .stage-row')).map((row, idx) => {
        const prev = existingStages[idx] || {};
        return {
          title: row.querySelector('.stage-title').value || 'Stage',
          days: Math.max(1, Number(row.querySelector('.stage-days').value || 1)),
          dailyMinutes: Math.max(1, Number(row.querySelector('.stage-minutes').value || prev.dailyMinutes || 60)),
          done: prev.done === true,
          note: prev.note || '',
          attachments: Array.isArray(prev.attachments) ? prev.attachments : [],
          dailyProgress: prev.dailyProgress && typeof prev.dailyProgress === 'object' ? prev.dailyProgress : {},
          submissions: Array.isArray(prev.submissions) ? prev.submissions : []
        };
      });
    }

    function saveProject(editId=null) {
      const name = byId('proj-name').value || 'Untitled Project';
      const type = byId('proj-type').value;
      const durationDays = getDurationDays();
      const startDate = byId('proj-start').value;
      const endDate = byId('proj-end').value;
      let projects = store.get(LS_KEYS.projects, []);
      const existingProject = editId ? projects.find(p => p.id === editId) : null;
      const stages = collectStages(existingProject?.stages || []);
      if (editId) {
        projects = projects.map(p => p.id === editId ? { ...p, name, type, durationDays, startDate, endDate, stages } : p);
        store.set(LS_KEYS.projects, projects);
        popup('Updated');
        hideModal(projectModal);
        renderProjects();
        openProjectView(editId);
        return;
      }
      const id = uuid();
      const maxNumber = projects.reduce((mx, p) => Math.max(mx, Number(p.number || 0)), 0);
      const number = maxNumber + 1;
      const project = { id, number, name, type, durationDays, startDate, endDate, stages, calendar: {}, logs: [], createdAt: Date.now() };
      projects.push(project);
      store.set(LS_KEYS.projects, projects);
      downloadProjectHTML(project);
      hideModal(projectModal);
      renderProjects();
    }

    function renderProjects() {
      const container = byId('projects');
      const projects = store.get(LS_KEYS.projects, []);
      const trashCount = store.get(LS_KEYS.trash, []).length;
      byId('open-trash').textContent = `Trash (${trashCount})`;
      byId('projects-empty').style.display = projects.length ? 'none' : 'block';
      container.innerHTML = '';
      projects.forEach(p => {
        const card = document.createElement('div');
        card.className = 'project-card';
        card.innerHTML = `
          <div class="between">
            <h4 contenteditable="true" class="proj-name" data-id="${p.id}">${p.name}</h4>
            <span class="badge">Pro${p.number}</span>
          </div>
          <div class="muted">${formatDate(p.startDate)} &rarr; ${formatDate(p.endDate)}</div>
          <div class="chip-row">
            <span class="chip">${p.type === 'long' ? 'Long' : 'Short'}</span>
            <span class="chip">${p.stages.length} stages</span>
            <span class="chip">${getProjectProgress(p)}% done</span>
          </div>
          <div class="pill">Tap to open (locked)</div>
        `;
        card.querySelector('.proj-name').addEventListener('blur', (e) => renameProject(p.id, e.target.textContent));
        card.addEventListener('click', () => lockAndOpen(p.id));
        container.appendChild(card);
      });
      const selectedProject = byId('emp-project-access')?.value || 'all';
      renderEmployeeProjectOptions(selectedProject);
      renderEmployeeLists();
    }

    function renderTrash() {
      const wrap = byId('trash-list');
      const trash = store.get(LS_KEYS.trash, []);
      wrap.innerHTML = '';
      if (!trash.length) {
        wrap.innerHTML = '<div class="muted">Trash is empty.</div>';
        return;
      }
      trash.slice().reverse().forEach(item => {
        const div = document.createElement('div');
        div.className = 'trash-item';
        div.innerHTML = `
          <div class="between">
            <strong>${escapeHtml(item.name || 'Untitled Project')}</strong>
            <span class="badge">Pro${item.number || '-'}</span>
          </div>
          <div class="muted">${item.deletedAt ? new Date(item.deletedAt).toLocaleString() : 'Deleted'}</div>
          <div class="actions">
            <button class="secondary" data-restore-id="${item.id}">Restore</button>
            <button class="danger" data-purge-id="${item.id}">Delete Permanently</button>
          </div>
        `;
        wrap.appendChild(div);
      });

      wrap.querySelectorAll('[data-restore-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.restoreId;
          const trash = store.get(LS_KEYS.trash, []);
          const project = trash.find(p => p.id === id);
          if (!project) return;
          const active = store.get(LS_KEYS.projects, []);
          project.deletedAt = null;
          store.set(LS_KEYS.projects, [...active, project]);
          store.set(LS_KEYS.trash, trash.filter(p => p.id !== id));
          renderTrash();
          renderProjects();
          popup('Project restored');
        });
      });

      wrap.querySelectorAll('[data-purge-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.purgeId;
          requirePassword('Permanently delete from Trash', async () => {
            const trash = store.get(LS_KEYS.trash, []);
            const target = trash.find(p => p.id === id);
            if (target) {
              const fileIds = collectProjectStageFileIds(target);
              for (const fileId of fileIds) {
                try { await deleteTaskFileBlob(fileId); } catch {}
              }
            }
            store.set(LS_KEYS.trash, trash.filter(p => p.id !== id));
            renderTrash();
            renderProjects();
            popup('Deleted permanently');
          });
        });
      });
    }

    byId('open-trash').addEventListener('click', () => {
      renderTrash();
      showModal(byId('trash-modal'));
    });
    byId('close-trash').addEventListener('click', () => hideModal(byId('trash-modal')));

    function renameProject(id, name) {
      const projects = store.get(LS_KEYS.projects, []);
      const next = projects.map(p => p.id === id ? { ...p, name } : p);
      store.set(LS_KEYS.projects, next);
    }

    function lockAndOpen(id) {
      requirePassword('Unlock project', () => openProjectView(id));
    }

    function requirePassword(reason, onOk) {
      byId('password-reason').textContent = reason;
      showModal(byId('password-modal'));
      byId('password-check').style.display = 'block';
      byId('password-check').type = 'password';
      byId('password-check').placeholder = 'Enter password';
      byId('password-check').value = '';
      passwordCallback = (passOk) => {
        hideModal(byId('password-modal'));
        if (passOk) onOk();
      };
      byId('password-accept').onclick = () => {
        const val = byId('password-check').value;
        if (hash(val) === currentUser.password) passwordCallback(true); else popup('Wrong password');
      };
      byId('password-cancel').onclick = () => { hideModal(byId('password-modal')); };
    }
    byId('password-check').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        byId('password-accept').click();
      }
    });
    byId('day-status-modal').addEventListener('click', (e) => {
      if (e.target === byId('day-status-modal')) hideModal(byId('day-status-modal'));
    });

    function openProjectView(id) {
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find(p => p.id === id);
      if (!project) return;
      activeProjectId = id;
      byId('view-title').textContent = project.name;
      byId('view-range').textContent = `${formatDate(project.startDate)} to ${formatDate(project.endDate)}`;
      byId('view-type').textContent = project.type === 'long' ? 'Long video' : 'Short video';
      byId('view-progress').textContent = `${getProjectProgress(project)}% complete`;
      renderStages(project);
      renderProjectCalendar(project);
      renderLogs(project);
      showModal(projectView);
    }

    byId('close-project-view').addEventListener('click', () => hideModal(projectView));
    byId('edit-project').addEventListener('click', () => {
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find(p => p.id === activeProjectId);
      if (project) openProjectModal(project);
    });
    byId('export-project').addEventListener('click', () => {
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find(p => p.id === activeProjectId);
      if (project) downloadProjectHTML(project);
    });
    byId('delete-project').addEventListener('click', () => {
      const id = activeProjectId;
      if (!id) return;
      requirePassword('Move project to Trash', () => {
        if (activeProjectTimer && activeProjectTimer.projectId === id) stopActiveProjectTimer(false);
        const projects = store.get(LS_KEYS.projects, []);
        const target = projects.find(p => p.id === id);
        const next = projects.filter(p => p.id !== id);
        store.set(LS_KEYS.projects, next);
        if (target) {
          const trash = store.get(LS_KEYS.trash, []);
          store.set(LS_KEYS.trash, [...trash, { ...target, deletedAt: Date.now() }]);
        }
        hideModal(projectView);
        renderProjects();
        popup('Moved to Trash');
      });
    });

    function renderStages(project) {
      const wrap = byId('view-stages');
      wrap.innerHTML = '';
      project.stages.forEach((s, idx) => {
        const timer = getStageTimerSnapshot(project.id, idx, s);
        const card = document.createElement('div');
        card.className = 'stage-card';
        card.dataset.stageIdx = String(idx);
        const shortNote = s.note ? escapeHtml(s.note.slice(0, 120)) : 'No task note yet.';
        const attachCount = Array.isArray(s.attachments) ? s.attachments.length : 0;
        const subCount = Array.isArray(s.submissions) ? s.submissions.length : 0;
        card.innerHTML = `
          <div class="between"><strong>${s.title}</strong><span class="pill">${s.days} day(s)</span></div>
          <div class="stage-requirement">
            <span class="pill">Required / day: ${formatMinutesToHms(getStageDailyMinutes(s))}</span>
            <span class="pill timer-display-chip">Today: ${formatHms(timer.spentSec)} / ${formatHms(timer.requiredSec)}</span>
            <span class="pill timer-display-chip">Remaining: ${formatHms(timer.remainingSec)}</span>
            <span class="pill">${timer.isRunning ? 'Running' : 'Not running'}</span>
          </div>
          <label class="remember" style="margin-top:8px;">
            <input type="checkbox" ${s.done ? 'checked' : ''} data-idx="${idx}"> Mark done
          </label>
          <div class="stage-note-preview">${shortNote}</div>
          <div class="stage-actions">
            <span class="pill">${attachCount} file(s)</span>
            <span class="pill">${subCount} submission(s)</span>
            <button class="secondary stage-send-btn" data-idx="${idx}">Send To Employee</button>
            <button class="secondary stage-timer-btn" data-idx="${idx}">${timer.actionLabel}</button>
            <button class="secondary stage-reset-btn" data-idx="${idx}">Reset Today</button>
            <button class="secondary stage-note-btn" data-idx="${idx}">Task Note & Files</button>
          </div>
        `;
        const checkbox = card.querySelector('input[type="checkbox"]');
        const checkLabel = card.querySelector('label.remember');
        checkLabel.addEventListener('click', (e) => e.stopPropagation());
        checkbox.addEventListener('click', (e) => e.stopPropagation());
        checkbox.addEventListener('change', (e) => {
          const projects = store.get(LS_KEYS.projects, []);
          const target = projects.find(p => p.id === project.id);
          target.stages[idx].done = e.target.checked;
          store.set(LS_KEYS.projects, projects);
          byId('view-progress').textContent = `${getProjectProgress(target)}% complete`;
          renderProjects();
        });
        wrap.appendChild(card);
      });
    }
    byId('view-stages').addEventListener('click', (e) => {
      if (!activeProjectId) return;
      const timerBtn = e.target.closest('.stage-timer-btn');
      if (timerBtn) {
        e.stopPropagation();
        const idx = Number(timerBtn.dataset.idx);
        if (!Number.isFinite(idx)) return;
        const projects = store.get(LS_KEYS.projects, []);
        const project = projects.find((p) => p.id === activeProjectId);
        const stage = project?.stages?.[idx];
        if (!project || !stage) return;
        const snap = getStageTimerSnapshot(project.id, idx, stage);
        if (snap.isRunning) stopActiveProjectTimer(true);
        else if (snap.actionLabel === 'Completed') popup('Today target already completed.');
        else startStageTimer(project.id, idx);
        return;
      }
      const resetBtn = e.target.closest('.stage-reset-btn');
      if (resetBtn) {
        e.stopPropagation();
        const idx = Number(resetBtn.dataset.idx);
        if (Number.isFinite(idx)) resetStageToday(activeProjectId, idx);
        return;
      }
      const sendBtn = e.target.closest('.stage-send-btn');
      if (sendBtn) {
        e.stopPropagation();
        const idx = Number(sendBtn.dataset.idx);
        if (Number.isFinite(idx)) openSendEmployeeModal(activeProjectId, idx);
        return;
      }
      const noteBtn = e.target.closest('.stage-note-btn');
      if (noteBtn) {
        e.stopPropagation();
        const idx = Number(noteBtn.dataset.idx);
        if (Number.isFinite(idx)) openTaskNoteModal(activeProjectId, idx);
        return;
      }
      const card = e.target.closest('.stage-card');
      if (!card) return;
      const idx = Number(card.dataset.stageIdx);
      if (Number.isFinite(idx)) openTaskNoteModal(activeProjectId, idx);
    });

    function dateRange(start, end) {
      const res = [];
      if(!start || !end) return res;
      let d = new Date(start);
      const last = new Date(end);
      while (d <= last) {
        res.push(new Date(d));
        d.setDate(d.getDate()+1);
      }
      return res;
    }

    function renderProjectCalendar(project) {
      const strip = byId('project-calendar');
      strip.innerHTML = '';
      const dates = dateRange(project.startDate, project.endDate);
      byId('calendar-days-count').textContent = `${dates.length} days`;
      dates.forEach(date => {
        const key = date.toISOString().slice(0,10);
        const tag = document.createElement('div');
        tag.className = 'slot';
        if (project.calendar[key] === 'yes') tag.style.background = 'rgba(56,217,150,0.2)';
        if (project.calendar[key] === 'no') tag.style.background = 'rgba(255,107,107,0.2)';
        tag.textContent = date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        tag.title = key;
        tag.onclick = () => confirmStatus(key, project.id);
        strip.appendChild(tag);
      });
    }

    function getActiveStage() {
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find(p => p.id === activeStageProjectId);
      if (!project) return null;
      const stage = project.stages[activeStageIndex];
      if (!stage) return null;
      return { projects, project, stage };
    }

    async function renderTaskAttachments() {
      const wrap = byId('task-note-attachments');
      const found = getActiveStage();
      taskObjectUrls.forEach(url => URL.revokeObjectURL(url));
      taskObjectUrls = [];
      wrap.innerHTML = '';
      if (!found) { wrap.innerHTML = '<div class="muted">No task selected.</div>'; return; }
      const list = Array.isArray(found.stage.attachments) ? found.stage.attachments : [];
      if (!list.length) { wrap.innerHTML = '<div class="muted">No files yet.</div>'; return; }
      for (let idx = 0; idx < list.length; idx++) {
        const file = list[idx];
        const div = document.createElement('div');
        div.className = 'attach-item';
        const safeName = escapeHtml(file.name || `file-${idx + 1}`);
        let url = '';
        if (file.fileId) {
          try {
            const rec = await getTaskFileBlob(file.fileId);
            if (rec?.blob) {
              url = URL.createObjectURL(rec.blob);
              taskObjectUrls.push(url);
            }
          } catch {}
        } else if (file.data) {
          url = `data:${file.type || 'application/octet-stream'};base64,${file.data}`;
        }
        const fileNameHtml = url
          ? `<a href="${url}" download="${safeName}" target="_blank">${safeName}</a>`
          : `<span class="muted">${safeName} (missing file)</span>`;
        div.innerHTML = `${fileNameHtml}<button class="secondary" data-remove-idx="${idx}">Remove</button>`;
        wrap.appendChild(div);
      }
      wrap.querySelectorAll('button[data-remove-idx]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const foundNow = getActiveStage();
          if (!foundNow) return;
          const rm = Number(btn.dataset.removeIdx);
          const current = (foundNow.stage.attachments || [])[rm];
          if (current?.fileId) {
            try { await deleteTaskFileBlob(current.fileId); } catch {}
          }
          foundNow.stage.attachments = (foundNow.stage.attachments || []).filter((_, i) => i !== rm);
          try { store.set(LS_KEYS.projects, foundNow.projects); } catch { popup('Save failed'); return; }
          await renderTaskAttachments();
          openProjectView(activeStageProjectId);
        });
      });
    }

    function ensureStageSubmissions(stage) {
      if (!Array.isArray(stage.submissions)) stage.submissions = [];
      return stage.submissions;
    }
    function renderSubmissionEmployeeOptions() {
      const select = byId('submission-employee');
      const allowed = getAllowedEmployees(activeStageProjectId, activeStageIndex);
      select.innerHTML = '';
      if (!allowed.length) {
        select.innerHTML = '<option value="">No employee has access to this task</option>';
        byId('submission-access-note').textContent = 'Add employee with this project/task access first.';
        return;
      }
      allowed.forEach((emp) => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = `${emp.name} (${emp.type.toUpperCase()} | ${emp.permission === 'suggest' ? 'Suggest' : 'Read'})`;
        select.appendChild(option);
      });
      const selected = allowed.find((emp) => emp.id === select.value) || allowed[0];
      select.value = selected.id;
      const ready = isConnectorReady(selected.connector);
      byId('submission-access-note').textContent = `Role: ${selected.role} | Connector: ${selected.connector} ${ready ? '(Ready)' : '(Setup needed in Settings)'}`;
    }
    function renderSubmissionList() {
      const found = getActiveStage();
      const wrap = byId('submission-list');
      wrap.innerHTML = '';
      if (!found) {
        wrap.innerHTML = '<div class="muted">No task selected.</div>';
        return;
      }
      const list = ensureStageSubmissions(found.stage).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      if (!list.length) {
        wrap.innerHTML = '<div class="muted">No submission yet for this task.</div>';
        return;
      }
      list.forEach((item) => {
        const div = document.createElement('div');
        div.className = 'submission-item';
        const state = item.status || 'pending';
        div.innerHTML = `
          <div class="between">
            <strong>${escapeHtml(item.employeeName || 'Employee')}</strong>
            <span class="pill">${escapeHtml(state.toUpperCase())}</span>
          </div>
          <div class="meta">${escapeHtml(item.employeeRole || '-')} | ${escapeHtml(item.connector || 'manual')} | ${new Date(item.createdAt || Date.now()).toLocaleString()}</div>
          <div>${escapeHtml(item.text || '')}</div>
          <div class="actions">
            ${state === 'pending' ? `<button class="secondary" data-sub-accept="${item.id}">Review</button>` : ''}
            <button class="danger" data-sub-delete="${item.id}">Delete</button>
          </div>
        `;
        wrap.appendChild(div);
      });
      wrap.querySelectorAll('[data-sub-accept]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeSubmissionAction = { projectId: activeStageProjectId, stageIdx: activeStageIndex, submissionId: btn.dataset.subAccept };
          showModal(byId('submission-action-modal'));
        });
      });
      wrap.querySelectorAll('[data-sub-delete]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const foundNow = getActiveStage();
          if (!foundNow) return;
          foundNow.stage.submissions = ensureStageSubmissions(foundNow.stage).filter((item) => item.id !== btn.dataset.subDelete);
          store.set(LS_KEYS.projects, foundNow.projects);
          renderSubmissionList();
          openProjectView(activeStageProjectId);
          popup('Submission deleted');
        });
      });
    }
    async function generateSubmissionAIDraft() {
      const empId = byId('submission-employee').value;
      const emp = getEmployees().find((item) => item.id === empId);
      if (!emp) { popup('Select employee first'); return; }
      if (emp.type !== 'ai' || !PROVIDERS.includes(emp.connector)) {
        popup('Selected employee is not AI connector based');
        return;
      }
      aiState = normalizeAIState(store.get(LS_KEYS.ai, AI_DEFAULT));
      if (!isConnectorReady(emp.connector)) {
        popup(`Setup ${emp.connector} API in Settings first`);
        return;
      }
      const found = getActiveStage();
      if (!found) return;
      const prompt = `Task title: ${found.stage.title}\nRole: ${emp.role}\nPermission: ${emp.permission}\nCurrent task note:\n${found.stage.note || '(empty)'}\n\nGive a better revised version that can be submitted for review.`;
      const askMap = { openai: askOpenAI, gemini: askGemini, deepseek: askDeepSeek, openrouter: askOpenRouter };
      const btn = byId('submission-ai-generate');
      const prevText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Generating...';
      try {
        const text = await askMap[emp.connector](prompt, true);
        byId('submission-text').value = text;
        popup('AI draft generated');
      } catch (err) {
        popup(err?.message || 'AI draft failed');
      } finally {
        btn.disabled = false;
        btn.textContent = prevText;
      }
    }
    function submitEmployeeProposal() {
      const found = getActiveStage();
      if (!found) return;
      const empId = byId('submission-employee').value;
      const text = byId('submission-text').value.trim();
      if (!empId || !text) { popup('Select employee and write submission text'); return; }
      const emp = getEmployees().find((item) => item.id === empId);
      if (!emp) { popup('Employee not found'); return; }
      if (!employeeHasAccess(emp, activeStageProjectId, activeStageIndex)) {
        popup('Employee has no access to this task');
        return;
      }
      const list = ensureStageSubmissions(found.stage);
      list.push({
        id: uuid(),
        employeeId: emp.id,
        employeeName: emp.name,
        employeeRole: emp.role,
        connector: emp.connector,
        permission: emp.permission,
        text,
        status: 'pending',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        decision: null
      });
      store.set(LS_KEYS.projects, found.projects);
      byId('submission-text').value = '';
      renderSubmissionList();
      openProjectView(activeStageProjectId);
      popup('Submission added (pending review)');
    }
    function closeSubmissionActionModal() {
      activeSubmissionAction = null;
      hideModal(byId('submission-action-modal'));
    }
    function applySubmissionAction(action) {
      const ctx = activeSubmissionAction;
      if (!ctx) { closeSubmissionActionModal(); return; }
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === ctx.projectId);
      const stage = project?.stages?.[ctx.stageIdx];
      if (!project || !stage) { closeSubmissionActionModal(); return; }
      stage.submissions = ensureStageSubmissions(stage);
      const item = stage.submissions.find((sub) => sub.id === ctx.submissionId);
      if (!item) { closeSubmissionActionModal(); return; }
      if (action === 'pending') {
        closeSubmissionActionModal();
        popup('Kept pending');
        return;
      }
      if (action === 'delete') {
        stage.submissions = stage.submissions.filter((sub) => sub.id !== item.id);
        store.set(LS_KEYS.projects, projects);
        closeSubmissionActionModal();
        renderSubmissionList();
        openProjectView(ctx.projectId);
        popup('Submission deleted');
        return;
      }
      if (action === 'replace') {
        stage.note = item.text;
        item.status = 'accepted';
        item.decision = 'replace';
      }
      if (action === 'append') {
        const suffix = `\n\n[Employee Update: ${item.employeeName}]\n${item.text}`;
        stage.note = stage.note ? `${stage.note}${suffix}` : item.text;
        item.status = 'accepted';
        item.decision = 'append';
      }
      item.updatedAt = Date.now();
      item.decidedAt = Date.now();
      store.set(LS_KEYS.projects, projects);
      byId('task-note-text').value = stage.note || '';
      closeSubmissionActionModal();
      renderSubmissionList();
      openProjectView(ctx.projectId);
      popup(action === 'replace' ? 'Task note replaced from submission' : 'Submission appended to task note');
    }

    async function openTaskNoteModal(projectId, stageIdx) {
      activeStageProjectId = projectId;
      activeStageIndex = stageIdx;
      const found = getActiveStage();
      if (!found) return;
      byId('task-note-title').textContent = `Task: ${found.stage.title}`;
      byId('task-note-text').value = found.stage.note || '';
      byId('task-note-file').value = '';
      byId('submission-text').value = '';
      renderSubmissionEmployeeOptions();
      renderSubmissionList();
      await renderTaskAttachments();
      showModal(byId('task-note-modal'));
    }

    byId('close-task-note').addEventListener('click', () => hideModal(byId('task-note-modal')));
    byId('task-note-modal').addEventListener('click', (e) => {
      if (e.target === byId('task-note-modal')) hideModal(byId('task-note-modal'));
    });
    byId('submission-employee').addEventListener('change', () => {
      const emp = getEmployees().find((item) => item.id === byId('submission-employee').value);
      if (!emp) {
        byId('submission-access-note').textContent = 'No employee selected.';
        return;
      }
      const ready = isConnectorReady(emp.connector);
      byId('submission-access-note').textContent = `Role: ${emp.role} | Permission: ${emp.permission} | Connector: ${emp.connector} ${ready ? '(Ready)' : '(Setup needed)'}`;
    });
    byId('submission-add').addEventListener('click', submitEmployeeProposal);
    byId('submission-ai-generate').addEventListener('click', () => {
      generateSubmissionAIDraft().catch((err) => popup(err?.message || 'AI draft failed'));
    });
    byId('submission-action-close').addEventListener('click', closeSubmissionActionModal);
    byId('submission-action-modal').addEventListener('click', (e) => {
      if (e.target === byId('submission-action-modal')) closeSubmissionActionModal();
    });
    byId('submission-action-replace').addEventListener('click', () => applySubmissionAction('replace'));
    byId('submission-action-append').addEventListener('click', () => applySubmissionAction('append'));
    byId('submission-action-pending').addEventListener('click', () => applySubmissionAction('pending'));
    byId('submission-action-delete').addEventListener('click', () => applySubmissionAction('delete'));
    byId('save-task-note').addEventListener('click', async () => {
      const found = getActiveStage();
      if (!found) return;
      found.stage.note = byId('task-note-text').value.trim();
      const fileInput = byId('task-note-file');
      let newAttachmentId = null;
      let newAttachmentFileId = null;
      let saveMessage = 'Task note saved';
      if (fileInput.files[0]) {
        const file = fileInput.files[0];
        found.stage.attachments = Array.isArray(found.stage.attachments) ? found.stage.attachments : [];
        try {
          const meta = await saveTaskFileBlob(file);
          newAttachmentId = uuid();
          newAttachmentFileId = meta.id;
          found.stage.attachments.push({ id: newAttachmentId, name: meta.name, type: meta.type, size: meta.size, fileId: meta.id });
        } catch {
          try {
            const dataUrl = await fileToDataUrl(file);
            const payload = getDataUrlPayload(dataUrl);
            newAttachmentId = uuid();
            found.stage.attachments.push({ id: newAttachmentId, name: file.name, type: file.type, size: file.size, data: payload });
            saveMessage = 'Task note saved (file fallback mode)';
          } catch {
            saveMessage = 'File save failed, note saved';
          }
        }
      }
      let saved = false;
      try {
        store.set(LS_KEYS.projects, found.projects);
        saved = true;
      } catch {}
      if (!saved) {
        const migrated = await migrateProjectLegacyTaskFiles(found.project);
        if (migrated > 0) {
          try {
            store.set(LS_KEYS.projects, found.projects);
            saved = true;
          } catch {}
        }
      }
      if (!saved && newAttachmentId) {
        found.stage.attachments = (found.stage.attachments || []).filter(att => att.id !== newAttachmentId);
        if (newAttachmentFileId) {
          try { await deleteTaskFileBlob(newAttachmentFileId); } catch {}
        }
        try {
          store.set(LS_KEYS.projects, found.projects);
          saved = true;
          saveMessage = 'File was too large, note saved without file';
        } catch {}
      }
      if (!saved) {
        popup('Save failed: storage limit');
        return;
      }
      byId('task-note-file').value = '';
      await renderTaskAttachments();
      hideModal(byId('task-note-modal'));
      openProjectView(activeStageProjectId);
      popup(saveMessage);
    });

    function confirmStatus(dateKey, projId) {
      openDayStatus(dateKey, 'Project day status', (nextStatus) => {
        const projects = store.get(LS_KEYS.projects, []);
        const p = projects.find(p => p.id === projId);
        if (nextStatus) p.calendar[dateKey] = nextStatus;
        else delete p.calendar[dateKey];
        store.set(LS_KEYS.projects, projects);
        openProjectView(projId);
      });
    }

    // Logs
    byId('add-log').addEventListener('click', () => {
      const project = store.get(LS_KEYS.projects, []).find(p => p.id === activeProjectId);
      if (!project) return;
      byId('log-date').value = project.startDate;
      showModal(byId('log-modal'));
    });
    byId('close-log').addEventListener('click', () => hideModal(byId('log-modal')));
    byId('save-log').addEventListener('click', async () => {
      const date = byId('log-date').value;
      const notes = byId('log-notes').value;
      const fileInput = byId('log-file');
      let attachment = null;
      if (fileInput.files[0]) {
        const file = fileInput.files[0];
        const data = await file.arrayBuffer();
        const base64 = btoa(String.fromCharCode(...new Uint8Array(data)));
        attachment = { name: file.name, type: file.type, data: base64 };
      }
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find(p => p.id === activeProjectId);
      project.logs.push({ id: uuid(), date, notes, attachment });
      store.set(LS_KEYS.projects, projects);
      fileInput.value = '';
      byId('log-notes').value = '';
      hideModal(byId('log-modal'));
      renderLogs(project);
    });

    function renderLogs(project) {
      const list = byId('log-list');
      list.innerHTML = '';
      if (!project.logs.length) { list.innerHTML = '<div class="muted">No logs yet.</div>'; return; }
      project.logs.slice().reverse().forEach(log => {
        const div = document.createElement('div');
        div.className = 'log-item';
        const attach = log.attachment ? `<div class="pill">${log.attachment.name}</div>` : '';
        div.innerHTML = `<strong>${log.date}</strong><br>${log.notes || ''} ${attach}`;
        list.appendChild(div);
      });
    }

    // Settings
    byId('settings-btn').addEventListener('click', () => {
      bindAISettingsEvents();
      bindCommSettingsEvents();
      renderThemeSettings();
      renderAISettings();
      renderCommSettings();
      renderApiAccounts();
      showModal(byId('settings-modal'));
      const hasAnyKey = PROVIDERS.some((provider) => aiState[providerKeyKey(provider)]);
      if (!aiModelsSyncedOnce && hasAnyKey) syncProviderModelsFromAPI(false).catch(() => {});
    });
    byId('close-settings').addEventListener('click', () => hideModal(byId('settings-modal')));
    byId('save-pass').addEventListener('click', () => {
      const oldp = byId('old-pass').value;
      const newp = byId('new-pass').value;
      if (hash(oldp) !== currentUser.password) { popup('Old password mismatch'); return; }
      if (!newp) { popup('New password required'); return; }
      const users = store.get(LS_KEYS.users, []);
      const updated = users.map(u => u.username === currentUser.username ? { ...u, password: hash(newp) } : u);
      store.set(LS_KEYS.users, updated);
      currentUser.password = hash(newp);
      popup('Password updated');
      hideModal(byId('settings-modal'));
    });

    // Profile avatar & info
    byId('profile-btn').addEventListener('click', () => {
      updateProfileCard();
      renderMusicControls();
      const card = byId('profile-card');
      card.classList.toggle('hidden');
      if (!card.classList.contains('hidden')) positionProfileCard();
    });
    byId('close-profile').addEventListener('click', () => byId('profile-card').classList.add('hidden'));
    document.addEventListener('click', (e) => {
      const card = byId('profile-card');
      const profileBtn = byId('profile-btn');
      if (!card || !profileBtn || card.classList.contains('hidden')) return;
      const target = e.target;
      if (card.contains(target) || profileBtn.contains(target)) return;
      card.classList.add('hidden');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') byId('profile-card').classList.add('hidden');
    });
    byId('logout-btn').addEventListener('click', logoutUser);
    byId('music-play').addEventListener('click', () => {
      playMusicTrack().catch(() => popup('Music play blocked by browser'));
    });
    byId('music-pause').addEventListener('click', pauseMusicTrack);
    byId('music-stop').addEventListener('click', stopMusicTrack);
    byId('music-track').addEventListener('change', () => {
      musicState.trackId = byId('music-track').value;
      musicState.currentTime = 0;
      store.set(LS_KEYS.music, musicState);
      if (musicState.playing) playMusicTrack().catch(() => popup('Could not switch track'));
      updateMusicStatus();
    });
    byId('music-volume').addEventListener('input', () => {
      musicState.volume = clampNumber(byId('music-volume').value, 0, 100);
      store.set(LS_KEYS.music, musicState);
      const audio = ensureMusicAudio();
      audio.volume = musicState.volume / 100;
      updateMusicStatus();
    });
    window.addEventListener('resize', () => {
      if (!byId('profile-card').classList.contains('hidden')) positionProfileCard();
    });
    window.addEventListener('scroll', () => {
      if (!byId('profile-card').classList.contains('hidden')) positionProfileCard();
    }, true);
    byId('change-photo').addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'image/*';
      input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        const data = await file.arrayBuffer();
        const base64 = 'data:' + file.type + ';base64,' + btoa(String.fromCharCode(...new Uint8Array(data)));
        const users = store.get(LS_KEYS.users, []);
        const updated = users.map(u => u.username === currentUser.username ? { ...u, avatar: base64 } : u);
        store.set(LS_KEYS.users, updated);
        currentUser.avatar = base64;
        setAvatar();
        updateProfileCard();
      };
      input.click();
    });

    function downloadProjectHTML(project) {
      const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${project.name}</title><style>body{font-family:Arial;padding:20px;background:#0f161a;color:#e6f0f3;}h1{margin:0 0 10px;} .stage{border:1px solid #2b3b44;padding:8px;border-radius:8px;margin:6px 0;} .tag{padding:3px 8px;border-radius:8px;background:#4dd6c1;color:#041012;font-weight:bold;font-size:12px;} </style></head><body><h1>${project.name} (Pro${project.number})</h1><div><strong>${project.startDate}</strong> -> <strong>${project.endDate}</strong></div><div class="tag">${project.type}</div><h3>Stages</h3>${project.stages.map(s => `<div class='stage'><strong>${s.title}</strong> | ${s.days} day(s) | ${s.dailyMinutes || 60} min/day | ${s.done ? 'Done' : 'Pending'}</div>`).join('')}<h3>Calendar</h3>${Object.entries(project.calendar).map(([d,v]) => `<div>${d}: ${v}</div>`).join('') || 'No marks yet'}<h3>Logs</h3>${project.logs.map(l => `<div class='stage'><strong>${l.date}</strong><br>${l.notes||''}</div>`).join('') || 'No logs yet'}</body></html>`;
      const blob = new Blob([html], { type: 'text/html' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Pro${project.number}.html`;
      a.click();
    }

    // Initial load
    applyTheme(themeState);
    setupThemeControls();
    loadSession();
    if (!currentUser) {
      window.location.href = 'Log.html';
    } else {
      startDhakaClock();
      initClockTimer();
      initStageTimerRuntime();
      byId('welcome-text').textContent = `Welcome, ${currentUser.username}`;
      setAvatar();
      updateProfileCard();
      renderMusicControls();
      if (musicState.playing) {
        playMusicTrack().catch(() => {
          musicState.playing = false;
          store.set(LS_KEYS.music, musicState);
          updateMusicStatus();
        });
      }
      renderProjects();
      clearEmployeeForm();
      clearApiAccountForm();
      renderApiAccounts();
      renderModifyBox();
      renderYearCalendar();
    }
  
