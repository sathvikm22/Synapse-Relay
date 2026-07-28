# Phase 3 issues and fixes

## Inputs accumulated while the room was waiting

- **Symptom:** the first client generated many pending input sequence records while it waited for a second player.
- **Cause:** client input capture started as soon as the WebSocket connected, although the server did not advance the room until both players were present.
- **Fix:** input capture now begins only after the server snapshot marks the room `ready`.
- **Verification:** the waiting-room client maintains sequence `000`; it starts producing sequenced inputs only when both players connect.
