    const store = {
      get(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
      },
      set(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
    };
    const LS_KEYS = {
      users: 'cc_users',
      session: 'cc_session',
      secret: 'cc_secret_items',
      research: 'cc_secret_research',
      theme: 'cc_theme',
      ai: 'cc_ai_config',
      years: 'cc_years',
      projects: 'cc_projects',
      clock: 'cc_clock_timer',
      stageTimer: 'cc_stage_timer'
    };

    const byId = (id) => document.getElementById(id);
    const hash = (str) => btoa(unescape(encodeURIComponent(str)));
    const uuid = () => 'p-' + Math.random().toString(36).slice(2,10);
    const escapeHtml = (str) => String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');

    const priorityRank = { critical: 4, high: 3, medium: 2, low: 1 };
    const categoryLabel = { rule: 'Rule', strategy: 'Strategy', theory: 'Theory' };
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
      dark: { '--text': '#e9f1f5', '--muted': '#a8b8c2', '--card': 'rgba(255,255,255,0.06)', '--input-bg': 'rgba(255,255,255,0.05)', '--input-border': 'rgba(255,255,255,0.11)', '--overlay-1': 'rgba(255,255,255,0.1)', '--overlay-2': 'rgba(255,255,255,0.08)', '--popup-bg': '#123035', '--shadow': '0 10px 40px rgba(0,0,0,0.25)' },
      light: { '--text': '#10222d', '--muted': '#546b78', '--card': 'rgba(255,255,255,0.82)', '--input-bg': 'rgba(255,255,255,0.82)', '--input-border': 'rgba(16,34,45,0.2)', '--overlay-1': 'rgba(16,34,45,0.1)', '--overlay-2': 'rgba(16,34,45,0.08)', '--popup-bg': '#d6ecec', '--shadow': '0 10px 30px rgba(23,45,58,0.12)' }
    };
    const systemThemeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const purposeLabel = {
      visualization: 'Visualization',
      scripting: 'Scripting',
      voice: 'Voice',
      idea: 'Idea',
      editing: 'Editing',
      uploading: 'Uploading',
      other: 'Other'
    };
    const AI_DEFAULT = {
      openaiKey: '',
      openaiModel: 'gpt-4.1-mini',
      geminiKey: '',
      geminiModel: 'gemini-2.0-flash',
      includeContext: true
    };

    let currentUser = null;
    let passCallback = null;
    let aiState = normalizeAIState(store.get(LS_KEYS.ai, AI_DEFAULT));
    let timerAlarmContext = null;
    let timerAlarmStops = [];
    let timerAlarmStopTimeout = null;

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
    function renderWebResults(results, query, sourceLabel = 'Google (in-system view)') {
      const wrap = byId('research-web-results');
      if (!wrap) return;
      wrap.innerHTML = '';
      if (!results.length) {
        const div = document.createElement('div');
        div.className = 'web-result-item';
        div.innerHTML = `<div><strong>No in-app result parsed.</strong></div><div class="web-result-snippet">Try another query: ${escapeHtml(query)}</div><div style="margin-top:6px;"><a href="https://www.google.com/search?q=${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer">Open Google in new tab</a></div>`;
        wrap.appendChild(div);
        return;
      }
      results.forEach((item) => {
        const div = document.createElement('div');
        div.className = 'web-result-item';
        div.innerHTML = `<a href="${item.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || item.url)}</a><div class="web-result-snippet">${escapeHtml(item.snippet || '')}</div><div class="web-result-snippet">${escapeHtml(sourceLabel)}</div>`;
        wrap.appendChild(div);
      });
    }
    function parseProxySearchResults(text) {
      const results = [];
      const seen = new Set();
      const blockedHosts = ['google.com', 'gstatic.com'];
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
    async function searchGoogleInSystem(query) {
      byId('assist-status').textContent = 'Searching web...';
      const endpoint = `https://r.jina.ai/http://www.google.com/search?q=${encodeURIComponent(query)}&hl=en`;
      const res = await fetch(endpoint);
      if (!res.ok) throw new Error(`Search error ${res.status}`);
      const text = await res.text();
      renderWebResults(parseProxySearchResults(text), query);
      byId('assist-status').textContent = 'Web search done';
    }
    function getDhakaDateKey(date = new Date()) {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(date);
      const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
      return `${map.year}-${map.month}-${map.day}`;
    }
    function markMainCalendarDay(dateKey, status = 'yes') {
      if (!dateKey) return;
      const marks = store.get(LS_KEYS.years, {});
      marks[dateKey] = status;
      store.set(LS_KEYS.years, marks);
    }
    function stopTimerAlarm() {
      if (timerAlarmStopTimeout) clearTimeout(timerAlarmStopTimeout);
      timerAlarmStopTimeout = null;
      timerAlarmStops.forEach((fn) => { try { fn(); } catch {} });
      timerAlarmStops = [];
    }
    function getTimerAudioContext() {
      if (!window.AudioContext && !window.webkitAudioContext) throw new Error('Audio not supported');
      if (!timerAlarmContext || timerAlarmContext.state === 'closed') {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        timerAlarmContext = new Ctx();
      }
      return timerAlarmContext;
    }
    async function playNaturalAlarm(kind = 'rain') {
      stopTimerAlarm();
      const ctx = getTimerAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      const now = ctx.currentTime;
      const duration = 12;
      const length = Math.floor(ctx.sampleRate * 2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.5;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.03, now + 1.4);
      master.gain.exponentialRampToValueAtTime(0.12, now + duration - 0.3);
      master.connect(ctx.destination);
      const addNoise = (freq, q, gainVal, rate, depth) => {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = freq;
        bp.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = gainVal;
        src.connect(bp).connect(gain).connect(master);
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = rate;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = depth;
        lfo.connect(lfoGain).connect(bp.frequency);
        src.start(now);
        lfo.start(now);
        src.stop(now + duration + 0.2);
        lfo.stop(now + duration + 0.2);
        timerAlarmStops.push(() => {
          try { src.stop(); } catch {}
          try { lfo.stop(); } catch {}
          [src, lfo, bp, gain, lfoGain].forEach((node) => { try { node.disconnect(); } catch {} });
        });
      };
      if (kind === 'wind') {
        addNoise(430, 0.5, 0.34, 0.07, 90);
        addNoise(800, 0.45, 0.2, 0.05, 70);
      } else if (kind === 'stream') {
        addNoise(920, 0.6, 0.26, 0.11, 150);
        addNoise(1800, 1.0, 0.16, 0.16, 200);
      } else if (kind === 'forest') {
        addNoise(560, 0.55, 0.22, 0.08, 90);
        addNoise(1650, 0.9, 0.11, 0.13, 160);
      } else {
        addNoise(1400, 0.75, 0.3, 0.09, 120);
        addNoise(3200, 0.7, 0.2, 0.13, 180);
      }
      timerAlarmStopTimeout = setTimeout(() => stopTimerAlarm(), Math.ceil((duration + 0.6) * 1000));
    }
    function resolveDueClockTimer() {
      const state = store.get(LS_KEYS.clock, null);
      if (!state || state.status !== 'running' || !state.runningSince) return false;
      const elapsed = Math.max(0, Math.floor((Date.now() - Number(state.runningSince)) / 1000));
      const remaining = Math.max(0, Number(state.remainingSec || 0) - elapsed);
      if (remaining > 0) return false;
      const next = { ...state, status: 'done', remainingSec: 0, runningSince: null };
      store.set(LS_KEYS.clock, next);
      markMainCalendarDay(getDhakaDateKey(), 'yes');
      playNaturalAlarm(next.sound || 'rain').catch(() => {});
      popup('Main timer completed while you were in Secret.');
      return true;
    }
    function resolveDueStageTimer() {
      const t = store.get(LS_KEYS.stageTimer, null);
      if (!t || !t.projectId) return false;
      const elapsed = Math.max(0, Math.floor((Date.now() - Number(t.startedAt || 0)) / 1000));
      const spent = Math.max(0, Number(t.baseSpentSec || 0) + elapsed);
      const required = Math.max(1, Number(t.requiredSec || 1));
      if (spent < required) return false;
      const projects = store.get(LS_KEYS.projects, []);
      const project = projects.find((p) => p.id === t.projectId);
      if (!project || !project.stages?.[t.stageIdx]) {
        localStorage.removeItem(LS_KEYS.stageTimer);
        return false;
      }
      const stage = project.stages[t.stageIdx];
      stage.dailyProgress = stage.dailyProgress || {};
      stage.dailyProgress[t.dateKey] = {
        spentSec: required,
        requiredSec: required,
        updatedAt: Date.now(),
        completed: true,
        completedAt: Date.now()
      };
      project.calendar = project.calendar || {};
      project.calendar[t.dateKey] = 'yes';
      store.set(LS_KEYS.projects, projects);
      markMainCalendarDay(t.dateKey || getDhakaDateKey(), 'yes');
      localStorage.removeItem(LS_KEYS.stageTimer);
      const clockState = store.get(LS_KEYS.clock, {});
      playNaturalAlarm(clockState?.sound || 'rain').catch(() => {});
      popup('Project task timer completed in background.');
      return true;
    }
    function monitorBackgroundTimers() {
      resolveDueClockTimer();
      resolveDueStageTimer();
    }
    function formatDateTime(ts) {
      return new Date(ts || Date.now()).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', hour12: false });
    }
    function normalizePurposeValue(value) {
      const key = String(value || '').toLowerCase();
      return purposeLabel[key] ? key : 'other';
    }
    function purposeText(type, custom) {
      const val = normalizePurposeValue(type);
      if (val === 'other') return custom || 'Other';
      return purposeLabel[val];
    }
    function priorityClass(priority) {
      const p = String(priority || 'medium').toLowerCase();
      return `priority-${p}`;
    }
    function sortByPriorityAndTime(a, b) {
      const pa = priorityRank[String(a.priority || 'medium').toLowerCase()] || 0;
      const pb = priorityRank[String(b.priority || 'medium').toLowerCase()] || 0;
      if (pa !== pb) return pb - pa;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    }
    function normalizeAIState(raw) {
      return {
        openaiKey: String(raw?.openaiKey || ''),
        openaiModel: String(raw?.openaiModel || 'gpt-4.1-mini'),
        geminiKey: String(raw?.geminiKey || ''),
        geminiModel: String(raw?.geminiModel || 'gemini-2.0-flash'),
        includeContext: raw?.includeContext !== false
      };
    }
    function readAIConfig() {
      aiState = normalizeAIState(store.get(LS_KEYS.ai, AI_DEFAULT));
      byId('research-ai-context').checked = aiState.includeContext;
      return aiState;
    }
    function resetAssistResponses() {
      byId('assist-openai-response').textContent = 'No response yet.';
      byId('assist-openai-response').classList.add('muted');
      byId('assist-gemini-response').textContent = 'No response yet.';
      byId('assist-gemini-response').classList.add('muted');
      byId('assist-openai-state').textContent = 'Idle';
      byId('assist-gemini-state').textContent = 'Idle';
      byId('assist-status').textContent = 'Ready';
      byId('research-web-results').innerHTML = '';
    }
    function setAssistResponse(targetId, text) {
      const el = byId(targetId);
      el.classList.remove('muted');
      el.textContent = text;
    }
    function buildResearchContext() {
      const secret = getSecretItems().slice(-20).map(item => ({
        type: item.type,
        title: item.title,
        priority: item.priority,
        purpose: purposeText(item.purpose, item.purposeCustom),
        updatedAt: item.updatedAt
      }));
      const research = getResearchItems().slice(-25).map(item => ({
        type: item.type,
        title: item.title,
        priority: item.priority,
        purpose: purposeText(item.purpose, item.purposeCustom),
        note: String(item.body || '').slice(0, 260),
        updatedAt: item.updatedAt
      }));
      return JSON.stringify({ secret, research }, null, 2);
    }
    function buildResearchPrompt(query, includeContext) {
      const base = 'Answer as a research assistant for YouTube content strategy. Keep it practical with clear action points.';
      if (!includeContext) return `${base}\n\nQuestion:\n${query}`;
      return `${base}\n\nQuestion:\n${query}\n\nCurrent Vault & Research Data:\n${buildResearchContext()}`;
    }
    async function readErrorPayload(res) {
      try { return await res.json(); } catch {}
      try { return { raw: await res.text() }; } catch {}
      return {};
    }
    function extractOpenAIText(payload) {
      if (!payload) return '';
      if (typeof payload.output_text === 'string' && payload.output_text.trim()) return payload.output_text.trim();
      const parts = [];
      (payload.output || []).forEach(item => {
        (item?.content || []).forEach(c => {
          if (typeof c?.text === 'string' && c.text.trim()) parts.push(c.text.trim());
        });
      });
      return parts.join('\n\n');
    }
    function extractGeminiText(payload) {
      return (payload?.candidates?.[0]?.content?.parts || []).map(p => p?.text || '').filter(Boolean).join('\n\n').trim();
    }
    async function askOpenAIResearch(query, includeContext) {
      if (!aiState.openaiKey) throw new Error('ChatGPT API key not found in Settings.');
      const body = { model: aiState.openaiModel || 'gpt-4.1-mini', input: buildResearchPrompt(query, includeContext) };
      const res = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${aiState.openaiKey}` },
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        const err = await readErrorPayload(res);
        const code = String(err?.error?.code || '');
        const msg = String(err?.error?.message || err?.raw || '');
        if (res.status === 429 && (code === 'insufficient_quota' || /insufficient_quota|current quota|billing/i.test(msg))) throw new Error('ChatGPT quota/billing issue.');
        if (res.status === 429) throw new Error('ChatGPT rate/quota limit reached.');
        if (res.status === 401) throw new Error('ChatGPT API key invalid.');
        throw new Error(`ChatGPT error ${res.status}: ${(msg || 'Request failed').slice(0, 220)}`);
      }
      const data = await res.json();
      const text = extractOpenAIText(data);
      if (!text) throw new Error('ChatGPT empty response.');
      return text;
    }
    async function askGeminiResearch(query, includeContext) {
      if (!aiState.geminiKey) throw new Error('Gemini API key not found in Settings.');
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiState.geminiModel || 'gemini-2.0-flash')}:generateContent?key=${encodeURIComponent(aiState.geminiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: buildResearchPrompt(query, includeContext) }] }] })
      });
      if (!res.ok) {
        const err = await readErrorPayload(res);
        const msg = String(err?.error?.message || err?.raw || '');
        if (res.status === 429) throw new Error('Gemini rate/quota limit reached.');
        if (res.status === 401 || res.status === 403) throw new Error('Gemini API key invalid or blocked.');
        throw new Error(`Gemini error ${res.status}: ${(msg || 'Request failed').slice(0, 220)}`);
      }
      const data = await res.json();
      const text = extractGeminiText(data);
      if (!text) throw new Error('Gemini empty response.');
      return text;
    }
    async function askResearchAssistant() {
      const query = byId('research-ai-query').value.trim();
      if (!query) { popup('Write a research question'); return; }
      readAIConfig();
      const includeContext = byId('research-ai-context').checked;
      store.set(LS_KEYS.ai, { ...aiState, includeContext });
      byId('assist-status').textContent = 'Running...';
      byId('assist-openai-state').textContent = 'Loading...';
      byId('assist-gemini-state').textContent = 'Loading...';
      setAssistResponse('assist-openai-response', 'Waiting for ChatGPT...');
      setAssistResponse('assist-gemini-response', 'Waiting for Gemini...');
      const [oa, gm] = await Promise.allSettled([
        askOpenAIResearch(query, includeContext),
        askGeminiResearch(query, includeContext)
      ]);
      let hasErr = false;
      if (oa.status === 'fulfilled') {
        setAssistResponse('assist-openai-response', oa.value);
        byId('assist-openai-state').textContent = 'Done';
      } else {
        hasErr = true;
        setAssistResponse('assist-openai-response', `Failed: ${oa.reason?.message || 'Unknown error'}`);
        byId('assist-openai-state').textContent = 'Error';
      }
      if (gm.status === 'fulfilled') {
        setAssistResponse('assist-gemini-response', gm.value);
        byId('assist-gemini-state').textContent = 'Done';
      } else {
        hasErr = true;
        setAssistResponse('assist-gemini-response', `Failed: ${gm.reason?.message || 'Unknown error'}`);
        byId('assist-gemini-state').textContent = 'Error';
      }
      byId('assist-status').textContent = hasErr ? 'Completed with errors' : 'Completed';
    }

    function loadUser() {
      const users = store.get(LS_KEYS.users, []);
      const session = store.get(LS_KEYS.session, null);
      if (!session) return null;
      return users.find(u => u.username === session.username) || null;
    }

    function openPasswordModal(reason, onOk, onCancel) {
      byId('pass-reason').textContent = reason;
      byId('pass-input').value = '';
      byId('pass-modal').style.display = 'flex';
      passCallback = { onOk, onCancel };
      setTimeout(() => byId('pass-input').focus(), 0);
    }
    function closePasswordModal() {
      byId('pass-modal').style.display = 'none';
      passCallback = null;
    }

    function bindTabs() {
      document.querySelectorAll('#tab-toggle button').forEach(btn => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.tab;
          document.querySelectorAll('#tab-toggle button').forEach(b => b.classList.toggle('active', b === btn));
          document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.remove('active'));
          byId(`tab-${target}`).classList.add('active');
          if (target === 'research') readAIConfig();
        });
      });
    }

    function resetSecretForm() {
      byId('secret-edit-id').value = '';
      byId('secret-type').value = 'rule';
      byId('secret-priority').value = 'medium';
      byId('secret-purpose').value = 'visualization';
      byId('secret-purpose-custom').value = '';
      byId('secret-purpose-custom-wrap').style.display = 'none';
      byId('secret-title').value = '';
      byId('secret-body').value = '';
    }
    function resetResearchForm() {
      byId('research-edit-id').value = '';
      byId('research-type').value = 'rule';
      byId('research-priority').value = 'medium';
      byId('research-purpose').value = 'visualization';
      byId('research-purpose-custom').value = '';
      byId('research-purpose-custom-wrap').style.display = 'none';
      byId('research-title').value = '';
      byId('research-body').value = '';
    }

    function getSecretItems() {
      return store.get(LS_KEYS.secret, []);
    }
    function setSecretItems(list) {
      store.set(LS_KEYS.secret, list);
    }
    function getResearchItems() {
      return store.get(LS_KEYS.research, []);
    }
    function setResearchItems(list) {
      store.set(LS_KEYS.research, list);
    }

    function renderSecretCategories() {
      const all = getSecretItems().slice().sort(sortByPriorityAndTime);
      ['rule', 'strategy', 'theory'].forEach(type => {
        const list = all.filter(item => (item.type || 'rule') === type);
        byId(`count-${type}`).textContent = String(list.length);
        const wrap = byId(`secret-list-${type}`);
        wrap.innerHTML = '';
        if (!list.length) {
          wrap.innerHTML = '<div class="muted">No items.</div>';
          return;
        }
        list.forEach(item => {
          const card = document.createElement('div');
          const priority = String(item.priority || 'medium').toLowerCase();
          const purpose = purposeText(item.purpose, item.purposeCustom);
          card.className = 'entry-card';
          card.innerHTML = `
            <div class="between">
              <strong>${escapeHtml(item.title || 'Untitled')}</strong>
              <span class="pill ${priorityClass(priority)}">${escapeHtml(priority.toUpperCase())}</span>
            </div>
            <div class="pill">For: ${escapeHtml(purpose)}</div>
            <div class="entry-body">${escapeHtml(item.body || '')}</div>
            <div class="meta">
              <div>Created: ${formatDateTime(item.createdAt)}</div>
              <div>Updated: ${formatDateTime(item.updatedAt)}</div>
            </div>
            <div class="entry-actions">
              <button class="secondary" data-secret-edit="${item.id}">Edit</button>
              <button class="danger" data-secret-delete="${item.id}">Delete</button>
            </div>
          `;
          wrap.appendChild(card);
        });
      });
    }

    function renderResearchList() {
      const list = getResearchItems().slice().sort(sortByPriorityAndTime);
      byId('research-count').textContent = String(list.length);
      const wrap = byId('research-list');
      wrap.innerHTML = '';
      if (!list.length) {
        wrap.innerHTML = '<div class="muted">No research yet.</div>';
        return;
      }
      list.forEach(item => {
        const priority = String(item.priority || 'medium').toLowerCase();
        const purpose = purposeText(item.purpose, item.purposeCustom);
        const card = document.createElement('div');
        card.className = 'entry-card';
        card.innerHTML = `
          <div class="between">
            <strong>${escapeHtml(item.title || 'Untitled')}</strong>
            <span class="pill ${priorityClass(priority)}">${escapeHtml(priority.toUpperCase())}</span>
          </div>
          <div class="pill">${escapeHtml(categoryLabel[item.type] || 'Research')} | For: ${escapeHtml(purpose)}</div>
          <div class="entry-body">${escapeHtml(item.body || '')}</div>
          <div class="meta">
            <div>Created: ${formatDateTime(item.createdAt)}</div>
            <div>Updated: ${formatDateTime(item.updatedAt)}</div>
          </div>
          <div class="entry-actions">
            <button class="secondary" data-research-edit="${item.id}">Edit</button>
            <button class="danger" data-research-delete="${item.id}">Delete</button>
          </div>
        `;
        wrap.appendChild(card);
      });
    }

    function setPurposeEditor(prefix, item) {
      const raw = item ? normalizePurposeValue(item.purpose) : 'visualization';
      const select = byId(`${prefix}-purpose`);
      const customWrap = byId(`${prefix}-purpose-custom-wrap`);
      const customInput = byId(`${prefix}-purpose-custom`);
      select.value = raw;
      if (raw === 'other') {
        customWrap.style.display = 'block';
        customInput.value = item?.purposeCustom || '';
      } else {
        customWrap.style.display = 'none';
        customInput.value = '';
      }
    }

    function bindVaultActions() {
      byId('secret-purpose').addEventListener('change', () => {
        const isOther = byId('secret-purpose').value === 'other';
        byId('secret-purpose-custom-wrap').style.display = isOther ? 'block' : 'none';
        if (!isOther) byId('secret-purpose-custom').value = '';
      });
      byId('research-purpose').addEventListener('change', () => {
        const isOther = byId('research-purpose').value === 'other';
        byId('research-purpose-custom-wrap').style.display = isOther ? 'block' : 'none';
        if (!isOther) byId('research-purpose-custom').value = '';
      });

      byId('clear-secret-form').addEventListener('click', resetSecretForm);
      byId('clear-research-form').addEventListener('click', resetResearchForm);
      byId('research-google').addEventListener('click', () => {
        const query = byId('research-web-query').value.trim();
        if (!query) { popup('Write something to search'); return; }
        searchGoogleInSystem(query).catch((err) => {
          byId('assist-status').textContent = 'Web search failed';
          renderWebResults([], query, `Search failed: ${err?.message || 'Unknown'}`);
        });
      });
      byId('research-web-query').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          byId('research-google').click();
        }
      });
      byId('research-ai-ask').addEventListener('click', () => {
        askResearchAssistant().catch(err => {
          byId('assist-status').textContent = 'Error';
          popup(err?.message || 'AI request failed');
        });
      });
      byId('research-ai-query').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          byId('research-ai-ask').click();
        }
      });

      byId('save-secret-entry').addEventListener('click', () => {
        const type = byId('secret-type').value;
        const priority = byId('secret-priority').value;
        const purpose = byId('secret-purpose').value;
        const purposeCustom = byId('secret-purpose-custom').value.trim();
        const title = byId('secret-title').value.trim();
        const body = byId('secret-body').value.trim();
        if (!title || !body) { popup('Title and details required'); return; }
        if (purpose === 'other' && !purposeCustom) { popup('Write custom purpose'); return; }

        const list = getSecretItems();
        const editId = byId('secret-edit-id').value;
        const now = Date.now();
        if (editId) {
          const idx = list.findIndex(item => item.id === editId);
          if (idx === -1) { popup('Entry not found'); return; }
          const createdAt = list[idx].createdAt || now;
          list[idx] = { ...list[idx], type, priority, purpose, purposeCustom, title, body, createdAt, updatedAt: now };
          popup('Vault entry updated');
        } else {
          list.push({ id: uuid(), type, priority, purpose, purposeCustom, title, body, createdAt: now, updatedAt: now });
          popup('Vault entry added');
        }
        setSecretItems(list);
        resetSecretForm();
        renderSecretCategories();
      });

      byId('save-research-entry').addEventListener('click', () => {
        const type = byId('research-type').value;
        const priority = byId('research-priority').value;
        const purpose = byId('research-purpose').value;
        const purposeCustom = byId('research-purpose-custom').value.trim();
        const title = byId('research-title').value.trim();
        const body = byId('research-body').value.trim();
        if (!title || !body) { popup('Topic and notes required'); return; }
        if (purpose === 'other' && !purposeCustom) { popup('Write custom purpose'); return; }

        const list = getResearchItems();
        const editId = byId('research-edit-id').value;
        const now = Date.now();
        if (editId) {
          const idx = list.findIndex(item => item.id === editId);
          if (idx === -1) { popup('Research not found'); return; }
          const createdAt = list[idx].createdAt || now;
          list[idx] = { ...list[idx], type, priority, purpose, purposeCustom, title, body, createdAt, updatedAt: now };
          popup('Research updated');
        } else {
          list.push({ id: uuid(), type, priority, purpose, purposeCustom, title, body, createdAt: now, updatedAt: now });
          popup('Research added');
        }
        setResearchItems(list);
        resetResearchForm();
        renderResearchList();
      });

      document.body.addEventListener('click', (e) => {
        const secretEdit = e.target.closest('[data-secret-edit]');
        if (secretEdit) {
          const item = getSecretItems().find(entry => entry.id === secretEdit.dataset.secretEdit);
          if (!item) return;
          byId('secret-edit-id').value = item.id;
          byId('secret-type').value = item.type || 'rule';
          byId('secret-priority').value = item.priority || 'medium';
          byId('secret-title').value = item.title || '';
          byId('secret-body').value = item.body || '';
          setPurposeEditor('secret', item);
          return;
        }

        const secretDelete = e.target.closest('[data-secret-delete]');
        if (secretDelete) {
          const id = secretDelete.dataset.secretDelete;
          openPasswordModal('Delete vault item', () => {
            const next = getSecretItems().filter(entry => entry.id !== id);
            setSecretItems(next);
            renderSecretCategories();
            popup('Vault item deleted');
          });
          return;
        }

        const researchEdit = e.target.closest('[data-research-edit]');
        if (researchEdit) {
          const item = getResearchItems().find(entry => entry.id === researchEdit.dataset.researchEdit);
          if (!item) return;
          byId('research-edit-id').value = item.id;
          byId('research-type').value = item.type || 'rule';
          byId('research-priority').value = item.priority || 'medium';
          byId('research-title').value = item.title || '';
          byId('research-body').value = item.body || '';
          setPurposeEditor('research', item);
          return;
        }

        const researchDelete = e.target.closest('[data-research-delete]');
        if (researchDelete) {
          const id = researchDelete.dataset.researchDelete;
          openPasswordModal('Delete research item', () => {
            const next = getResearchItems().filter(entry => entry.id !== id);
            setResearchItems(next);
            renderResearchList();
            popup('Research item deleted');
          });
        }
      });
    }

    byId('pass-accept').addEventListener('click', () => {
      const pwd = byId('pass-input').value;
      if (!currentUser || hash(pwd) !== currentUser.password) {
        popup('Wrong password');
        return;
      }
      const cb = passCallback?.onOk;
      closePasswordModal();
      if (typeof cb === 'function') cb();
    });
    byId('pass-cancel').addEventListener('click', () => {
      const cb = passCallback?.onCancel;
      closePasswordModal();
      if (typeof cb === 'function') cb();
    });
    byId('pass-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        byId('pass-accept').click();
      }
    });

    byId('go-main').addEventListener('click', () => {
      window.location.href = 'Main.html';
    });

    function init() {
      applyTheme();
      currentUser = loadUser();
      if (!currentUser) {
        window.location.href = 'Log.html';
        return;
      }
      byId('user-chip').textContent = `${currentUser.username} (${currentUser.id || '-'})`;
      bindTabs();
      bindVaultActions();
      resetSecretForm();
      resetResearchForm();
      readAIConfig();
      resetAssistResponses();
      renderSecretCategories();
      renderResearchList();
      monitorBackgroundTimers();
      openPasswordModal('Unlock Secret Vault', () => {
        byId('app-shell').style.display = 'grid';
      }, () => {
        window.location.href = 'Main.html';
      });
    }

    init();
    setInterval(monitorBackgroundTimers, 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) monitorBackgroundTimers();
    });
    window.addEventListener('focus', monitorBackgroundTimers);
  
