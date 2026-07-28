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
- Applies collision checks, tagging, score changes, time limit, and win condition.
- Includes the last processed input sequence in every player snapshot.
- Rejects delayed input whose sequence is older than the last accepted input.

## Browser responsibilities

- Captures keys and turns them into incrementing input messages.
- Immediately predicts the controlled player’s next position.
- On an authoritative snapshot, resets that player to the server position and replays only unacknowledged input.
- Buffers the other player’s snapshots and draws between them to reduce visible jitter.
- Can add configurable latency, jitter, and packet loss around WebSocket messages to demonstrate netcode behaviour.

## Why this layout is useful

The same FastAPI process serves the static browser files and the WebSocket endpoint. Therefore the frontend computes the socket URL from the current browser location and works locally, on a cloud URL, or behind a Cloudflare custom domain without changing code or adding CORS rules.

## State lifecycle

1. A host calls `POST /api/rooms` and shares the returned four-character code.
2. Each player connects to `/ws/{roomCode}?name={name}`.
3. The server assigns player IDs, starts the room loop, and broadcasts snapshots.
4. Each client transmits numbered input; the server accepts only the latest ordered intent.
5. When the chaser reaches the runner, the server awards a point, swaps roles, and resets positions.
6. At the time or score limit, the server broadcasts `Match complete` and the browser shows results.
