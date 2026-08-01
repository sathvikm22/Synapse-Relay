# Phase 5 issues and fixes

## Client/server diagonal collision ordering could diverge

**Problem:** The browser simulation checked the y-axis obstacle collision against the original x coordinate. The FastAPI server checks y after applying any permitted x movement. Near an obstacle corner, a diagonal prediction could therefore disagree with the authoritative result.

**Fix:** `js/simulation.js` now saves the resolved x coordinate and uses it for the y-axis collision test, matching `server/main.py` exactly.

**Verification:** The full test suite passes after the change. The shared algorithm remains documented as a client/server movement contract.

## No deployment credentials required

The project does not require secrets to run. Deployment provider credentials and domain ownership remain outside the repository and are intentionally not logged.

## Deployed room appeared connected but controls did not move

**Problem:** The deployed browser log showed one WebSocket connection. The authoritative server correctly keeps `ready` false, and therefore ignores movement until a second player has opened the same room. On phones there was also no usable keyboard input method.

**Fix:** The waiting message now explicitly says that Player 2 must open the match. Coarse-pointer devices now display an on-screen D-pad that feeds the same numbered input stream as keyboard controls.

**Verification:** A live two-browser check connected both players and showed `Authoritative server` / `Connected` with no browser console errors. The automated test suite remains green.

## Render logged HEAD and favicon 404 responses

**Problem:** The app log contained a `405` for Render's `HEAD /` probe and a `404` for a browser favicon request. Neither stopped the service, but both made the deployment log look unhealthy.

**Fix:** Added lightweight `HEAD /` and `/favicon.ico` handlers. The root health probe now returns `200`; the favicon request returns `204` until branded icon artwork is added.

## Browser retained an earlier deployed stylesheet

**Problem:** The deployed server returned the current CSS, but a previously opened browser tab continued to use its cached stylesheet after a redeploy.

**Fix:** The root HTML now uses a release version on the CSS, client module, and shared simulation-module URLs. Because the root document is served with `Cache-Control: no-store`, every navigation fetches the matching release assets.

## Connected players could not tell whether the match had actually started

**Problem:** A room having two open WebSockets was previously the same condition used to start the match. Players could not distinguish an opponent joining from an opponent being ready to play.

**Fix:** Added a server-backed ready flag for each player, live lobby presence, and an explicit waiting state. The authoritative tick loop now remains paused until both flags are true.

## Reconciliation could appear as a position snap

**Problem:** Applying an authoritative snapshot directly made a divergent local player visibly jump to the corrected position.

**Fix:** The authoritative simulation still resets immediately, but the rendered local token receives a small correction offset that decays over successive animation frames.

## WebSocket input trusted loosely shaped messages

**Problem:** Earlier input handling coerced values and had no explicit per-player flood bound.

**Fix:** The server now requires bounded integer sequences and boolean directions, ignores oversized or malformed messages, and caps input at 90 messages per second per player.
