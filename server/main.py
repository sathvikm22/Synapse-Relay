"""Authoritative FastAPI WebSocket server for Synapse Relay."""

from __future__ import annotations

import asyncio
import json
import random
import string
from collections import deque
from contextlib import suppress
from dataclasses import dataclass, field
from pathlib import Path
from time import monotonic
from typing import Literal

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[1]
TICK_RATE = 30
TICK_SECONDS = 1 / TICK_RATE
MOVE_PER_TICK = 8
WIDTH, HEIGHT = 1120, 650
PLAYER_RADIUS = 15
TAG_DISTANCE = PLAYER_RADIUS * 2.25
WIN_SCORE = 5
MAX_INPUTS_PER_SECOND = 90
MAX_MESSAGE_BYTES = 512
MAX_INPUT_SEQUENCE = 2_147_483_647
OBSTACLES = (
    (455, 226, 210, 28), (546, 358, 28, 165), (149, 154, 115, 27),
    (848, 457, 119, 28), (176, 459, 29, 95), (892, 114, 29, 96),
)


class CreateRoomRequest(BaseModel):
    name: str = Field(min_length=1, max_length=18)


@dataclass
class InputState:
    up: bool = False
    down: bool = False
    left: bool = False
    right: bool = False
    seq: int = 0


@dataclass
class Player:
    player_id: Literal["p1", "p2"]
    name: str
    x: int
    y: int
    spawn_x: int
    spawn_y: int
    chaser: bool
    score: int = 0
    ready: bool = False
    input: InputState = field(default_factory=InputState)
    input_timestamps: deque[float] = field(default_factory=deque)
    socket: WebSocket | None = None

    def snapshot(self) -> dict:
        return {
            "id": self.player_id,
            "name": self.name,
            "x": self.x,
            "y": self.y,
            "score": self.score,
            "chaser": self.chaser,
            "ready": self.ready,
            "lastProcessedSeq": self.input.seq,
        }


@dataclass
class Room:
    code: str
    players: dict[str, Player] = field(default_factory=dict)
    tick: int = 0
    running: bool = False
    timer: int = 90
    task: asyncio.Task | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


rooms: dict[str, Room] = {}
app = FastAPI(title="Synapse Relay", version="1.1.0")


def clean_name(name: str) -> str:
    return " ".join(name.strip().split())[:18] or "Player"


def new_room_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    while True:
        code = "".join(random.choice(alphabet) for _ in range(4))
        if code not in rooms:
            return code


def new_player(player_id: Literal["p1", "p2"], name: str) -> Player:
    if player_id == "p1":
        return Player(player_id, name, 175, 323, 175, 323, True)
    return Player(player_id, name, 941, 324, 941, 324, False)


def room_is_ready(room: Room) -> bool:
    """A match only advances after both connected players explicitly ready up."""
    return len(room.players) == 2 and all(player.ready for player in room.players.values())


def valid_input_message(message: dict) -> bool:
    """Keep the authoritative input contract narrow and type-safe."""
    sequence = message.get("seq")
    directions = ("up", "down", "left", "right")
    return (
        isinstance(sequence, int)
        and not isinstance(sequence, bool)
        and 0 <= sequence <= MAX_INPUT_SEQUENCE
        and all(isinstance(message.get(direction), bool) for direction in directions)
    )


def input_rate_allowed(player: Player) -> bool:
    """Allow short movement bursts while discarding WebSocket input floods."""
    now = monotonic()
    while player.input_timestamps and now - player.input_timestamps[0] >= 1:
        player.input_timestamps.popleft()
    if len(player.input_timestamps) >= MAX_INPUTS_PER_SECOND:
        return False
    player.input_timestamps.append(now)
    return True


def collides_with_obstacle(x: int, y: int) -> bool:
    for obstacle_x, obstacle_y, width, height in OBSTACLES:
        closest_x = max(obstacle_x, min(x, obstacle_x + width))
        closest_y = max(obstacle_y, min(y, obstacle_y + height))
        if (x - closest_x) ** 2 + (y - closest_y) ** 2 < (PLAYER_RADIUS + 2) ** 2:
            return True
    return False


def step_player(player: Player) -> None:
    input_state = player.input
    x_axis = int(input_state.right) - int(input_state.left)
    y_axis = int(input_state.down) - int(input_state.up)
    if not x_axis and not y_axis:
        return
    if x_axis and y_axis:
        x_step = 6 if x_axis > 0 else -6
        y_step = 6 if y_axis > 0 else -6
    else:
        x_step = x_axis * MOVE_PER_TICK
        y_step = y_axis * MOVE_PER_TICK
    candidate_x = max(PLAYER_RADIUS + 14, min(WIDTH - PLAYER_RADIUS - 14, player.x + x_step))
    candidate_y = max(PLAYER_RADIUS + 14, min(HEIGHT - PLAYER_RADIUS - 14, player.y + y_step))
    if not collides_with_obstacle(candidate_x, player.y):
        player.x = candidate_x
    if not collides_with_obstacle(player.x, candidate_y):
        player.y = candidate_y


def check_tag(room: Room) -> str | None:
    if len(room.players) != 2:
        return None
    chaser = next(player for player in room.players.values() if player.chaser)
    runner = next(player for player in room.players.values() if not player.chaser)
    if (chaser.x - runner.x) ** 2 + (chaser.y - runner.y) ** 2 > TAG_DISTANCE ** 2:
        return None
    chaser.score += 1
    chaser.chaser = False
    runner.chaser = True
    for player in room.players.values():
        player.x, player.y = player.spawn_x, player.spawn_y
        player.input = InputState(seq=player.input.seq)
    return f"{chaser.name} tagged {runner.name}"


def room_payload(room: Room, event: str | None = None) -> dict:
    payload = {
        "type": "state",
        "tick": room.tick,
        "timer": room.timer,
        "ready": room_is_ready(room),
        "playerCount": len(room.players),
        "players": {player_id: player.snapshot() for player_id, player in room.players.items()},
    }
    if event:
        payload["event"] = event
    return payload


async def broadcast(room: Room, payload: dict) -> None:
    failed_players: list[str] = []
    for player_id, player in room.players.items():
        if player.socket is None:
            continue
        try:
            await player.socket.send_json({**payload, "you": player_id, "roomCode": room.code})
        except RuntimeError:
            failed_players.append(player_id)
    for player_id in failed_players:
        room.players.pop(player_id, None)


async def run_room(room: Room) -> None:
    """Advance one in-memory room at a fixed 30 Hz tick rate."""
    try:
        while room.running:
            await asyncio.sleep(TICK_SECONDS)
            async with room.lock:
                if not room_is_ready(room):
                    await broadcast(room, room_payload(room, "Waiting for both players to ready up"))
                    continue
                room.tick += 1
                for player in room.players.values():
                    step_player(player)
                event = check_tag(room)
                if room.tick % TICK_RATE == 0:
                    room.timer = max(0, room.timer - 1)
                if room.timer == 0 or max(player.score for player in room.players.values()) >= WIN_SCORE:
                    room.running = False
                    event = event or "Match complete"
                await broadcast(room, room_payload(room, event))
    finally:
        room.task = None


async def start_room_if_needed(room: Room) -> None:
    if room.task is None:
        room.running = True
        room.task = asyncio.create_task(run_room(room), name=f"netcode-room-{room.code}")


@app.post("/api/rooms")
async def create_room(request: CreateRoomRequest) -> dict:
    room = Room(code=new_room_code())
    rooms[room.code] = room
    return {"roomCode": room.code, "hostName": clean_name(request.name)}


@app.get("/api/rooms/{room_code}")
async def get_room(room_code: str) -> dict:
    room = rooms.get(room_code.upper())
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found")
    return {"roomCode": room.code, "playerCount": len(room.players), "available": len(room.players) < 2}


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok", "activeRooms": len(rooms), "tickRate": TICK_RATE}


@app.websocket("/ws/{room_code}")
async def game_socket(websocket: WebSocket, room_code: str) -> None:
    room = rooms.get(room_code.upper())
    if room is None:
        await websocket.accept()
        await websocket.send_json({"type": "error", "message": "Room not found"})
        await websocket.close(code=4404)
        return
    name = clean_name(websocket.query_params.get("name", "Player"))
    await websocket.accept()
    async with room.lock:
        available_id = next((player_id for player_id in ("p1", "p2") if player_id not in room.players), None)
        if available_id is None:
            await websocket.send_json({"type": "error", "message": "Room is full"})
            await websocket.close(code=4409)
            return
        player = new_player(available_id, name)
        player.socket = websocket
        room.players[available_id] = player
        await start_room_if_needed(room)
        await broadcast(room, room_payload(room, f"{name} connected"))
    try:
        while True:
            raw_message = await websocket.receive_text()
            if len(raw_message) > MAX_MESSAGE_BYTES:
                await websocket.send_json({"type": "error", "message": "Message too large"})
                continue
            try:
                message = json.loads(raw_message)
            except json.JSONDecodeError:
                await websocket.send_json({"type": "error", "message": "Malformed message ignored"})
                continue
            if not isinstance(message, dict):
                await websocket.send_json({"type": "error", "message": "Invalid message ignored"})
                continue
            message_type = message.get("type")
            if message_type == "ping":
                await websocket.send_json({"type": "pong", "id": message.get("id")})
                continue
            if message_type == "ready":
                if not isinstance(message.get("ready"), bool):
                    await websocket.send_json({"type": "error", "message": "Ready state must be true or false"})
                    continue
                async with room.lock:
                    current = room.players.get(player.player_id)
                    if current is None:
                        continue
                    current.ready = message["ready"]
                    event = f"{current.name} is ready" if current.ready else f"{current.name} is waiting"
                    if room_is_ready(room):
                        event = "Both players ready — match starting"
                    await broadcast(room, room_payload(room, event))
                continue
            if message_type != "input":
                continue
            async with room.lock:
                current = room.players.get(player.player_id)
                if current is None or not room_is_ready(room):
                    continue
                if not valid_input_message(message) or not input_rate_allowed(current):
                    continue
                sequence = message["seq"]
                if sequence < current.input.seq:
                    continue
                current.input = InputState(
                    up=bool(message.get("up")), down=bool(message.get("down")),
                    left=bool(message.get("left")), right=bool(message.get("right")),
                    seq=sequence,
                )
    except WebSocketDisconnect:
        pass
    finally:
        async with room.lock:
            disconnected = room.players.pop(player.player_id, None)
            if disconnected:
                await broadcast(room, room_payload(room, f"{disconnected.name} disconnected"))
            if not room.players:
                room.running = False
                rooms.pop(room.code, None)


app.mount("/css", StaticFiles(directory=ROOT / "css"), name="css")
app.mount("/js", StaticFiles(directory=ROOT / "js"), name="js")


@app.head("/", include_in_schema=False)
async def index_head() -> Response:
    """Answer platform health probes without generating a 405 log entry."""
    return Response(status_code=200)


@app.get("/favicon.ico", include_in_schema=False)
async def favicon() -> Response:
    """Silence the browser's automatic favicon request until branded art is added."""
    return Response(status_code=204)


@app.get("/", include_in_schema=False)
async def index() -> FileResponse:
    return FileResponse(ROOT / "index.html", headers={"Cache-Control": "no-store"})
