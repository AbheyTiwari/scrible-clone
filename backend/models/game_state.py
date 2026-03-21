from pydantic import BaseModel
from typing import Optional
from .player import Player
from .room import RoomStatus


class GameState(BaseModel):
    room_id: str
    status: RoomStatus
    current_round: int
    total_rounds: int
    current_drawer_id: Optional[str] = None
    current_word: Optional[str] = None     # only sent to drawer
    current_hint: Optional[str] = None    # "_ _ _ _" for guessers
    time_remaining: int = 0
    players: list[Player] = []
    round_start_time: Optional[float] = None
    draw_time: int = 80
