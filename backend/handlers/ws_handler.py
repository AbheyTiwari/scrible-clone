import logging
import asyncio
from fastapi import WebSocket
from pydantic import ValidationError

from core.connection_manager import ConnectionManager
from core.room_manager import RoomManager
from core.game_engine import GameEngine
from core.stroke_broadcaster import StrokeBroadcaster
from models.player import Player

from schemas.ws import (
    InboundWSMessage,
    JoinRoomPayload,
    WordChosenPayload,
    StrokeStartPayload,
    StrokeMovePayload,
    FillPayload,
    ChatMessagePayload,
)

logger = logging.getLogger(__name__)


class WSHandler:
    """
    Routes incoming WebSocket events to engine/room methods,
    then broadcasts results. This is the glue between transport and business logic.
    Structured with strict Pydantic payload validation.
    """

    def __init__(
        self,
        connection_manager: ConnectionManager,
        room_manager: RoomManager,
        game_engine: GameEngine,
        stroke_broadcaster: StrokeBroadcaster,
    ):
        self.cm = connection_manager
        self.rm = room_manager
        self.ge = game_engine
        self.sb = stroke_broadcaster

    async def handle(self, event: dict, room_id: str, player_id: str):
        # 1. Structural Envelope Validation
        try:
            msg = InboundWSMessage.model_validate(event)
            etype = msg.type
            payload_raw = msg.payload or {}
        except ValidationError as e:
            logger.error(f"WS Envelope Validation error: {e}")
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "BAD_ENVELOPE", "message": "Invalid WebSocket message format"}
            })
            return

        # 2. Payload Validation & Routing
        try:
            if etype == "ping":
                await self.cm.send_to_player(player_id, {"type": "pong"})

            elif etype == "create_room":
                await self._handle_create_room(room_id, player_id, payload_raw)

            elif etype == "join_room":
                # Strict validation
                payload = JoinRoomPayload.model_validate(payload_raw)
                await self._handle_join_room(room_id, player_id, payload)

            elif etype == "start_game":
                await self._handle_start_game(room_id, player_id)

            elif etype == "word_chosen":
                payload = WordChosenPayload.model_validate(payload_raw)
                await self._handle_word_chosen(room_id, player_id, payload)

            elif etype == "stroke_start":
                payload = StrokeStartPayload.model_validate(payload_raw)
                await self._handle_stroke_start(room_id, player_id, payload)

            elif etype == "stroke_move":
                payload = StrokeMovePayload.model_validate(payload_raw)
                await self._handle_stroke_move(room_id, player_id, payload)

            elif etype == "stroke_end":
                await self._handle_stroke_end(room_id, player_id)

            elif etype == "undo":
                await self._handle_undo(room_id, player_id)

            elif etype == "clear_canvas":
                await self._handle_clear_canvas(room_id, player_id)

            elif etype == "fill":
                payload = FillPayload.model_validate(payload_raw)
                await self._handle_fill(room_id, player_id, payload)

            elif etype == "chat_message":
                payload = ChatMessagePayload.model_validate(payload_raw)
                await self._handle_chat(room_id, player_id, payload)

            elif etype == "next_turn":
                # Internal/admin trigger
                event_data = await self.ge.next_turn(room_id)
                if event_data:
                    await self._dispatch_turn_event(room_id, event_data)

            elif etype == "restart_game":
                await self._handle_restart_game(room_id, player_id)

            else:
                logger.warning(f"Unknown event type: {etype} from player {player_id}")

        except ValidationError as e:
            logger.error(f"WS Payload Validation error for {etype}: {e}")
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "BAD_PAYLOAD", "message": f"Invalid payload for {etype}", "details": e.errors()}
            })
        except Exception as e:
            logger.exception(f"Unexpected error handling {etype}")
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "SERVER_ERROR", "message": "An unexpected error occurred processing your request"}
            })

    # ── Room setup ─────────────────────────────────────────────────────────────

    async def _handle_create_room(self, room_id: str, player_id: str, payload_raw: dict):
        """Room was already created by HTTP POST — this is a no-op or fallback."""
        pass

    async def _handle_restart_game(self, room_id: str, player_id: str):
        """Reset the game for all players — host only."""
        room = self.rm.get_room(room_id)
        if not room:
            return
        if room.host_id != player_id:
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "NOT_HOST", "message": "Only the host can restart the game"}
            })
            return

        result = await self.ge.restart_game(room_id)
        if not result:
            return

        # Clear canvas for everyone
        self.sb.clear(room_id)
        await self.cm.broadcast_to_room(room_id, {"type": "canvas_clear", "payload": {}})
        # Notify everyone the game has restarted
        await self.cm.broadcast_to_room(room_id, result)

    async def _handle_join_room(self, room_id: str, player_id: str, payload: JoinRoomPayload):
        room = self.rm.get_room(room_id)
        if not room:
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "ROOM_NOT_FOUND", "message": "Room not found"}
            })
            return
        player = room.players.get(player_id)
        if not player:
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "NOT_IN_ROOM", "message": "Player not in room"}
            })
            return

        # Broadcast to others that player joined
        await self.cm.broadcast_to_room(room_id, {
            "type": "player_joined",
            "payload": player.model_dump()
        }, exclude_player_id=player_id)

        # Update room state for everyone
        await self._broadcast_room_update(room_id)

    # ── Game flow ───────────────────────────────────────────────────────────────

    async def _handle_start_game(self, room_id: str, player_id: str):
        room = self.rm.get_room(room_id)
        if not room:
            return
        if room.host_id != player_id:
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "NOT_HOST", "message": "Only the host can start the game"}
            })
            return

        # Register callbacks so engine can trigger broadcasts
        self.ge.register_callbacks(
            room_id,
            on_round_end=self._on_round_end,
            on_tick=self._on_tick,
            on_hint=self._on_hint,
        )

        result = await self.ge.start_game(room_id)
        if not result:
            return
        if "error" in result:
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "GAME_ERROR", "message": result["error"]}
            })
            return

        await self._dispatch_turn_event(room_id, result)

    async def _handle_word_chosen(self, room_id: str, player_id: str, payload: WordChosenPayload):
        """Drawer picked their word from the options."""
        room = self.rm.get_room(room_id)
        if not room or room.current_drawer_id != player_id:
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "NOT_DRAWER", "message": "You are not the drawer"}
            })
            return

        result = await self.ge.confirm_word(room_id, player_id, payload.word)
        if not result:
            await self.cm.send_to_player(player_id, {
                "type": "error",
                "payload": {"code": "INVALID_WORD", "message": "Invalid word selection"}
            })
            return

        # Clear canvas
        self.sb.clear(room_id)
        await self.cm.broadcast_to_room(room_id, {"type": "canvas_clear", "payload": {}})

        await self._dispatch_turn_event(room_id, result)

    async def _dispatch_turn_event(self, room_id: str, event_data: dict):
        """Handle word_select, round_start, or game_end dispatch."""
        if event_data.get("type") == "game_end":
            self.ge.unregister_callbacks(room_id)
            await self.cm.broadcast_to_room(room_id, event_data)

        elif event_data.get("type") == "word_select":
            room = self.rm.get_room(room_id)
            if not room:
                return
            drawer_id = event_data["payload"]["drawer_id"]
            # Send word options only to drawer; others just get the event without options
            for pid in room.players:
                msg = {
                    "type": "word_select",
                    "payload": {
                        **{k: v for k, v in event_data["payload"].items() if k != "word_options"},
                    }
                }
                if pid == drawer_id:
                    msg["payload"]["word_options"] = event_data["payload"]["word_options"]
                await self.cm.send_to_player(pid, msg)

        elif event_data.get("type") == "round_start":
            room = self.rm.get_room(room_id)
            if not room:
                return
            # Send round_start to all, but send word only to drawer
            for pid, player in room.players.items():
                msg = dict(event_data)
                if pid == room.current_drawer_id:
                    msg["payload"] = {**msg["payload"], "word": room.current_word}
                await self.cm.send_to_player(pid, msg)

    async def _on_round_end(self, room_id: str, reason: str = "timeout"):
        """Called by engine timer when round ends."""
        event_data = await self.ge.end_round(room_id, reason)
        await self.cm.broadcast_to_room(room_id, event_data)
        # Clear canvas + stroke buffer
        self.sb.clear(room_id)
        await self.cm.broadcast_to_room(room_id, {"type": "canvas_clear", "payload": {}})
        # Auto-advance after a short delay
        await asyncio.sleep(4)
        next_event = await self.ge.next_turn(room_id)
        if next_event:
            await self._dispatch_turn_event(room_id, next_event)

    async def _on_tick(self, room_id: str, time_remaining: int):
        """Called every second by the engine timer."""
        await self.cm.broadcast_to_room(room_id, {
            "type": "timer_tick",
            "payload": {"time_remaining": time_remaining}
        })

    async def _on_hint(self, room_id: str, hint: str, hint_number: int):
        """Called by engine when a new hint should be revealed."""
        await self.cm.broadcast_to_room(room_id, {
            "type": "hint_update",
            "payload": {"hint": hint, "hint_number": hint_number}
        })

    # ── Drawing ─────────────────────────────────────────────────────────────────

    async def _handle_stroke_start(self, room_id: str, player_id: str, payload: StrokeStartPayload):
        room = self.rm.get_room(room_id)
        if not room or room.current_drawer_id != player_id:
            return
        
        ply_dict = payload.model_dump()
        event = {"type": "stroke_start", "payload": ply_dict}
        self.ge.begin_stroke(room_id, event)
        self.sb.add_stroke(room_id, event)
        await self.cm.broadcast_to_room(room_id, {
            "type": "stroke_data",
            "payload": {"kind": "start", **ply_dict}
        }, exclude_player_id=player_id)

    async def _handle_stroke_move(self, room_id: str, player_id: str, payload: StrokeMovePayload):
        room = self.rm.get_room(room_id)
        if not room or room.current_drawer_id != player_id:
            return
        
        ply_dict = payload.model_dump()
        event = {"type": "stroke_move", "payload": ply_dict}
        self.ge.add_stroke_point(room_id, event)
        self.sb.add_stroke(room_id, event)
        await self.cm.broadcast_to_room(room_id, {
            "type": "stroke_data",
            "payload": {"kind": "move", **ply_dict}
        }, exclude_player_id=player_id)

    async def _handle_stroke_end(self, room_id: str, player_id: str):
        room = self.rm.get_room(room_id)
        if not room or room.current_drawer_id != player_id:
            return
        event = {"type": "stroke_end"}
        self.ge.end_stroke(room_id, event)
        self.sb.add_stroke(room_id, {"type": "stroke_end", "player_id": player_id})
        await self.cm.broadcast_to_room(room_id, {
            "type": "stroke_data",
            "payload": {"kind": "end"}
        }, exclude_player_id=player_id)

    async def _handle_undo(self, room_id: str, player_id: str):
        """Undo the last stroke — drawer only."""
        room = self.rm.get_room(room_id)
        if not room or room.current_drawer_id != player_id:
            return
        # Remove from engine history + stroke broadcaster
        remaining = self.ge.undo_stroke(room_id)
        if remaining is None:
            return  # nothing to undo
        # Rebuild stroke broadcaster from remaining history
        self.sb.clear(room_id)
        for stroke_group in remaining:
            for evt in stroke_group:
                self.sb.add_stroke(room_id, evt)
        # Tell all clients to clear + replay
        replay = self.sb.get_replay(room_id)
        await self.cm.broadcast_to_room(room_id, {
            "type": "undo_replay",
            "payload": {"stroke_replay": replay}
        })

    async def _handle_clear_canvas(self, room_id: str, player_id: str):
        room = self.rm.get_room(room_id)
        if not room or room.current_drawer_id != player_id:
            return
        self.sb.clear(room_id)
        # Also clear engine stroke history
        self.ge._stroke_history[room_id] = []
        await self.cm.broadcast_to_room(room_id, {"type": "canvas_clear", "payload": {}})

    async def _handle_fill(self, room_id: str, player_id: str, payload: FillPayload):
        room = self.rm.get_room(room_id)
        if not room or room.current_drawer_id != player_id:
            return
        
        ply_dict = payload.model_dump()
        fill_event = {"type": "fill", "payload": ply_dict, "player_id": player_id}
        self.sb.add_stroke(room_id, fill_event)
        await self.cm.broadcast_to_room(room_id, {
            "type": "fill_data",
            "payload": ply_dict
        }, exclude_player_id=player_id)

    # ── Chat / guesses ──────────────────────────────────────────────────────────

    async def _handle_chat(self, room_id: str, player_id: str, payload: ChatMessagePayload):
        room = self.rm.get_room(room_id)
        if not room:
            return
        player = room.players.get(player_id)
        if not player:
            return

        text = payload.text.strip()
        if not text:
            return

        result = await self.ge.submit_guess(room_id, player_id, text)

        is_correct = result.get("is_correct", False)

        # Broadcast chat to all
        await self.cm.broadcast_to_room(room_id, {
            "type": "chat",
            "payload": {
                "player_id": player_id,
                "player_name": player.name,
                "text": text if not is_correct else "✓ guessed correctly",
                "is_correct": is_correct,
            }
        })

        if is_correct:
            await self.cm.broadcast_to_room(room_id, {
                "type": "correct_guess",
                "payload": {"player_id": player_id, "player_name": player.name, "score": result.get("score", 0)}
            })
            # Score update
            await self._broadcast_room_update(room_id)

            # All guessed — end round early
            if result.get("all_guessed"):
                await self._on_round_end(room_id, reason="all_guessed")

    # ── Helpers ──────────────────────────────────────────────────────────────────

    async def _broadcast_room_update(self, room_id: str):
        room = self.rm.get_room(room_id)
        if not room:
            return
        await self.cm.broadcast_to_room(room_id, {
            "type": "room_update",
            "payload": {
                "players": [p.model_dump() for p in room.players.values()],
                "status": room.status,
                "host_id": room.host_id,
            }
        })

    async def handle_disconnect(self, room_id: str, player_id: str):
        """Handle player disconnect: mark offline, notify room, maybe end round."""
        room = self.rm.get_room(room_id)
        is_drawer = room and room.current_drawer_id == player_id

        self.rm.leave_room(room_id, player_id)

        await self.cm.broadcast_to_room(room_id, {
            "type": "player_left",
            "payload": {"player_id": player_id}
        })

        if is_drawer and self.ge.handle_drawer_disconnect(room_id):
            await self._on_round_end(room_id, reason="drawer_disconnected")

        await self._broadcast_room_update(room_id)
