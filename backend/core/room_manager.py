import random
import logging
from typing import Optional
from models.player import Player
from models.room import Room, RoomStatus

logger = logging.getLogger(__name__)


class RoomManager:
    """
    Business logic layer — manages rooms & player roster.
    Has no knowledge of WebSocket connections.
    """

    def __init__(self):
        self._rooms: dict[str, Room] = {}

    def create_room(self, host: Player, is_private: bool = False, max_players: int = 8,
                    rounds: int = 3, draw_time: int = 80, word_count: int = 3, hint_count: int = 2) -> Room:
        room = Room(
            host_id=host.id,
            is_private=is_private,
            max_players=max_players,
            rounds=rounds,
            draw_time=draw_time,
            word_count=word_count,
            hint_count=hint_count,
        )
        room.players[host.id] = host
        self._rooms[room.id] = room
        logger.info(f"Room {room.id} created by {host.id}")
        return room

    def join_room(self, room_id: str, player: Player) -> tuple[bool, str]:
        room = self._rooms.get(room_id)
        if not room:
            return False, "Room not found"
        if room.status != RoomStatus.LOBBY:
            # Allow reconnect if player already exists
            if player.id in room.players:
                room.players[player.id].is_connected = True
                logger.info(f"Player {player.id} reconnected to room {room_id}")
                return True, "reconnected"
            return False, "Game already in progress"
        if len(room.players) >= room.max_players:
            return False, "Room is full"
        room.players[player.id] = player
        logger.info(f"Player {player.id} joined room {room_id}")
        return True, "joined"

    def leave_room(self, room_id: str, player_id: str):
        room = self._rooms.get(room_id)
        if not room:
            return
        if player_id in room.players:
            if room.status != RoomStatus.LOBBY:
                # Mid-game: mark as disconnected, keep slot
                room.players[player_id].is_connected = False
            else:
                del room.players[player_id]
                # If host left, transfer host
                if player_id == room.host_id and room.players:
                    room.host_id = next(iter(room.players))
        # Clean up empty room
        if not room.players:
            del self._rooms[room_id]
            logger.info(f"Room {room_id} deleted — no players left")

    def reconnect_player(self, room_id: str, player_id: str) -> bool:
        room = self._rooms.get(room_id)
        if room and player_id in room.players:
            room.players[player_id].is_connected = True
            return True
        return False

    def get_room(self, room_id: str) -> Optional[Room]:
        return self._rooms.get(room_id)

    def get_public_rooms(self) -> list[Room]:
        return [r for r in self._rooms.values() if not r.is_private and r.status == RoomStatus.LOBBY]

    def set_draw_order(self, room_id: str):
        """Shuffle players once at game start. Never re-evaluate later."""
        room = self._rooms.get(room_id)
        if room:
            ids = list(room.players.keys())
            random.shuffle(ids)
            room.draw_order = ids
