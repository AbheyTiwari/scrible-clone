from pydantic import BaseModel, Field
import uuid
import time


class StrokeBatch(BaseModel):
    stroke_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    points: list[tuple[float, float]]   # normalized 0-1 range
    color: str = "#000000"
    size: float = 4.0
    tool: str = "pen"  # "pen" | "eraser" | "fill"
    timestamp: float = Field(default_factory=time.time)


class ChatMessage(BaseModel):
    player_id: str
    player_name: str
    text: str
    is_correct: bool = False
    timestamp: float = Field(default_factory=time.time)
