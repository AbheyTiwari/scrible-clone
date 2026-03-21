import asyncio
import time
import logging
from typing import Optional, Callable, Awaitable
from models.room import Room, RoomStatus
from models.game_state import GameState
from core.word_service import WordService

logger = logging.getLogger(__name__)

# Scoring constants
SCORE_FIRST_GUESS = 500
SCORE_BASE = 300
SCORE_DRAWER_BONUS = 50   # per guesser who got it right
SCORE_DRAWER_CONSOLATION = 20
WORD_SELECT_TIMEOUT = 15  # seconds to pick a word before auto-pick


class GameEngine:
    """
    Pure state machine — knows game rules, returns events, never broadcasts.
    Unit-testable without any WebSocket mocking.
    """

    def __init__(self, room_manager, word_service: WordService):
        self._room_manager = room_manager
        self._word_service = word_service
        self._timers: dict[str, asyncio.Task] = {}
        # Callbacks injected by ws_handler so engine can trigger broadcasts
        self._on_round_end: dict[str, Callable] = {}
        self._on_tick: dict[str, Callable] = {}
        self._on_hint: dict[str, Callable] = {}
        self._guessers_count: dict[str, int] = {}  # room_id → count of correct guessers this round
        # Stroke history per room for undo support: list of "stroke groups"
        # Each group is a list of events making up one continuous stroke
        self._stroke_history: dict[str, list[list[dict]]] = {}
        self._current_stroke: dict[str, list[dict]] = {}

    def register_callbacks(self, room_id: str, on_round_end: Callable[..., Awaitable],
                           on_tick: Callable[..., Awaitable],
                           on_hint: Callable[..., Awaitable] | None = None):
        self._on_round_end[room_id] = on_round_end
        self._on_tick[room_id] = on_tick
        if on_hint:
            self._on_hint[room_id] = on_hint

    def unregister_callbacks(self, room_id: str):
        self._on_round_end.pop(room_id, None)
        self._on_tick.pop(room_id, None)
        self._on_hint.pop(room_id, None)

    async def start_game(self, room_id: str) -> dict | None:
        """LOBBY → WORD_SELECT. Returns round_start event dict."""
        room = self._room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.LOBBY:
            return None
        if len(room.players) < 2:
            return {"error": "Need at least 2 players to start"}

        room.status = RoomStatus.WORD_SELECT
        room.current_round = 1
        self._room_manager.set_draw_order(room_id)
        self._guessers_count[room_id] = 0
        self._stroke_history[room_id] = []
        self._current_stroke[room_id] = []

        return await self._begin_turn(room_id)

    async def _begin_turn(self, room_id: str) -> dict:
        """Select drawer, present word choices, kick off word-select timer."""
        room = self._room_manager.get_room(room_id)
        # Determine drawer from draw_order
        turn_index = room.current_round - 1  # 0-based
        ordered_players = room.draw_order
        drawer_id = ordered_players[turn_index % len(ordered_players)]
        room.current_drawer_id = drawer_id

        # Reset guesses
        for p in room.players.values():
            p.has_guessed = False
        self._guessers_count[room_id] = 0
        self._stroke_history[room_id] = []
        self._current_stroke[room_id] = []
        room.hint_revealed = []

        # Pick word choices
        word_count = getattr(room, 'word_count', 3)
        word_options = self._word_service.get_word_choices(word_count)
        room.word_options = word_options
        room.current_word = None
        room.status = RoomStatus.WORD_SELECT
        room.round_start_time = None

        event = {
            "type": "word_select",
            "payload": {
                "drawer_id": drawer_id,
                "round": room.current_round,
                "total_rounds": room.rounds,
                "word_options": word_options,   # only sent to drawer
                "word_length": None,
                "time_limit": WORD_SELECT_TIMEOUT,
            }
        }

        # Start word-select timeout — auto pick first word if drawer doesn't choose
        self.cancel_timer(room_id)
        self._timers[room_id] = asyncio.create_task(
            self._word_select_timeout_task(room_id)
        )

        return event

    async def _word_select_timeout_task(self, room_id: str):
        """Auto-pick a word if drawer doesn't choose within WORD_SELECT_TIMEOUT."""
        try:
            await asyncio.sleep(WORD_SELECT_TIMEOUT)
            room = self._room_manager.get_room(room_id)
            if room and room.status == RoomStatus.WORD_SELECT:
                # Auto choose first option
                word = room.word_options[0] if room.word_options else self._word_service.get_random_word()
                await self.confirm_word(room_id, room.current_drawer_id or '', word)
        except asyncio.CancelledError:
            pass

    async def confirm_word(self, room_id: str, player_id: str, word: str) -> dict | None:
        """Called when drawer picks a word. WORD_SELECT → DRAWING."""
        room = self._room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.WORD_SELECT:
            return None
        # Verify the word was in the given choices (or auto-picked)
        if word not in room.word_options:
            return None

        self.cancel_timer(room_id)
        room.current_word = word
        room.status = RoomStatus.DRAWING
        room.round_start_time = time.time()
        room.hint_revealed = []

        event = {
            "type": "round_start",
            "payload": {
                "drawer_id": room.current_drawer_id,
                "round": room.current_round,
                "total_rounds": room.rounds,
                "time_limit": room.draw_time,
                "hint": self._word_service.make_hint(word),
                "word_length": len(word),
            }
        }

        await self._start_round_timer(room_id, room.draw_time)
        return event

    async def _start_round_timer(self, room_id: str, duration: int):
        self.cancel_timer(room_id)
        self._timers[room_id] = asyncio.create_task(
            self._timer_task(room_id, duration)
        )

    async def _timer_task(self, room_id: str, duration: int):
        """Wall-clock based timer with per-second tick broadcasts and timed hints."""
        room = self._room_manager.get_room(room_id)
        if not room:
            return
        word = room.current_word or ""
        hint_count = getattr(room, 'hint_count', 2)
        hint_schedule = self._word_service.get_hint_reveal_schedule(word, hint_count) if hint_count > 0 else []
        # Calculate when each hint fires (evenly spaced in the 2nd half of draw time)
        hint_times: list[int] = []
        if hint_schedule:
            # Space hints in the 2nd quarter of the round
            for i in range(len(hint_schedule)):
                t = int(duration * (0.35 + 0.45 * (i + 1) / (len(hint_schedule) + 1)))
                hint_times.append(t)

        hints_sent = [False] * len(hint_schedule)
        start = time.time()
        try:
            while True:
                elapsed = time.time() - start
                remaining = max(0, duration - int(elapsed))

                if on_tick := self._on_tick.get(room_id):
                    await on_tick(room_id, remaining)

                # Check if any hint should fire
                elapsed_int = int(elapsed)
                for i, ht in enumerate(hint_times):
                    if not hints_sent[i] and elapsed_int >= ht:
                        hints_sent[i] = True
                        # Update room hint state
                        r = self._room_manager.get_room(room_id)
                        if r and r.status == RoomStatus.DRAWING:
                            r.hint_revealed = hint_schedule[i]
                            hint_str = self._word_service.make_hint(r.current_word or "", r.hint_revealed)
                            if on_hint := self._on_hint.get(room_id):
                                await on_hint(room_id, hint_str, i + 1)

                if remaining <= 0:
                    break
                await asyncio.sleep(1)

            # Timer expired — end round
            if on_round_end := self._on_round_end.get(room_id):
                await on_round_end(room_id, reason="timeout")
        except asyncio.CancelledError:
            logger.debug(f"Timer for room {room_id} cancelled")

    def cancel_timer(self, room_id: str):
        if task := self._timers.pop(room_id, None):
            task.cancel()

    async def submit_guess(self, room_id: str, player_id: str, guess: str) -> dict:
        """Returns chat event + optional correct_guess event."""
        room = self._room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.DRAWING:
            return {"valid": False, "is_correct": False}

        player = room.players.get(player_id)
        if not player or player.id == room.current_drawer_id:
            return {"valid": False, "is_correct": False}
        if player.has_guessed:
            return {"valid": True, "is_correct": False, "already_guessed": True}

        is_correct = guess.strip().lower() == (room.current_word or "").lower()

        if is_correct:
            player.has_guessed = True
            self._guessers_count[room_id] = self._guessers_count.get(room_id, 0) + 1
            score = self._calculate_score(room)
            player.score += score

            # Give drawer a bonus per correct guesser
            drawer = room.players.get(room.current_drawer_id or '')
            if drawer:
                drawer.score += SCORE_DRAWER_BONUS

            # If ALL guessers have guessed, end round early
            active_guessers = [p for pid, p in room.players.items()
                               if pid != room.current_drawer_id and p.is_connected]
            all_guessed = all(p.has_guessed for p in active_guessers)
            return {"valid": True, "is_correct": True, "score": score, "all_guessed": all_guessed}

        return {"valid": True, "is_correct": False}

    def _calculate_score(self, room: Room) -> int:
        """Time-based scoring. First guesser gets a bonus."""
        if room.round_start_time is None:
            return SCORE_BASE
        elapsed = time.time() - room.round_start_time
        time_remaining = max(0, room.draw_time - elapsed)
        frac = time_remaining / room.draw_time
        score = int(SCORE_BASE + frac * SCORE_BASE)
        if self._guessers_count.get(room.id, 0) == 0:
            score += SCORE_FIRST_GUESS
        return score

    async def end_round(self, room_id: str, reason: str = "timeout") -> dict:
        """Returns round_end event payload."""
        room = self._room_manager.get_room(room_id)
        if not room:
            return {}

        self.cancel_timer(room_id)
        room.status = RoomStatus.ROUND_END

        # Consolation score for drawer if nobody guessed
        if self._guessers_count.get(room_id, 0) == 0:
            drawer = room.players.get(room.current_drawer_id or '')
            if drawer:
                drawer.score += SCORE_DRAWER_CONSOLATION

        scores = [{"player_id": p.id, "player_name": p.name, "score": p.score}
                  for p in room.players.values()]

        return {
            "type": "round_end",
            "payload": {
                "word": room.current_word,
                "reason": reason,
                "scores": scores,
            }
        }

    async def next_turn(self, room_id: str) -> dict:
        """Advance to next drawer turn or end game."""
        room = self._room_manager.get_room(room_id)
        if not room:
            return {}

        # Each full cycle = all players have drawn once
        room.current_round += 1
        players_in_order = len(room.draw_order)
        total_turns = room.rounds * players_in_order

        if room.current_round > total_turns:
            return await self._end_game(room_id)

        room.current_word = None
        room.current_drawer_id = None
        return await self._begin_turn(room_id)

    async def _end_game(self, room_id: str) -> dict:
        room = self._room_manager.get_room(room_id)
        if not room:
            return {}
        room.status = RoomStatus.GAME_END
        leaderboard = sorted(
            [p.model_dump() for p in room.players.values()],
            key=lambda x: x["score"], reverse=True
        )
        return {
            "type": "game_end",
            "payload": {"leaderboard": leaderboard}
        }

    def get_state(self, room_id: str, requesting_player_id: str) -> Optional[GameState]:
        """Build a full state snapshot. Hides current_word for non-drawers."""
        room = self._room_manager.get_room(room_id)
        if not room:
            return None

        is_drawer = requesting_player_id == room.current_drawer_id
        time_remaining = 0
        if room.round_start_time and room.status == RoomStatus.DRAWING:
            elapsed = time.time() - room.round_start_time
            time_remaining = max(0, int(room.draw_time - elapsed))

        hint = None
        if room.current_word and not is_drawer:
            hint = self._word_service.make_hint(room.current_word, room.hint_revealed)

        return GameState(
            room_id=room_id,
            status=room.status,
            current_round=room.current_round,
            total_rounds=room.rounds,
            current_drawer_id=room.current_drawer_id,
            current_word=room.current_word if is_drawer else None,
            current_hint=hint,
            time_remaining=time_remaining,
            players=list(room.players.values()),
            round_start_time=room.round_start_time,
            draw_time=room.draw_time,
        )

    # ── Stroke history for undo ──────────────────────────────────────────────

    def begin_stroke(self, room_id: str, event: dict):
        """Start tracking a new stroke group."""
        self._current_stroke[room_id] = [event]

    def add_stroke_point(self, room_id: str, event: dict):
        """Add a point to the current in-progress stroke."""
        if room_id in self._current_stroke:
            self._current_stroke[room_id].append(event)

    def end_stroke(self, room_id: str, event: dict):
        """Finish a stroke group and push to history."""
        if room_id in self._current_stroke and self._current_stroke[room_id]:
            self._current_stroke[room_id].append(event)
            if room_id not in self._stroke_history:
                self._stroke_history[room_id] = []
            self._stroke_history[room_id].append(list(self._current_stroke[room_id]))
            self._current_stroke[room_id] = []

    def undo_stroke(self, room_id: str) -> list[list[dict]] | None:
        """Remove the last stroke and return the remaining history for full replay."""
        history = self._stroke_history.get(room_id)
        if not history:
            return None
        history.pop()
        return list(history)

    def get_stroke_history(self, room_id: str) -> list[list[dict]]:
        return list(self._stroke_history.get(room_id, []))

    # ── Restart ──────────────────────────────────────────────────────────────

    async def restart_game(self, room_id: str) -> dict | None:
        """Reset room to LOBBY state so the same players can play again."""
        room = self._room_manager.get_room(room_id)
        if not room:
            return None

        # Cancel any running timer
        self.cancel_timer(room_id)
        self.unregister_callbacks(room_id)

        # Reset all player scores and guess state
        for p in room.players.values():
            p.score = 0
            p.has_guessed = False

        # Reset room game state
        room.status = RoomStatus.LOBBY
        room.current_round = 0
        room.current_drawer_id = None
        room.current_word = None
        room.word_options = []
        room.round_start_time = None
        room.draw_order = []
        room.hint_revealed = []
        self._guessers_count.pop(room_id, None)
        self._stroke_history.pop(room_id, None)
        self._current_stroke.pop(room_id, None)

        return {
            "type": "game_restarted",
            "payload": {
                "players": [p.model_dump() for p in room.players.values()],
                "host_id": room.host_id,
            }
        }

    def handle_drawer_disconnect(self, room_id: str):
        """If drawer disconnects mid-round, end round immediately."""
        room = self._room_manager.get_room(room_id)
        if room and room.status == RoomStatus.DRAWING:
            return True  # caller should trigger end_round
        return False
