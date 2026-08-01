# Manual testing guide

Run this after the automated checks to show the multiplayer behaviour to an interviewer.

## Set up two players

1. Run `python3 -m uvicorn server.main:app --reload --port 8000`.
2. Open `http://localhost:8000` in two separate browser profiles, devices, or incognito windows.
3. In window A, create a room and copy the code.
4. In window B, join that code. Both lobby cards should now show the two connected callsigns.
5. Both users select **Ready & enter match**. The server starts the timed game only after both are ready.
6. Use WASD in the Player 1 window and arrow keys in the Player 2 window. On a phone or tablet, use the on-screen touch D-pad after both players are connected.

## Expected checks

| Check | Expected result |
| --- | --- |
| Room creation | A four-character code is created and the second browser can join it. |
| Match readiness | Both users must select **Ready & enter match**; before both confirmations, the lobby and arena clearly show that movement is paused. |
| Movement | Each player moves only with their assigned controls and cannot pass through walls. |
| Tag | Contact swaps chaser/runner roles, awards a point, and returns both players to spawn. |
| Authority | Both windows agree on scores, timer, role, and final result. |
| Latency lab | Raising latency/jitter/loss changes displayed metrics while local prediction remains responsive. |
| Smooth reconciliation | Under latency, a corrected local position eases into place instead of visibly snapping to the server coordinate. |
| Performance dashboard | Average RTT, simulated loss, reconciliation count, and average prediction error update during the match and appear in the result view. |
| Input protection | Invalid or excessive client input is discarded by the server; normal 30 Hz movement remains unaffected. |
| Recovery | Temporarily disconnecting then restoring the network shows the reconnecting state and returns to the room when capacity permits. |

## Automated checks

`npm test` runs:

- `tests/test_client_simulation.mjs`: movement boundaries and obstacle collision contract.
- `tests/test_server.py`: health endpoint, room API, two-player ready gate, WebSocket ping/pong, input contract/rate-limit checks, and protection against late input overwriting newer input.

## Before a demo or deployment

- Test with two actual browsers, not two tabs that share focus.
- Ensure browser WebSocket traffic is not blocked by a corporate proxy.
- In production, use the HTTPS URL. The browser automatically changes the WebSocket scheme from `ws` to secure `wss`.
