# Phase 5 decisions

## Deploy one service, not separate static and API hosts

FastAPI serves the frontend and WebSocket endpoint from the same domain. This removes CORS setup and avoids hard-coding a backend URL. It also means the existing socket URL automatically becomes secure `wss` when the deployed site is opened over HTTPS.

## Use Render for the runnable service and Cloudflare for the domain/proxy

Cloudflare Pages is static hosting and does not run a standard FastAPI/Uvicorn WebSocket process. A Docker-capable host runs the application; Cloudflare can still provide the final custom domain and proxy.

## Use standard-library `unittest` for server tests

The server tests use FastAPI’s existing `TestClient` with Python `unittest`. This keeps the test setup lightweight and avoids adding another test framework only for two high-value API/protocol checks.

## Record real issues only

The Phase 5 issue log documents the prediction-contract mismatch found during the final alignment pass. No artificial errors were added simply to populate the log.

## Keep lobby state inside the existing authoritative room

The ready system uses the same WebSocket room as gameplay rather than a second matchmaking service. This keeps the demo small and makes opponent presence, readiness, and game authority part of one understandable state machine.

## Smooth correction visually, not authoritatively

The browser still resets its internal simulation to the server snapshot and replays unacknowledged input. Only the rendered position receives a decaying offset. This keeps server convergence correct while making corrections look polished.

## Set the input limit above normal gameplay traffic

The server accepts at most 90 input messages per second per player. The normal client sends at 30 Hz, so the cap allows short scheduling bursts while limiting simple message floods without adding external infrastructure.
