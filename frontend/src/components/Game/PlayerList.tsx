import React from 'react';
import type { Player } from '../../types/game';

interface PlayerListProps {
  players: Player[];
  currentDrawerId: string | null;
  hostId: string;
  myId: string;
}

export function PlayerList({ players, currentDrawerId, hostId, myId }: PlayerListProps) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <div className="player-list" aria-label="Players">
      <h3 className="player-list-title">Players</h3>
      {sorted.map((player, i) => (
        <div
          key={player.id}
          className={`player-card ${player.id === myId ? 'me' : ''} ${!player.is_connected ? 'offline' : ''}`}
        >
          <div className="player-rank">{i + 1}</div>
          <div className="player-info">
            <div className="player-name">
              {player.name}
              {player.id === myId && <span className="badge me-badge">You</span>}
              {player.id === hostId && <span className="badge host-badge">Host</span>}
              {player.id === currentDrawerId && <span className="badge draw-badge">✏️</span>}
              {player.has_guessed && <span className="badge guess-badge-sm">✓</span>}
              {!player.is_connected && <span className="badge offline-badge">●</span>}
            </div>
            <div className="player-score">{player.score} pts</div>
          </div>
        </div>
      ))}
    </div>
  );
}
