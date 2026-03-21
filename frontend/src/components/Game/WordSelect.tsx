import React from 'react';
import type { Player } from '../../types/game';

interface WordSelectProps {
  isDrawer: boolean;
  wordOptions: string[] | null;
  drawerId: string | null;
  players: Player[];
  onWordChoose: (word: string) => void;
  timeRemaining: number;
}

export function WordSelect({ isDrawer, wordOptions, drawerId, players, onWordChoose, timeRemaining }: WordSelectProps) {
  const drawerName = players.find(p => p.id === drawerId)?.name || 'Someone';

  return (
    <div className="waiting-screen">
      <div className="waiting-card glass text-center">
        <h2>{isDrawer ? 'Choose a Word' : `${drawerName} is choosing a word...`}</h2>
        <div className="timer-badge mb-4">
          {timeRemaining}s
        </div>

        {isDrawer && wordOptions ? (
          <div className="word-options">
            {wordOptions.map(word => (
              <button
                key={word}
                className="btn-primary word-btn"
                onClick={() => onWordChoose(word)}
              >
                {word}
              </button>
            ))}
          </div>
        ) : (
          <div className="waiting-animation">
            <span className="dot">.</span><span className="dot">.</span><span className="dot">.</span>
          </div>
        )}
      </div>
    </div>
  );
}
