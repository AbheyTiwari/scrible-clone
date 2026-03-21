import React from 'react';
import type { GameState, StrokeDataPayload, FillDataPayload, DrawTool, StrokeEvent } from '../../types/game';
import type { ChatEntry } from '../../hooks/useGameState';
import { Canvas } from '../Canvas/Canvas';
import { ChatBox } from './ChatBox';
import { PlayerList } from './PlayerList';
import { Timer } from './Timer';
import { WordHint } from './WordHint';

interface GameBoardProps {
  gameState: GameState;
  myId: string;
  hostId: string;
  chatMessages: ChatEntry[];
  currentHint: string | null;
  timeRemaining: number;
  lastRoundWord: string | null;
  pendingStrokes: StrokeDataPayload[];
  pendingFills: FillDataPayload[];
  canvasShouldClear: boolean;
  strokeReplay?: StrokeEvent[];
  onSendChat: (text: string) => void;
  onStrokeStart: (x: number, y: number, color: string, size: number, tool: DrawTool) => void;
  onStrokeMove: (points: [number, number][]) => void;
  onStrokeEnd: () => void;
  onFill: (x: number, y: number, color: string) => void;
  onClear: () => void;
  onCanvasClearAck: () => void;
  onStrokeAck: () => void;
  onFillAck: () => void;
  onUndo: () => void;
}

export function GameBoard({
  gameState,
  myId,
  hostId,
  chatMessages,
  currentHint,
  timeRemaining,
  lastRoundWord,
  pendingStrokes,
  pendingFills,
  canvasShouldClear,
  strokeReplay,
  onSendChat,
  onStrokeStart,
  onStrokeMove,
  onStrokeEnd,
  onFill,
  onClear,
  onCanvasClearAck,
  onStrokeAck,
  onFillAck,
  onUndo,
}: GameBoardProps) {
  const isDrawer = gameState.current_drawer_id === myId;
  const myPlayer = gameState.players.find(p => p.id === myId);
  const hasGuessed = myPlayer?.has_guessed ?? false;

  return (
    <div className="game-board">
      {/* Top bar */}
      <div className="game-topbar">
        <div className="round-info">
          Round {gameState.current_round} / {gameState.total_rounds}
        </div>
        <WordHint
          hint={currentHint}
          word={isDrawer ? gameState.current_word : null}
          isDrawer={isDrawer}
          lastRoundWord={lastRoundWord}
        />
        <Timer timeRemaining={timeRemaining} drawTime={gameState.draw_time} />
      </div>

      {/* Main area */}
      <div className="game-main">
        <PlayerList
          players={gameState.players}
          currentDrawerId={gameState.current_drawer_id}
          hostId={hostId}
          myId={myId}
        />
        <Canvas
          isDrawer={isDrawer}
          pendingStrokes={pendingStrokes}
          pendingFills={pendingFills}
          canvasShouldClear={canvasShouldClear}
          strokeReplay={strokeReplay}
          onStrokeStart={onStrokeStart}
          onStrokeMove={onStrokeMove}
          onStrokeEnd={onStrokeEnd}
          onFill={onFill}
          onClear={onClear}
          onCanvasClearAck={onCanvasClearAck}
          onStrokeAck={onStrokeAck}
          onFillAck={onFillAck}
          onUndo={onUndo}
        />
        <ChatBox
          messages={chatMessages}
          onSend={onSendChat}
          isDrawer={isDrawer}
          hasGuessed={hasGuessed}
        />
      </div>
    </div>
  );
}
