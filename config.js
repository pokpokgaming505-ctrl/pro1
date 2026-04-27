// Frontend runtime config for remote backend connection.
// Update these values before production deploy.
window.CC_CONFIG = Object.assign(
  {
    API_BASE_URL: 'https://rnnyiflchxezpvtydwac.supabase.co/rest/v1/', // e.g. https://api.yourdomain.com
    API_KEY: 'sb_publishable_jHqWCJ_NHj5VkOlRq24UTg_zjVVQr8C', // optional bearer token for your backend
    PROJECT_ID: 'content-creation-planner',
    SYNC_ENABLED: true,
    SYNC_SENSITIVE_KEYS: false, // true হলে remember/password + API settings sync হবে
    SYNC_DEBOUNCE_MS: 1200,
    REQUEST_TIMEOUT_MS: 15000
  },
  window.CC_CONFIG || {}
);
