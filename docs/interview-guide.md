# Interview guide

## 30-second explanation

“Synapse Relay is a two-player browser tag game built with vanilla JavaScript Canvas and a FastAPI WebSocket backend. The backend is authoritative and runs the game at 30 ticks per second, so clients only send input, not positions. On the client I added prediction, reconciliation using input sequence numbers, and interpolation for the other player. I also built a latency, jitter, and packet-loss lab so the networking decisions can be demonstrated live.”

## Likely questions

### Why FastAPI and vanilla JavaScript instead of React and Node?

The project goal was a clear, explainable real-time system within three days. Vanilla JavaScript keeps rendering, input, and WebSocket behaviour visible in a small codebase. FastAPI provides WebSocket support and keeps the backend in Python. The architectural networking ideas are the same regardless of framework.

### Why is the server authoritative?

If the browser could submit a final coordinate or score, it could cheat or drift from the other browser. The server accepts directional input, applies collision/tag rules, and broadcasts the official state. Both players therefore converge on the same result.

### What is client-side prediction?

Waiting for a server snapshot before moving makes controls feel delayed. The local browser moves immediately using the same movement rules as the server, then later corrects itself if the authoritative snapshot differs.

### What is reconciliation?

Every input has a sequence number. A server snapshot says which sequence it processed. The client resets to that server position, discards acknowledged input, then reapplies only later input. This avoids permanently fighting the authoritative state.

### How did you avoid visible correction snaps?

After reconciliation, I keep the authoritative simulation coordinate but retain the difference between the previous rendered position and the corrected position as a short visual offset. That offset decays exponentially over a few frames, so correctness is preserved without a jarring visual jump.

### Why interpolate the remote player?

Server snapshots arrive at uneven times. Rendering a short distance behind the newest snapshots lets the browser draw smooth intermediate positions rather than visibly jumping between packets.

### How do you handle packet reordering?

The server ignores an input whose sequence is lower than the latest accepted sequence. That prevents a delayed “move left” message from overriding a newer “move right” message.

### How do you coordinate a match start?

Both browsers connect to the lobby first, so each user can see the opponent join. Each player then sends an explicit ready message; the fixed-tick game loop remains paused until both ready flags are true. This removes ambiguity about whether a player is connected versus actually prepared to play.

### How do you protect the WebSocket endpoint?

The server accepts only small JSON objects that match the input contract: a bounded integer sequence number and four boolean direction flags. It silently discards invalid or out-of-order messages and caps each player at 90 input messages per second, which is above the normal 30 Hz client stream but blocks simple flooding.

### What do you measure during a match?

The performance dashboard records average round-trip time, simulated packet loss, reconciliation count, and average prediction error. These metrics make the effects of latency, jitter, and correction observable during a live demo.

### What would you improve next?

Move in-memory rooms to Redis, add authentication and rate limits, use a matchmaker, persist match history, add observability, and run multiple WebSocket workers with shared state.
