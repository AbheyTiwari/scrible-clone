from typing import Literal, Optional, List, Any
from pydantic import BaseModel, Field

# ── Base Enums & Types ──
DrawTool = Literal["pen", "eraser", "fill"]

# ── Client-to-Server Event Payloads ──
class JoinRoomPayload(BaseModel):
    room_id: str
    player_name: str

class StartGamePayload(BaseModel):
    pass

class StrokeStartPayload(BaseModel):
    x: float
    y: float
    color: str
    size: float
    tool: DrawTool

class StrokeMovePayload(BaseModel):
    points: List[List[float]] = Field(..., description="Array of [x, y] coordinates")

class StrokeEndPayload(BaseModel):
    pass

class ClearCanvasPayload(BaseModel):
    pass

class FillPayload(BaseModel):
    x: float
    y: float
    color: str

class ChatMessagePayload(BaseModel):
    text: str

class WordChosenPayload(BaseModel):
    word: str

class UndoPayload(BaseModel):
    pass

class NextTurnPayload(BaseModel):
    pass

class RestartGamePayload(BaseModel):
    pass

# ── Universal Inbound Envelope ──
class InboundWSMessage(BaseModel):
    type: str
    payload: Any = Field(default_factory=dict)

# ── Server-to-Client Error Payload ──
class ErrorPayload(BaseModel):
    message: str
    code: str
