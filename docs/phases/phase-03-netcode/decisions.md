# Decisions

## Identical movement contracts across JavaScript and Python

Client and server cannot import the same source file because the chosen stack is vanilla JavaScript plus FastAPI. The client module `js/simulation.js` and `server/main.py` therefore use the same documented rules: integer positions, 8 units per cardinal tick, 6 units per diagonal axis, identical world bounds, and circle-vs-rectangle obstacle checks.

## Input records, never positions

Clients send `{ seq, up, down, left, right }`. The server snapshot carries `lastProcessedSeq`, which determines exactly which client inputs are safe to discard during reconciliation.

## Receipt-time interpolation

The client buffers remote snapshots using their browser receipt time and renders roughly 100 ms behind the most recent state. This is sufficient for the v1 WebSocket demo; server-time synchronization and clock-offset estimation are intentionally out of scope.
