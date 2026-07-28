# Decisions

## Application-level loss rather than TCP packet loss

WebSocket runs over TCP, so the browser cannot directly drop a TCP packet. This project deliberately drops chosen input, state, and ping/pong application messages after the WebSocket delivers them. That produces a controllable demonstration of missing snapshots and late acknowledgement while accurately documenting the transport limitation.

## Per-client simulation

Simulation is applied by each browser client. This lets either player independently demonstrate a poor network path without slowing the authoritative FastAPI room tick for both users.

## Input ordering guard

Jitter can release a delayed application input after a newer one. The FastAPI server now rejects any input whose sequence number is lower than its latest accepted sequence. The client is already designed to reconcile against that authoritative acknowledgement.

## Bounded reconnect attempts

Automatic reconnect is limited to three attempts. It is a demo-friendly recovery path, not a guarantee of session persistence or a production reconnection service.
