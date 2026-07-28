# Decisions

## FastAPI owns the game state

FastAPI holds each active room in memory. The browser sends directional input only; it never has authority to send a position, tag, or score.

## One server instance for v1

Rooms are intentionally in memory because this is a two-player portfolio project. Both users must connect to the same FastAPI instance. Multi-instance scaling and shared room storage are out of scope.

## Phase 2 is deliberately unpredicted

The client renders the server state directly in this phase. Phase 3 will add predicted local movement, sequence acknowledgements, reconciliation, and remote interpolation on top of this correct baseline.
