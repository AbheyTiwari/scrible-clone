from pydantic import BaseModel, Field
from enum import Enum
from typing import Optional
from .player import Player
import uuid


class RoomStatus(str, Enum):
    LOBBY = "lobby"
    WORD_SELECT = "word_select"
    DRAWING = "drawing"
    ROUND_END = "round_end"
    GAME_END = "game_end"


class Room(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    host_id: str
    is_private: bool = False
    max_players: int = 8
    rounds: int = 3
    draw_time: int = 80  # seconds
    word_count: int = 3   # how many word choices drawer gets
    hint_count: int = 2   # max hints to reveal during drawing
    players: dict[str, Player] = Field(default_factory=dict)
    status: RoomStatus = RoomStatus.LOBBY
    current_round: int = 0
    current_drawer_id: Optional[str] = None
    draw_order: list[str] = Field(default_factory=list)  # player_ids in shuffled order
    current_word: Optional[str] = None
    word_options: list[str] = Field(default_factory=list)  # choices shown to drawer
    round_start_time: Optional[float] = None
    hint_revealed: list[int] = Field(default_factory=list)  # indices of revealed letters
