import { useReducer, useCallback } from 'react';
import type {
  GameState,
  Player,
  RoomStatus,
  ChatPayload,
  RoundStartPayload,
  RoundEndPayload,
  GameEndPayload,
  RoomUpdatePayload,
  StrokeDataPayload,
  FillDataPayload,
  StrokeEvent,
  WordSelectPayload,
  HintUpdatePayload,
} from '../types/game';
import { WS_EVENTS } from '../utils/ws-events';

export interface ChatEntry {
  id: string;
  player_id: string;
  player_name: string;
  text: string;
  is_correct: boolean;
  timestamp: number;
}

export interface GameStore {
  gameState: GameState | null;
  chatMessages: ChatEntry[];
  currentHint: string | null;
  timeRemaining: number;
  lastRoundWord: string | null;    // revealed at round end
  leaderboard: Player[] | null;
  pendingStrokes: StrokeDataPayload[];
  pendingFills: FillDataPayload[];
  canvasShouldClear: boolean;
  roundEndInfo: { word: string; scores: { player_id: string; player_name: string; score: number }[] } | null;
  wordOptions: string[] | null;
}

type Action =
  | { type: 'GAME_STATE'; payload: GameState & { stroke_replay?: StrokeEvent[] } }
  | { type: 'ROOM_UPDATE'; payload: RoomUpdatePayload }
  | { type: 'PLAYER_JOINED'; payload: Player }
  | { type: 'PLAYER_LEFT'; payload: { player_id: string } }
  | { type: 'ROUND_START'; payload: RoundStartPayload }
  | { type: 'ROUND_END'; payload: RoundEndPayload }
  | { type: 'GAME_END'; payload: GameEndPayload }
  | { type: 'GAME_RESTARTED'; payload: { players: Player[]; host_id: string } }
  | { type: 'CHAT'; payload: ChatPayload }
  | { type: 'STROKE_DATA'; payload: StrokeDataPayload }
  | { type: 'FILL_DATA'; payload: FillDataPayload }
  | { type: 'CANVAS_CLEAR' }
  | { type: 'TIMER_TICK'; payload: { time_remaining: number } }
  | { type: 'CANVAS_CLEAR_ACK' }
  | { type: 'STROKE_ACK' }
  | { type: 'FILL_ACK' }
  | { type: 'WORD_SELECT'; payload: WordSelectPayload }
  | { type: 'HINT_UPDATE'; payload: HintUpdatePayload }
  | { type: 'UNDO_REPLAY'; payload: { stroke_replay: StrokeEvent[] } };

const initialState: GameStore = {
  gameState: null,
  chatMessages: [],
  currentHint: null,
  timeRemaining: 0,
  lastRoundWord: null,
  leaderboard: null,
  pendingStrokes: [],
  pendingFills: [],
  canvasShouldClear: false,
  roundEndInfo: null,
  wordOptions: null,
};

function reducer(state: GameStore, action: Action): GameStore {
  switch (action.type) {
    case 'GAME_STATE':
      return {
        ...state,
        gameState: action.payload,
        currentHint: action.payload.current_hint,
        timeRemaining: action.payload.time_remaining,
        leaderboard: action.payload.status === 'game_end' ? action.payload.players : state.leaderboard,
      };

    case 'ROOM_UPDATE': {
      if (!state.gameState) return state;
      return {
        ...state,
        gameState: {
          ...state.gameState,
          players: action.payload.players,
          status: action.payload.status,
        },
      };
    }

    case 'PLAYER_JOINED': {
      if (!state.gameState) return state;
      const exists = state.gameState.players.find(p => p.id === action.payload.id);
      const updated = exists
        ? state.gameState.players.map(p => p.id === action.payload.id ? action.payload : p)
        : [...state.gameState.players, action.payload];
      return { ...state, gameState: { ...state.gameState, players: updated } };
    }

    case 'PLAYER_LEFT': {
      if (!state.gameState) return state;
      return {
        ...state,
        gameState: {
          ...state.gameState,
          players: state.gameState.players.map(p =>
            p.id === action.payload.player_id ? { ...p, is_connected: false } : p
          ),
        },
      };
    }

    case 'ROUND_START': {
      return {
        ...state,
        gameState: state.gameState ? {
          ...state.gameState,
          status: 'drawing',
          current_drawer_id: action.payload.drawer_id,
          current_round: action.payload.round,
          total_rounds: action.payload.total_rounds,
          current_hint: action.payload.hint,
          current_word: action.payload.word ?? null,
          time_remaining: action.payload.time_limit,
        } : state.gameState,
        currentHint: action.payload.hint,
        timeRemaining: action.payload.time_limit,
        lastRoundWord: null,
        roundEndInfo: null,
        wordOptions: null,
        canvasShouldClear: true,
      };
    }

    case 'WORD_SELECT': {
      return {
        ...state,
        gameState: state.gameState ? {
          ...state.gameState,
          status: 'word_select',
          current_drawer_id: action.payload.drawer_id,
          current_round: action.payload.round,
          total_rounds: action.payload.total_rounds,
          time_remaining: action.payload.time_limit,
        } : state.gameState,
        timeRemaining: action.payload.time_limit,
        wordOptions: action.payload.word_options ?? null,
        canvasShouldClear: true,
        lastRoundWord: null,
        roundEndInfo: null,
      };
    }

    case 'HINT_UPDATE': {
      return {
        ...state,
        gameState: state.gameState ? {
          ...state.gameState,
          current_hint: action.payload.hint,
        } : state.gameState,
        currentHint: action.payload.hint,
      };
    }

    case 'UNDO_REPLAY': {
      return {
        ...state,
        gameState: state.gameState ? {
          ...state.gameState,
          stroke_replay: action.payload.stroke_replay,
        } : state.gameState,
        canvasShouldClear: true,
      };
    }

    case 'ROUND_END':
      return {
        ...state,
        gameState: state.gameState ? { ...state.gameState, status: 'round_end' } : state.gameState,
        lastRoundWord: action.payload.word,
        roundEndInfo: { word: action.payload.word, scores: action.payload.scores },
        canvasShouldClear: true,
      };

    case 'GAME_END':
      return {
        ...state,
        gameState: state.gameState ? { ...state.gameState, status: 'game_end' } : state.gameState,
        leaderboard: action.payload.leaderboard,
      };

    case 'GAME_RESTARTED': {
      // Reset everything back to a fresh lobby state
      const resetPlayers = action.payload.players.map(p => ({ ...p, score: 0, has_guessed: false }));
      return {
        ...initialState,
        gameState: {
          room_id: state.gameState?.room_id ?? '',
          status: 'lobby' as RoomStatus,
          current_round: 0,
          total_rounds: state.gameState?.total_rounds ?? 0,
          current_drawer_id: null,
          current_word: null,
          current_hint: null,
          time_remaining: 0,
          players: resetPlayers,
          round_start_time: null,
          draw_time: state.gameState?.draw_time ?? 80,
        },
      };
    }

    case 'CHAT':
      return {
        ...state,
        chatMessages: [
          ...state.chatMessages,
          {
            id: `${Date.now()}-${Math.random()}`,
            ...action.payload,
            timestamp: Date.now(),
          }
        ].slice(-100), // keep last 100
      };

    case 'STROKE_DATA':
      return { ...state, pendingStrokes: [...state.pendingStrokes, action.payload] };

    case 'FILL_DATA':
      return { ...state, pendingFills: [...state.pendingFills, action.payload] };

    case 'CANVAS_CLEAR':
      return { ...state, canvasShouldClear: true, pendingStrokes: [], pendingFills: [] };

    case 'CANVAS_CLEAR_ACK':
      return { ...state, canvasShouldClear: false };

    case 'STROKE_ACK':
      return { ...state, pendingStrokes: [] };

    case 'FILL_ACK':
      return { ...state, pendingFills: [] };

    case 'TIMER_TICK':
      return { ...state, timeRemaining: action.payload.time_remaining };

    default:
      return state;
  }
}

export function useGameState() {
  const [state, dispatch] = useReducer(reducer, initialState);

  const handleMessage = useCallback((event: { type: string; payload: unknown }) => {
    switch (event.type) {
      case WS_EVENTS.GAME_STATE:
        dispatch({ type: 'GAME_STATE', payload: event.payload as GameState & { stroke_replay?: StrokeEvent[] } });
        break;
      case WS_EVENTS.ROOM_UPDATE:
        dispatch({ type: 'ROOM_UPDATE', payload: event.payload as RoomUpdatePayload });
        break;
      case WS_EVENTS.PLAYER_JOINED:
        dispatch({ type: 'PLAYER_JOINED', payload: event.payload as Player });
        break;
      case WS_EVENTS.PLAYER_LEFT:
        dispatch({ type: 'PLAYER_LEFT', payload: event.payload as { player_id: string } });
        break;
      case WS_EVENTS.ROUND_START:
        dispatch({ type: 'ROUND_START', payload: event.payload as RoundStartPayload });
        break;
      case WS_EVENTS.ROUND_END:
        dispatch({ type: 'ROUND_END', payload: event.payload as RoundEndPayload });
        break;
      case WS_EVENTS.GAME_END:
        dispatch({ type: 'GAME_END', payload: event.payload as GameEndPayload });
        break;
      case WS_EVENTS.GAME_RESTARTED:
        dispatch({ type: 'GAME_RESTARTED', payload: event.payload as { players: Player[]; host_id: string } });
        break;
      case WS_EVENTS.CHAT:
      case WS_EVENTS.CORRECT_GUESS:
        if (event.type === WS_EVENTS.CHAT)
          dispatch({ type: 'CHAT', payload: event.payload as ChatPayload });
        break;
      case WS_EVENTS.STROKE_DATA:
        dispatch({ type: 'STROKE_DATA', payload: event.payload as StrokeDataPayload });
        break;
      case WS_EVENTS.FILL_DATA:
        dispatch({ type: 'FILL_DATA', payload: event.payload as FillDataPayload });
        break;
      case WS_EVENTS.CANVAS_CLEAR:
        dispatch({ type: 'CANVAS_CLEAR' });
        break;
      case WS_EVENTS.TIMER_TICK:
        dispatch({ type: 'TIMER_TICK', payload: event.payload as { time_remaining: number } });
        break;
      case WS_EVENTS.WORD_SELECT:
        dispatch({ type: 'WORD_SELECT', payload: event.payload as WordSelectPayload });
        break;
      case WS_EVENTS.HINT_UPDATE:
        dispatch({ type: 'HINT_UPDATE', payload: event.payload as HintUpdatePayload });
        break;
      case WS_EVENTS.UNDO_REPLAY:
        dispatch({ type: 'UNDO_REPLAY', payload: event.payload as { stroke_replay: StrokeEvent[] } });
        break;
    }
  }, []);

  return { state, dispatch, handleMessage };
}
