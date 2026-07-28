# Phase 5 issues and fixes

## Client/server diagonal collision ordering could diverge

**Problem:** The browser simulation checked the y-axis obstacle collision against the original x coordinate. The FastAPI server checks y after applying any permitted x movement. Near an obstacle corner, a diagonal prediction could therefore disagree with the authoritative result.

**Fix:** `js/simulation.js` now saves the resolved x coordinate and uses it for the y-axis collision test, matching `server/main.py` exactly.

**Verification:** The full test suite passes after the change. The shared algorithm remains documented as a client/server movement contract.

## No deployment credentials required

The project does not require secrets to run. Deployment provider credentials and domain ownership remain outside the repository and are intentionally not logged.
