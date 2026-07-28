# Phase 3 - Prediction, reconciliation, and interpolation

## Scope

Build the client netcode layer on top of the Phase 2 authoritative FastAPI server. The local player responds immediately, server snapshots acknowledge inputs, and the remote player is rendered from an interpolation buffer instead of snapping to each incoming state.

## Delivery

- A browser-native simulation module for deterministic, integer-tick movement and collision.
- A documented equivalent Python movement implementation on the authoritative server.
- 30 Hz client input capture with monotonically increasing sequence numbers.
- Local prediction using a pending-input buffer.
- Snapshot reconciliation: apply server state, discard acknowledged inputs, then replay remaining input records.
- A 100 ms remote snapshot interpolation buffer.
- Live pending input sequence and prediction-error metrics in the existing debug panel.

## Acceptance criteria

1. The server snapshot contains the last input sequence it processed for each player.
2. A client retains only inputs newer than its acknowledged sequence.
3. Replaying retained inputs uses exactly the same movement contract as normal predicted movement.
4. The remote token is rendered from two surrounding snapshots when interpolation is enabled.
5. Prediction, reconciliation, and interpolation can each be toggled for demonstration.
