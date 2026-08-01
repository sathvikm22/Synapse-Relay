# Architecture

Synapse Relay uses a server-authoritative model. The browser never sends a final position or score; it only sends keyboard intent. The FastAPI server advances the actual game state at a fixed rate and publishes snapshots back to both players.

```text
Browser A                     FastAPI service                    Browser B
---------                     ---------------                    ---------
keyboard input  ── WebSocket ─> validates newest input
local prediction              advances room at 30 Hz              <── WebSocket ── keyboard input
reconcile snapshot <────────  collision + tag + score  ────────> reconcile / interpolate snapshot
```

## Server responsibilities

- Creates in-memory rooms and assigns `p1` or `p2` when a socket joins.
- Runs each room at 30 fixed ticks per second.
- Keeps the match in a lobby state until both connected players send an explicit `ready` message.
- Applies collision checks, tagging, score changes, time limit, and win condition.
- Includes the last processed input sequence in every player snapshot.
- Rejects delayed input whose sequence is older than the last accepted input.
- Validates input types, bounds messages to 512 bytes, and limits each player to 90 input messages per second.

## Browser responsibilities

- Captures keys and turns them into incrementing input messages.
- Immediately predicts the controlled player’s next position.
- On an authoritative snapshot, resets simulation state and replays only unacknowledged input, while a short decaying visual offset removes abrupt correction snaps.
- Buffers the other player’s snapshots and draws between them to reduce visible jitter.
- Can add configurable latency, jitter, and packet loss around WebSocket messages to demonstrate netcode behaviour.
- Records match-level RTT, simulated loss, reconciliation count, and average prediction error in the performance dashboard.

## Why this layout is useful

The same FastAPI process serves the static browser files and the WebSocket endpoint. Therefore the frontend computes the socket URL from the current browser location and works locally, on a cloud URL, or behind a Cloudflare custom domain without changing code or adding CORS rules.

## State lifecycle

1. A host calls `POST /api/rooms` and shares the returned four-character code.
2. Each player connects to `/ws/{roomCode}?name={name}`.
3. The server assigns player IDs and broadcasts live lobby presence; each client can see when the opponent joins.
4. Each player sends `ready: true` after entering the match. The room loop advances only after both ready flags are true.
5. Each client transmits bounded, typed, numbered input; the server accepts only ordered input within the per-player rate limit.
6. When the chaser reaches the runner, the server awards a point, swaps roles, and resets positions.
7. At the time or score limit, the server broadcasts `Match complete` and the browser shows results with match telemetry.
