# Decisions

## Vanilla JavaScript modules

The frontend uses browser-native ES modules instead of React or TypeScript so the entire client is explainable without framework-specific concepts.

## Canvas for the arena

Canvas keeps the game renderer, grid, trails, token animation, and obstacle visualisation in one controlled render loop. The surrounding interface remains semantic HTML and CSS.

## Future FastAPI boundary

The Phase 1 mock state is local. Phase 2 will replace room and player state with FastAPI WebSocket messages while preserving the renderer and input control model.

## Deterministic obstacle layout

The six rectangular obstacles avoid physics-engine complexity. The same simple collision rules can be recreated in Python and JavaScript for client prediction and server authority.
