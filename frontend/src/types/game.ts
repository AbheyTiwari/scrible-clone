// ── Game types matching the backend Pydantic models exactly ─────────────────

export type RoomStatus = 'lobby' | 'word_select' | 'drawing' | 'round_end' | 'game_end';
export type DrawTool = 'pen' | 'eraser' | 'fill';

export interface Player {
  id: string;
  name: string;
  score: number;
  is_connected: boolean;
  has_guessed: boolean;
  joined_at: number;
}

export interface Room {
  id: string;
  host_id: string;
  player_count?: number;
  is_private: boolean;
  max_players: number;
  rounds: number;
  draw_time: number;
  word_count?: number;
  hint_count?: number;
  status: RoomStatus;
  current_round: number;
  current_drawer_id: string | null;
}

export interface GameState {
  room_id: string;
  status: RoomStatus;
  current_round: number;
  total_rounds: number;
  current_drawer_id: string | null;
  current_word: string | null;   // only set for drawer
  current_hint: string | null;   // "_ _ _ _" for guessers
  time_remaining: number;
  players: Player[];
  round_start_time: number | null;
  draw_time: number;
  stroke_replay?: StrokeEvent[];
}

export interface WordSelectPayload {
  drawer_id: string;
  round: number;
  total_rounds: number;
  word_options?: string[]; // only sent to drawer
  word_length?: number | null;
  time_limit: number;
}

export interface HintUpdatePayload {
  hint: string;
  hint_number: number;
}

export interface StrokeBatch {
  stroke_id?: string;
  points: [number, number][];  // normalized 0–1
  color: string;
  size: number;
  tool: DrawTool;
}

export interface StrokeEvent {
  type: 'stroke_start' | 'stroke_move' | 'stroke_end' | 'fill';
  payload: Record<string, unknown>;
  player_id: string;
}

// ── WebSocket event types ────────────────────────────────────────────────────

export interface WSEvent<T = unknown> {
  type: string;
  payload: T;
}

// Client → Server
export interface JoinRoomEvent {
  type: 'join_room';
  payload: { room_id: string; player_name: string };
}

export interface StartGameEvent {
  type: 'start_game';
  payload: Record<string, never>;
}

export interface StrokeStartEvent {
  type: 'stroke_start';
  payload: { x: number; y: number; color: string; size: number; tool: DrawTool };
}

export interface StrokeMoveEvent {
  type: 'stroke_move';
  payload: { points: [number, number][] };
}

export interface StrokeEndEvent {
  type: 'stroke_end';
  payload: Record<string, never>;
}

export interface ClearCanvasEvent {
  type: 'clear_canvas';
  payload: Record<string, never>;
}

export interface FillEvent {
  type: 'fill';
  payload: { x: number; y: number; color: string };
}

export interface ChatMessageEvent {
  type: 'chat_message';
  payload: { text: string };
}

// Server → Client
export interface ChatPayload {
  player_id: string;
  player_name: string;
  text: string;
  is_correct: boolean;
}

export interface CorrectGuessPayload {
  player_id: string;
  player_name: string;
  score: number;
}

export interface RoundStartPayload {
  drawer_id: string;
  round: number;
  total_rounds: number;
  time_limit: number;
  hint: string;
  word?: string; // only for drawer
  word_length?: number;
}

export interface RoundEndPayload {
  word: string;
  reason: string;
  scores: { player_id: string; player_name: string; score: number }[];
}

export interface GameEndPayload {
  leaderboard: Player[];
}

export interface StrokeDataPayload {
  kind: 'start' | 'move' | 'end';
  x?: number;
  y?: number;
  color?: string;
  size?: number;
  tool?: DrawTool;
  points?: [number, number][];
}

export interface FillDataPayload {
  x: number;
  y: number;
  color: string;
}

export interface RoomUpdatePayload {
  players: Player[];
  status: RoomStatus;
  host_id: string;
}
