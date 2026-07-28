# Phase 5 decisions

## Deploy one service, not separate static and API hosts

FastAPI serves the frontend and WebSocket endpoint from the same domain. This removes CORS setup and avoids hard-coding a backend URL. It also means the existing socket URL automatically becomes secure `wss` when the deployed site is opened over HTTPS.

## Use Render for the runnable service and Cloudflare for the domain/proxy

Cloudflare Pages is static hosting and does not run a standard FastAPI/Uvicorn WebSocket process. A Docker-capable host runs the application; Cloudflare can still provide the final custom domain and proxy.

## Use standard-library `unittest` for server tests

The server tests use FastAPI’s existing `TestClient` with Python `unittest`. This keeps the test setup lightweight and avoids adding another test framework only for two high-value API/protocol checks.

## Record real issues only

The Phase 5 issue log documents the prediction-contract mismatch found during the final alignment pass. No artificial errors were added simply to populate the log.
