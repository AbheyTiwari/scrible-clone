from fastapi import WebSocket
import asyncio
import logging

logger = logging.getLogger(__name__)


class ConnectionManager:
    """
    Transport layer only — stores WebSocket connections, routes messages.
    No game logic here.
    """

    def __init__(self):
        # room_id → list of WebSocket
        self._room_connections: dict[str, list[WebSocket]] = {}
        # player_id → WebSocket
        self._player_socket: dict[str, WebSocket] = {}

    async def connect(self, ws: WebSocket, room_id: str, player_id: str):
        await ws.accept()
        if room_id not in self._room_connections:
            self._room_connections[room_id] = []
        self._room_connections[room_id].append(ws)
        self._player_socket[player_id] = ws
        logger.info(f"Player {player_id} connected to room {room_id}")

    def disconnect(self, ws: WebSocket, room_id: str, player_id: str):
        if room_id in self._room_connections:
            try:
                self._room_connections[room_id].remove(ws)
            except ValueError:
                pass
        self._player_socket.pop(player_id, None)
        logger.info(f"Player {player_id} disconnected from room {room_id}")

    async def broadcast_to_room(self, room_id: str, message: dict, exclude_player_id: str | None = None):
        """Broadcast a JSON message to all connections in a room."""
        connections = self._room_connections.get(room_id, [])
        exclude_ws = self._player_socket.get(exclude_player_id) if exclude_player_id else None
        dead = []
        for ws in connections:
            if ws is exclude_ws:
                continue
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.warning(f"Failed to send to ws in room {room_id}: {e}")
                dead.append(ws)
        for ws in dead:
            try:
                self._room_connections[room_id].remove(ws)
            except ValueError:
                pass

    async def send_to_player(self, player_id: str, message: dict):
        """Send a JSON message to a specific player."""
        ws = self._player_socket.get(player_id)
        if ws:
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.warning(f"Failed to send to player {player_id}: {e}")

    def room_connection_count(self, room_id: str) -> int:
        return len(self._room_connections.get(room_id, []))
