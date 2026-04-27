# Deploy + Backend Connection Guide

## 1) Frontend file structure (GitHub repo)

Keep these files/folders in your repo root:

- `index.html` (entry, auto-redirects to login)
- `log.html`
- `main.html`
- `secrate.html`
- `assets/css/`
  - `log.css`
  - `main.css`
  - `secrate.css`
- `assets/js/`
  - `config.js`
  - `backend-bridge.js`
  - `log.js`
  - `main.js`
  - `secrate.js`

## 2) Where to set API URL / API key

Open: `assets/js/config.js`

Update these fields:

- `API_BASE_URL`: your backend base URL (example: `https://api.yourdomain.com`)
- `API_KEY`: optional bearer key if backend is protected
- `PROJECT_ID`: any identifier you want
- `SYNC_ENABLED`: set `true` to enable live sync
- `SYNC_SENSITIVE_KEYS`: keep `false` (recommended)

Example:

```js
window.CC_CONFIG = {
  API_BASE_URL: 'https://api.yourdomain.com',
  API_KEY: 'YOUR_BACKEND_TOKEN',
  PROJECT_ID: 'content-creation-planner',
  SYNC_ENABLED: true,
  SYNC_SENSITIVE_KEYS: false,
  SYNC_DEBOUNCE_MS: 1200,
  REQUEST_TIMEOUT_MS: 15000
};
```

## 3) Backend sample (Python)

Provided files:

- `backend/sync_api.py`
- `backend/requirements.txt`

Run locally:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
set CC_SYNC_API_KEY=YOUR_BACKEND_TOKEN
set CC_ALLOWED_ORIGINS=https://YOUR_GITHUB_USERNAME.github.io
python sync_api.py
```

Default backend URL: `http://localhost:8080`

Health check:

- `GET /api/health`

Sync endpoints:

- `GET /api/sync/{username}`
- `POST /api/sync/{username}`

## 4) Deployment notes

- Frontend can stay on GitHub Pages.
- Backend can run on Render/Railway/VPS.
- Make sure backend CORS allows your frontend domain via `CC_ALLOWED_ORIGINS`.
- If using API key, `API_KEY` in `assets/js/config.js` must match backend `CC_SYNC_API_KEY`.

## 5) Important

- Tokens in `config.js` are visible in frontend code.
- For production security, move sensitive auth to a secure backend/session flow.
