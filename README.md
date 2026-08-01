# Synapse Relay

> **Authoritative Multiplayer Netcode Lab** — a real-time, browser-based two-player tag game that makes modern multiplayer networking concepts visible and testable.

Synapse Relay is a networking portfolio project built around one practical question: *how can a game feel instant for each player while the server remains the final source of truth?* It answers that question with an authoritative FastAPI WebSocket server, a Canvas-based browser client, explicit lobby readiness, prediction, smooth reconciliation, interpolation, input protection, and a built-in network-condition simulator.

## System architecture

```mermaid
flowchart LR
    P1["Player 1 browser\nWASD input"]
    P2["Player 2 browser\nArrow-key input"]
    C1["Canvas client\nPrediction + reconciliation"]
    C2["Canvas client\nInterpolation + rendering"]
    WS["WebSocket transport\nReady state + numbered input"]
    API["FastAPI service\nREST rooms + static files"]
    LOOP["Authoritative room loop\n30 ticks per second"]
    RULES["Game rules\nMovement · collision · tag · score"]
    STATE["State snapshots\nPosition · score · role · ready · timer"]

    P1 --> C1
    P2 --> C2
    C1 --> WS
    C2 --> WS
    WS --> API
    API --> LOOP
    LOOP --> RULES
    RULES --> STATE
    STATE --> API
    API --> WS
    WS --> C1
    WS --> C2
```

### How a movement action works

1. The browser immediately predicts movement after a player presses a key, so controls feel responsive.
2. It sends only directional input and a sequence number over WebSocket — never a final position or score.
3. The FastAPI server processes the latest valid input in its fixed 30 Hz game loop.
4. Both players must explicitly ready up; only then does the server advance the match loop.
5. The server applies collision, tag, score, and time rules, then broadcasts an authoritative snapshot.
6. The local player reconciles from the acknowledged sequence number with a decaying visual correction; the remote player is interpolated between snapshots for smooth motion.

This design keeps the game responsive under latency while ensuring both browsers converge on the same official result.

## What it demonstrates

- A polished monochrome UI built with HTML, CSS, vanilla JavaScript, and Canvas 2D
- Two-player rooms with shareable four-character room codes
- Live lobby presence and explicit two-player ready gate before the match can begin
- Real-time WebSocket play with a 30 Hz server simulation loop
- Obstacles, collision detection, role swapping on a tag, scoring, and a timed match
- Client-side prediction with smooth, decaying reconciliation corrections for the local player
- Snapshot interpolation for the remote player
- Latency, jitter, and packet-loss simulation plus live network metrics
- Reconnect handling and server-side rejection of out-of-order input
- Strict WebSocket input validation, 512-byte message bounds, and a 90-inputs/second per-player limit
- Live match-performance dashboard for average RTT, simulated loss, reconciliation count, and average prediction error
- On-screen touch D-pad for phone and tablet players, alongside desktop keyboard controls

## Why the server is authoritative

Clients are intentionally treated as untrusted. A browser can request movement, but it cannot decide that it passed through an obstacle, tagged another player, or earned a point. The server applies those rules once and distributes the same result to both players. This is the core fairness and consistency model used by real-time multiplayer games.

## Technology choices

| Area | Choice | Why |
| --- | --- | --- |
| Frontend | HTML, CSS, JavaScript ES modules, Canvas | Fast to understand and easy to explain without a framework abstraction. |
| Backend | FastAPI and Uvicorn | Python-first API and first-class WebSocket support. |
| Multiplayer model | Authoritative server at 30 ticks/sec | The server owns the final state, preventing clients from deciding their own position or score. |
| Deployment | Docker, Render, optional Cloudflare proxy | One service serves both browser files and WebSockets from the same origin. |

## Run locally

Install the Python dependencies once:

```bash
python3 -m pip install -r requirements.txt
```

Start the app from the repository root:

```bash
python3 -m uvicorn server.main:app --reload --port 8000
```

Open `http://localhost:8000`. Create a room in one browser window and join that code in a second browser profile, device, or incognito window.

- Player 1 uses **WASD**.
- Player 2 uses **arrow keys**.

The landing page can also run a local visual demo before a room is created.

## Validate it

```bash
npm test
```

This runs the browser movement-contract test and FastAPI HTTP/WebSocket protocol tests. The tests verify room creation, the ready gate, WebSocket ping/pong, input validation/rate limiting, and that delayed input cannot overwrite newer input. See [the testing guide](docs/testing-guide.md) for a two-person manual test script.

## Deploy it

The included `Dockerfile` and `render.yaml` deploy the complete application as one Docker-backed web service. This is important: the Canvas files, REST endpoints, and WebSocket endpoint stay on the same domain, so no cross-origin configuration is needed.

Use [the deployment guide](docs/deployment.md) for the Render and Cloudflare steps.

## Design decisions at a glance

| Challenge | Synapse Relay approach | Result |
| --- | --- | --- |
| Input delay | Client-side prediction | The local token moves immediately. |
| Server correction | Sequence-based reconciliation | The client replays only input the server has not acknowledged. |
| Remote-player jitter | Snapshot interpolation | Other players appear smooth despite uneven packet arrival. |
| Local correction snap | Decaying visual correction offset | Reconciliation is visible but no longer abrupt. |
| Match coordination | Server-backed ready flags | The tick loop starts only when both players are present and ready. |
| Delayed/reordered messages | Monotonic input sequence numbers | Older input cannot replace newer server state. |
| Flooded or malformed input | Type checks, size bound, and 90 msg/s player limit | The authoritative loop stays protected from invalid client traffic. |
| Testing difficult networks | Latency, jitter, and loss simulator | Networking behaviour can be demonstrated live. |
| Network observability | Per-match telemetry dashboard | RTT, loss, reconciliation count, and prediction error are measurable. |

## Project map

```text
css/                  responsive monochrome interface
js/                   Canvas game, transport simulator, client simulation contract
server/               FastAPI routes, WebSocket server, authoritative game loop
tests/                client and server automated checks
docs/                 architecture, protocol, testing, deployment, interview notes
logs/phases/          implementation and issue logs for each phase
```

## Documentation

- [Architecture](docs/architecture.md)
- [WebSocket protocol](docs/protocol.md)
- [Manual testing guide](docs/testing-guide.md)
- [Deployment guide](docs/deployment.md)
- [Interview guide](docs/interview-guide.md)
- [Phase-by-phase documentation](docs/phases)

## Future production improvements

For a production-scale version, I would move room state from memory to Redis, add authentication, introduce matchmaking, persist match history, and support multiple WebSocket workers with shared state.

## Known scope limits

This is intentionally an interview-scale project. Rooms live in server memory, so they reset when the service restarts and do not work across multiple backend instances. A production-scale next step would add Redis for shared room state and a matchmaker/persistence service.
