# Phase 4 issues and fixes

## Fresh JavaScript loaded with stale HTML

- **Symptom:** the new JavaScript expected `PENDING` and `SIM. LOSS` metrics, but a browser served an older cached `index.html` without those elements. Game initialization then failed when it attempted to write the metric values.
- **Cause:** the root HTML response was cacheable during local development, while the JavaScript module had refreshed.
- **Fix:** FastAPI now serves `index.html` with `Cache-Control: no-store`.
- **Verification:** after restart/reload, the browser renders both added metrics and the game connects without console errors.
