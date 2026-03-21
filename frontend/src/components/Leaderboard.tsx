import React from 'react';
import type { Player } from '../types/game';

interface LeaderboardProps {
  leaderboard: Player[];
  isHost: boolean;
  onPlayAgain: () => void;
  onRestart: () => void;
}

export function Leaderboard({ leaderboard, isHost, onPlayAgain, onRestart }: LeaderboardProps) {
  const ranks = ['1st', '2nd', '3rd'];

  return (
    <div className="leaderboard-screen">
      <div className="leaderboard-card">
        <h1 className="leaderboard-title">Game Over</h1>
        <div className="leaderboard-list">
          {leaderboard.map((player, i) => (
            <div key={player.id} className={`lb-row ${i === 0 ? 'winner' : ''}`}>
              <div className="lb-rank">{ranks[i] ?? `${i + 1}th`}</div>
              <div className="lb-name">{player.name}</div>
              <div className="lb-score">{player.score} pts</div>
            </div>
          ))}
        </div>
        <div className="lb-actions">
          {isHost && (
            <button id="restart-game-btn" className="btn-primary mt-4" onClick={onRestart}>
              Restart Game
            </button>
          )}
          <button id="play-again-btn" className="btn-secondary mt-4 mb-4" style={{ width: '100%' }} onClick={onPlayAgain}>
            Leave Room
          </button>
        </div>
        {!isHost && (
          <p className="waiting-hint">Waiting for host to restart...</p>
        )}
      </div>
    </div>
  );
}
