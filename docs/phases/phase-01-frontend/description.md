# Phase 1 - Foundation and visual frontend

## Scope

Build a framework-free frontend for Netcode Arena: landing, lobby, local game demo, result view, Canvas arena, responsive visual system, local two-player movement, and a non-networked debug-panel prototype.

## Deliverables

- HTML/CSS/vanilla JavaScript ES module application.
- Premium midnight-lab visual system using cyan, coral, violet, amber, and deep indigo.
- Canvas arena with six deterministic rectangular obstacles.
- Local WASD and arrow-key movement, boundaries, collision, tagging, scoring, timer, and rematch.
- Navigation between Landing, Lobby, Game, and Result views.
- Mock network metrics and controls that will bind to FastAPI networking in later phases.

## Acceptance criteria

1. The site runs from a static HTTP server.
2. The local game demo accepts both player control schemes simultaneously.
3. Players cannot leave the arena or pass through obstacles.
4. A tag changes roles, awards a point, and resets positions.
5. The interface is usable at desktop and mobile widths.
