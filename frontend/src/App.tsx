import React, { useState, useCallback, useEffect } from 'react';
import { Lobby } from './components/Lobby/Lobby';
import { GameBoard } from './components/Game/GameBoard';
import { WordSelect } from './components/Game/WordSelect';
import { Leaderboard } from './components/Leaderboard';
import { useWebSocket } from './hooks/useWebSocket';
import { useGameState } from './hooks/useGameState';
import type { Room, DrawTool } from './types/game';
import { WS_EVENTS } from './utils/ws-events';

const API_BASE = import.meta.env.VITE_API_URL ?? '';

interface Session {
  roomId: string;
  playerId: string;
  hostId: string;
}

function App() {
  const [session, setSession] = useState<Session | null>(() => {
    const saved = localStorage.getItem('skribbl_session');
    return saved ? JSON.parse(saved) : null;
  });
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { state, dispatch, handleMessage } = useGameState();

  // ── WebSocket ──────────────────────────────────────────────────────────────
  const { send } = useWebSocket({
    roomId: session?.roomId ?? '',
    playerId: session?.playerId ?? '',
    onMessage: handleMessage,
    enabled: !!session,
  });

  // Persist session to localStorage for reconnect
  useEffect(() => {
    if (session) localStorage.setItem('skribbl_session', JSON.stringify(session));
    else localStorage.removeItem('skribbl_session');
  }, [session]);

  // ── HTTP actions ───────────────────────────────────────────────────────────
  const fetchRooms = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/rooms`);
      const data = await res.json();
      setRooms(data);
    } catch {
      setErrorMsg('Failed to fetch rooms');
    }
  }, []);

  const handleCreateRoom = useCallback(async (
    name: string, isPrivate: boolean, maxPlayers: number, rounds: number, drawTime: number, wordCount: number, hintCount: number
  ) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ player_name: name, is_private: isPrivate, max_players: maxPlayers, rounds, draw_time: drawTime, word_count: wordCount, hint_count: hintCount }),
      });
      if (!res.ok) throw new Error(await res.text());
      const { room_id, player_id } = await res.json();
      setSession({ roomId: room_id, playerId: player_id, hostId: player_id });
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to create room');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleJoinRoom = useCallback(async (roomId: string, name: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/rooms/${roomId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ player_name: name }),
      });
      if (!res.ok) throw new Error(await res.text());
      const { player_id } = await res.json();
      // Fetch room for host_id
      const roomRes = await fetch(`${API_BASE}/rooms/${roomId}`);
      const roomData = await roomRes.json();
      setSession({ roomId, playerId: player_id, hostId: roomData.host_id });
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to join room');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handlePlayAgain = useCallback(() => {
    setSession(null);
  }, []);

  const handleRestart = useCallback(() => {
    send({ type: WS_EVENTS.RESTART_GAME, payload: {} });
  }, [send]);

  // ── Game actions (send to WS) ──────────────────────────────────────────────
  const handleStartGame = useCallback(() => {
    send({ type: WS_EVENTS.START_GAME, payload: {} });
  }, [send]);

  const handleWordChoose = useCallback((word: string) => {
    send({ type: WS_EVENTS.WORD_CHOSEN, payload: { word } });
  }, [send]);

  const handleStrokeStart = useCallback((x: number, y: number, color: string, size: number, tool: DrawTool) => {
    send({ type: WS_EVENTS.STROKE_START, payload: { x, y, color, size, tool } });
  }, [send]);

  const handleStrokeMove = useCallback((points: [number, number][]) => {
    send({ type: WS_EVENTS.STROKE_MOVE, payload: { points } });
  }, [send]);

  const handleStrokeEnd = useCallback(() => {
    send({ type: WS_EVENTS.STROKE_END, payload: {} });
  }, [send]);

  const handleFill = useCallback((x: number, y: number, color: string) => {
    send({ type: WS_EVENTS.FILL, payload: { x, y, color } });
  }, [send]);

  const handleClear = useCallback(() => {
    send({ type: WS_EVENTS.CLEAR_CANVAS, payload: {} });
  }, [send]);

  const handleUndo = useCallback(() => {
    send({ type: WS_EVENTS.UNDO, payload: {} });
  }, [send]);

  const handleSendChat = useCallback((text: string) => {
    send({ type: WS_EVENTS.CHAT_MESSAGE, payload: { text } });
  }, [send]);

  // ── Render ─────────────────────────────────────────────────────────────────
  const gameStatus = state.gameState?.status;

  if (!session) {
    return (
      <Lobby
        rooms={rooms}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onRefreshRooms={fetchRooms}
        isLoading={isLoading}
        errorMsg={errorMsg}
      />
    );
  }

  if (gameStatus === 'game_end' && state.leaderboard) {
    return (
      <Leaderboard
        leaderboard={state.leaderboard}
        isHost={session.hostId === session.playerId}
        onPlayAgain={handlePlayAgain}
        onRestart={handleRestart}
      />
    );
  }

  if (!state.gameState) {
    return (
      <div className="waiting-screen">
        <div className="waiting-sidebar">
          <h1 className="logo-text">Skribbl</h1>
        </div>
        <div className="waiting-main">
          <h2>Room Initializing</h2>
          <p className="room-code-label">Room Code</p>
          <div className="room-code" id="room-code-display">{session.roomId}</div>
          <p className="copy-hint" style={{ color: 'var(--text-muted)' }}>Share this code with friends to join.</p>
          {session.hostId === session.playerId && (
            <button id="start-game-btn" className="btn-primary mt-4" onClick={handleStartGame} style={{ maxWidth: '280px' }}>
              Start Game
            </button>
          )}
        </div>
      </div>
    );
  }

  if (gameStatus === 'lobby') {
    return (
      <div className="waiting-screen">
        <div className="waiting-sidebar">
          <h1 className="logo-text">Skribbl</h1>
          <div className="player-lobby-title mt-4">Players Connected</div>
          <div className="player-lobby-list">
            {state.gameState.players.map(p => (
              <div key={p.id} className="lobby-player">
                {p.name}
                {p.id === session.hostId && <span className="badge host-badge">Host</span>}
                {p.id === session.playerId && <span className="badge me-badge">You</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="waiting-main">
          <h2>Lobby</h2>
          <p className="room-code-label">Room Code</p>
          <div className="room-code" id="room-code-display">{session.roomId}</div>
          
          {session.hostId === session.playerId && (
            <button id="start-game-btn" className="btn-primary mt-4" onClick={handleStartGame}
              disabled={state.gameState.players.length < 2} style={{ maxWidth: '280px' }}>
              Start Game
            </button>
          )}
          {session.hostId !== session.playerId && (
            <p className="waiting-hint">Waiting for host to start the game...</p>
          )}
        </div>
      </div>
    );
  }

  if (gameStatus === 'word_select') {
    return (
      <WordSelect
        isDrawer={state.gameState.current_drawer_id === session.playerId}
        wordOptions={state.wordOptions}
        drawerId={state.gameState.current_drawer_id}
        players={state.gameState.players}
        onWordChoose={handleWordChoose}
        timeRemaining={state.timeRemaining}
      />
    );
  }

  return (
    <GameBoard
      gameState={state.gameState}
      myId={session.playerId}
      hostId={session.hostId}
      chatMessages={state.chatMessages}
      currentHint={state.currentHint}
      timeRemaining={state.timeRemaining}
      lastRoundWord={state.lastRoundWord}
      pendingStrokes={state.pendingStrokes}
      pendingFills={state.pendingFills}
      canvasShouldClear={state.canvasShouldClear}
      strokeReplay={state.gameState?.stroke_replay}
      onSendChat={handleSendChat}
      onStrokeStart={handleStrokeStart}
      onStrokeMove={handleStrokeMove}
      onStrokeEnd={handleStrokeEnd}
      onFill={handleFill}
      onClear={handleClear}
      onCanvasClearAck={() => dispatch({ type: 'CANVAS_CLEAR_ACK' })}
      onStrokeAck={() => dispatch({ type: 'STROKE_ACK' })}
      onFillAck={() => dispatch({ type: 'FILL_ACK' })}
      onUndo={handleUndo}
    />
  );
}

export default App;
