# Phase 2 - Authoritative FastAPI multiplayer

## Scope

Replace the Phase 1 local-only room flow with a real FastAPI WebSocket server. The server owns room membership, positions, collision, tag confirmation, scoring, role swaps, timer, and match completion.

## Protocol

- `POST /api/rooms` creates an in-memory room and returns a four-character room code.
- `GET /api/rooms/{code}` validates a room before a player joins.
- `WS /ws/{code}?name={callsign}` assigns the first two connected clients to `p1` and `p2`.
- Clients send input flags and a sequence number; they never send positions.
- The server broadcasts 30 Hz state snapshots with authoritative player state and each player's last processed sequence number.

## Acceptance criteria

1. Two browser clients can create, join, and open the same room.
2. The server assigns player slots and rejects a third client.
3. The server applies movement, boundaries, obstacle collision, tags, score, and roles.
4. Disconnects are communicated to the remaining client.
