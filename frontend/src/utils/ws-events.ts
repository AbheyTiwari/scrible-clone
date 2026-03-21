// Event type string constants — use these everywhere, never raw strings
export const WS_EVENTS = {
  // Client → Server
  PING: 'ping',
  JOIN_ROOM: 'join_room',
  CREATE_ROOM: 'create_room',
  START_GAME: 'start_game',
  STROKE_START: 'stroke_start',
  STROKE_MOVE: 'stroke_move',
  STROKE_END: 'stroke_end',
  CLEAR_CANVAS: 'clear_canvas',
  FILL: 'fill',
  UNDO: 'undo',
  CHAT_MESSAGE: 'chat_message',
  NEXT_TURN: 'next_turn',
  RESTART_GAME: 'restart_game',

  // Server → Client
  PONG: 'pong',
  GAME_STATE: 'game_state',
  ROOM_UPDATE: 'room_update',
  PLAYER_JOINED: 'player_joined',
  PLAYER_LEFT: 'player_left',
  ROUND_START: 'round_start',
  WORD_SELECT: 'word_select',
  WORD_CHOSEN: 'word_chosen',
  HINT_UPDATE: 'hint_update',
  WORD_HINT: 'word_hint',
  ROUND_END: 'round_end',
  GAME_END: 'game_end',
  STROKE_DATA: 'stroke_data',
  FILL_DATA: 'fill_data',
  CANVAS_CLEAR: 'canvas_clear',
  UNDO_REPLAY: 'undo_replay',
  CHAT: 'chat',
  CORRECT_GUESS: 'correct_guess',
  TIMER_TICK: 'timer_tick',
  ERROR: 'error',
  GAME_RESTARTED: 'game_restarted',
} as const;

export type WSEventType = typeof WS_EVENTS[keyof typeof WS_EVENTS];
