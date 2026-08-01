"""Black-box checks for the FastAPI room API and WebSocket protocol."""

import unittest

from fastapi.testclient import TestClient

from server.main import (
    MAX_INPUTS_PER_SECOND,
    app,
    input_rate_allowed,
    new_player,
    rooms,
    valid_input_message,
)


class ServerTestCase(unittest.TestCase):
    def setUp(self) -> None:
        rooms.clear()
        self.client = TestClient(app)

    def tearDown(self) -> None:
        rooms.clear()

    def test_health_and_room_lookup(self) -> None:
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")
        self.assertEqual(health.json()["tickRate"], 30)

        created = self.client.post("/api/rooms", json={"name": "  Ada  Lovelace "})
        self.assertEqual(created.status_code, 200)
        payload = created.json()
        self.assertEqual(payload["hostName"], "Ada Lovelace")
        self.assertEqual(len(payload["roomCode"]), 4)

        lookup = self.client.get(f"/api/rooms/{payload['roomCode']}")
        self.assertEqual(lookup.status_code, 200)
        self.assertTrue(lookup.json()["available"])

    def test_websocket_ready_gate_ping_and_newest_input_wins(self) -> None:
        room_code = self.client.post("/api/rooms", json={"name": "Host"}).json()["roomCode"]

        with self.client.websocket_connect(f"/ws/{room_code}?name=Host") as first:
            first.receive_json()  # Host joined state.
            with self.client.websocket_connect(f"/ws/{room_code}?name=Guest") as second:
                first.receive_json()  # Guest joined state for player one.
                second.receive_json()  # Guest joined state for player two.
                first.send_json({"type": "ready", "ready": True})
                second.send_json({"type": "ready", "ready": True})

                match_ready = False
                for _ in range(12):
                    message = first.receive_json()
                    if message["type"] == "state" and message["ready"]:
                        match_ready = True
                        break
                self.assertTrue(match_ready)

                first.send_json({"type": "input", "seq": 2, "up": False, "down": False, "left": False, "right": True})
                first.send_json({"type": "input", "seq": 1, "up": False, "down": False, "left": True, "right": False})
                first.send_json({"type": "ping", "id": "health-check"})

                saw_pong = False
                latest_state = None
                for _ in range(24):
                    message = first.receive_json()
                    if message["type"] == "pong":
                        saw_pong = message["id"] == "health-check"
                    if message["type"] == "state" and message["players"]["p1"]["lastProcessedSeq"] == 2:
                        latest_state = message
                    if saw_pong and latest_state is not None:
                        break

                self.assertTrue(saw_pong)
                self.assertIsNotNone(latest_state)
                host = latest_state["players"]["p1"]
                self.assertEqual(host["lastProcessedSeq"], 2)
                self.assertGreater(host["x"], 175)

    def test_input_contract_rejects_invalid_and_flooded_messages(self) -> None:
        valid = {"type": "input", "seq": 1, "up": False, "down": False, "left": False, "right": True}
        self.assertTrue(valid_input_message(valid))
        self.assertFalse(valid_input_message({**valid, "seq": "1"}))
        self.assertFalse(valid_input_message({**valid, "right": 1}))
        self.assertFalse(valid_input_message({**valid, "seq": -1}))

        player = new_player("p1", "Rate test")
        for _ in range(MAX_INPUTS_PER_SECOND):
            self.assertTrue(input_rate_allowed(player))
        self.assertFalse(input_rate_allowed(player))


if __name__ == "__main__":
    unittest.main()
