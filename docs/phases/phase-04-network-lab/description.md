# Phase 4 - Network laboratory and resilience

## Scope

Turn the real multiplayer room into an inspectable network laboratory. The controls must affect the actual application message path, rather than only changing display values.

## Delivery

- Per-client, application-level simulation of latency (0-500 ms), jitter (0-200 ms), and loss (0-20%).
- Simulated delay is split across the outgoing and incoming paths so the latency control approximates round-trip latency.
- Every input, state snapshot, and ping/pong response passes through the simulator.
- Packet loss means dropping selected application messages. WebSocket/TCP itself remains reliable and ordered.
- A ping/pong message provides live RTT measurements.
- Debug panel metrics show pending inputs, observed simulated loss, actual RTT, sequence, server tick, and prediction error.
- Socket close states stop input capture and attempt up to three automatic reconnects, unless the user deliberately leaves.
- The server ignores lower sequence-number inputs that arrive late after jitter reorders application messages.

## Acceptance criteria

1. Adjusting a simulation control changes the live client transport configuration.
2. RTT is measured with ping/pong, not inferred from the slider value.
3. Input and snapshot loss is observable without breaking the WebSocket connection.
4. An old, jitter-delayed input cannot override a newer server input state.
5. A connection close transitions to recovery rather than treating it as local-demo mode.
