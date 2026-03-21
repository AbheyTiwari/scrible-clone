import React from 'react';

interface WordHintProps {
  hint: string | null;
  word: string | null;     // only set for drawer
  isDrawer: boolean;
  lastRoundWord: string | null;
}

export function WordHint({ hint, word, isDrawer, lastRoundWord }: WordHintProps) {
  if (lastRoundWord) {
    return (
      <div className="word-hint reveal">
        The word was: <span className="word-reveal">{lastRoundWord}</span>
      </div>
    );
  }

  if (isDrawer && word) {
    return (
      <div className="word-hint drawer">
        Draw: <span className="word-actual">{word}</span>
      </div>
    );
  }

  if (!hint) return <div className="word-hint placeholder">Waiting...</div>;

  // Render hint with animated letter boxes
  const chars = hint.split('');
  return (
    <div className="word-hint guesser">
      {chars.map((ch, i) => {
        if (ch === ' ') return <span key={i} className="word-space" />;
        if (ch === '_') return <span key={i} className="word-blank" />;
        return <span key={i} className="word-blank revealed">{ch}</span>;
      })}
    </div>
  );
}
