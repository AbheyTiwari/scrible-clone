import logging

logger = logging.getLogger(__name__)


class StrokeBroadcaster:
    """
    Business logic layer — stroke buffer, replay, clear.
    The WebSocket handler calls broadcast after calling add_stroke.
    """

    MAX_BUFFER = 500

    def __init__(self):
        self._buffers: dict[str, list] = {}

    def add_stroke(self, room_id: str, stroke: dict):
        if room_id not in self._buffers:
            self._buffers[room_id] = []
        buf = self._buffers[room_id]
        buf.append(stroke)
        if len(buf) > self.MAX_BUFFER:
            buf.pop(0)  # drop oldest

    def get_replay(self, room_id: str) -> list:
        return list(self._buffers.get(room_id, []))

    def clear(self, room_id: str):
        self._buffers[room_id] = []
        logger.debug(f"Canvas cleared for room {room_id}")

    def cleanup_room(self, room_id: str):
        self._buffers.pop(room_id, None)
