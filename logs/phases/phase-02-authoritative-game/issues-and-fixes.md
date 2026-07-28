# Phase 2 issues and fixes

## Browser game caption retained Phase 1 wording

- **Symptom:** the canvas caption still stated that local simulation was active after the WebSocket connected.
- **Cause:** the Phase 1 label was static HTML.
- **Fix:** the caption now updates based on the WebSocket connection state.
- **Verification:** an online room displays `Authoritative state stream active` after the FastAPI connection opens.
