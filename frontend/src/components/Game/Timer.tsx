import React from 'react';

interface TimerProps {
  timeRemaining: number;
  drawTime: number;
}

export function Timer({ timeRemaining, drawTime }: TimerProps) {
  const pct = drawTime > 0 ? (timeRemaining / drawTime) * 100 : 0;
  const urgent = timeRemaining <= 15;

  return (
    <div className="timer-wrap">
      <div className={`timer-count ${urgent ? 'urgent' : ''}`}>⏱ {timeRemaining}s</div>
      <div className="timer-bar-bg">
        <div
          className={`timer-bar-fill ${urgent ? 'urgent' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
