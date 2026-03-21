import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from config import CORS_ORIGINS
from core.connection_manager import ConnectionManager
from core.room_manager import RoomManager
from core.game_engine import GameEngine
from core.stroke_broadcaster import StrokeBroadcaster
from core.word_service import WordService
from handlers.ws_handler import WSHandler
from models.player import Player
from db.database import init_db

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ── Singletons ──────────────────────────────────────────────────────────────
connection_manager = ConnectionManager()
room_manager = RoomManager()
word_service = WordService()
stroke_broadcaster = StrokeBroadcaster()
game_engine = GameEngine(room_manager, word_service)
ws_handler = WSHandler(connection_manager, room_manager, game_engine, stroke_broadcaster)


# ── Lifespan ─────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    logger.info("Database initialized")
    yield
    logger.info("Shutting down")


app = FastAPI(title="Skribbl Clone API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── HTTP Endpoints ────────────────────────────────────────────────────────────

class CreateRoomRequest(BaseModel):
    player_name: str
    is_private: bool = False
    max_players: int = 8
    rounds: int = 3
    draw_time: int = 80
    word_count: int = 3   # 1-5 word choices for drawer
    hint_count: int = 2   # 0-5 hints revealed during draw


class JoinRoomRequest(BaseModel):
    player_name: str
    player_id: str | None = None


class RoomListResponse(BaseModel):
    id: str
    host_id: str
    player_count: int
    max_players: int
    status: str
    rounds: int
    draw_time: int


class RoomDetailResponse(BaseModel):
    id: str
    host_id: str
    status: str
    players: list[dict]
    max_players: int
    rounds: int
    current_round: int
    draw_time: int
    word_count: int
    hint_count: int
    is_private: bool


class CreateRoomResponse(BaseModel):
    room_id: str
    player_id: str


class JoinRoomResponse(BaseModel):
    room_id: str
    player_id: str
    message: str


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/rooms", response_model=list[RoomListResponse])
async def list_rooms():
    rooms = room_manager.get_public_rooms()
    return [
        {
            "id": r.id,
            "host_id": r.host_id,
            "player_count": len(r.players),
            "max_players": r.max_players,
            "status": r.status,
            "rounds": r.rounds,
            "draw_time": r.draw_time,
        }
        for r in rooms
    ]


@app.post("/rooms", response_model=CreateRoomResponse)
async def create_room(body: CreateRoomRequest):
    player_id = str(uuid.uuid4())
    host = Player(id=player_id, name=body.player_name)
    room = room_manager.create_room(
        host=host,
        is_private=body.is_private,
        max_players=body.max_players,
        rounds=body.rounds,
        draw_time=body.draw_time,
        word_count=body.word_count,
        hint_count=body.hint_count,
    )
    return {"room_id": room.id, "player_id": player_id}


@app.post("/rooms/{room_id}/join", response_model=JoinRoomResponse)
async def join_room(room_id: str, body: JoinRoomRequest):
    player_id = body.player_id or str(uuid.uuid4())
    player = Player(id=player_id, name=body.player_name)
    success, msg = room_manager.join_room(room_id, player)
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"room_id": room_id, "player_id": player_id, "message": msg}


@app.get("/rooms/{room_id}", response_model=RoomDetailResponse)
async def get_room(room_id: str):
    room = room_manager.get_room(room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return {
        "id": room.id,
        "host_id": room.host_id,
        "status": room.status,
        "players": [p.model_dump() for p in room.players.values()],
        "max_players": room.max_players,
        "rounds": room.rounds,
        "current_round": room.current_round,
        "draw_time": room.draw_time,
        "word_count": room.word_count,
        "hint_count": room.hint_count,
        "is_private": room.is_private,
    }


# ── WebSocket Endpoint ────────────────────────────────────────────────────────

@app.websocket("/ws/{room_id}/{player_id}")
async def websocket_endpoint(ws: WebSocket, room_id: str, player_id: str):
    # Ensure player is in the room
    room = room_manager.get_room(room_id)
    if not room:
        await ws.close(code=4004, reason="Room not found")
        return

    if player_id not in room.players:
        await ws.close(code=4003, reason="Player not in room — join via HTTP first")
        return

    # Mark reconnected if applicable
    room_manager.reconnect_player(room_id, player_id)
    await connection_manager.connect(ws, room_id, player_id)

    try:
        # Send full state snapshot on connect
        state = game_engine.get_state(room_id, player_id)
        stroke_replay = stroke_broadcaster.get_replay(room_id)
        await ws.send_json({
            "type": "game_state",
            "payload": {
                **(state.model_dump() if state else {}),
                "stroke_replay": stroke_replay,
            }
        })

        # Notify room of join
        player = room.players[player_id]
        await ws_handler.handle({
            "type": "join_room", 
            "payload": {"room_id": room_id, "player_name": player.name}
        }, room_id, player_id)

        # Main message loop
        while True:
            data = await ws.receive_json()
            await ws_handler.handle(data, room_id, player_id)

    except WebSocketDisconnect:
        connection_manager.disconnect(ws, room_id, player_id)
        await ws_handler.handle_disconnect(room_id, player_id)
    except Exception as e:
        logger.error(f"WS error for player {player_id} in room {room_id}: {e}")
        connection_manager.disconnect(ws, room_id, player_id)
        await ws_handler.handle_disconnect(room_id, player_id)
