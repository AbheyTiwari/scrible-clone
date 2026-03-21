from pydantic import BaseModel, Field
import uuid
import time


class Player(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    score: int = 0
    is_connected: bool = True
    has_guessed: bool = False  # resets each round
    joined_at: float = Field(default_factory=time.time)
