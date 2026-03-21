import React, { useRef, useEffect, useState, useCallback } from 'react';
import type { ChatEntry } from '../../hooks/useGameState';

interface ChatBoxProps {
  messages: ChatEntry[];
  onSend: (text: string) => void;
  isDrawer: boolean;
  hasGuessed: boolean;
}

export function ChatBox({ messages, onSend, isDrawer, hasGuessed }: ChatBoxProps) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    onSend(text);
    setInput('');
  }, [input, onSend]);

  const disabled = isDrawer || hasGuessed;
  const placeholder = isDrawer
    ? 'Drawers can\'t chat during drawing'
    : hasGuessed
    ? '✓ You already guessed correctly!'
    : 'Type your guess...';

  return (
    <div className="chatbox">
      <div className="chat-messages" aria-live="polite" aria-label="Chat messages">
        {messages.map(msg => (
          <div
            key={msg.id}
            className={`chat-msg ${msg.is_correct ? 'correct' : ''}`}
          >
            <span className="chat-name">{msg.player_name}:</span>{' '}
            <span className="chat-text">{msg.text}</span>
            {msg.is_correct && <span className="guess-badge">✓</span>}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          id="chat-input"
          className="chat-input"
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          maxLength={80}
          autoComplete="off"
        />
        <button
          id="chat-send"
          type="submit"
          className="chat-send"
          disabled={disabled || !input.trim()}
        >
          ➤
        </button>
      </form>
    </div>
  );
}
