import React, { useState, useCallback } from 'react';
import type { Room } from '../../types/game';

interface LobbyProps {
  rooms: Room[];
  onCreateRoom: (name: string, isPrivate: boolean, maxPlayers: number, rounds: number, drawTime: number, wordCount: number, hintCount: number) => void;
  onJoinRoom: (roomId: string, name: string) => void;
  onRefreshRooms: () => void;
  isLoading: boolean;
  errorMsg: string | null;
}

export function Lobby({ rooms, onCreateRoom, onJoinRoom, onRefreshRooms, isLoading, errorMsg }: LobbyProps) {
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [rounds, setRounds] = useState(3);
  const [drawTime, setDrawTime] = useState(80);
  const [wordCount, setWordCount] = useState(3);
  const [hintCount, setHintCount] = useState(2);
  const [tab, setTab] = useState<'create' | 'join' | 'browse'>('create');

  const handleCreate = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateRoom(name.trim(), isPrivate, maxPlayers, rounds, drawTime, wordCount, hintCount);
  }, [name, isPrivate, maxPlayers, rounds, drawTime, wordCount, hintCount, onCreateRoom]);

  const handleJoin = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !joinCode.trim()) return;
    onJoinRoom(joinCode.trim(), name.trim());
  }, [name, joinCode, onJoinRoom]);

  return (
    <div className="lobby-layout">
      <div className="lobby-sidebar">
        <div className="lobby-hero">
          <h1 className="logo-text">Skribbl</h1>
        </div>

        {/* Name input always visible */}
        <div className="form-group">
          <label htmlFor="player-name">Player Name</label>
          <input
            id="player-name"
            className="input-field"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Enter your name..."
            maxLength={20}
            autoComplete="off"
          />
        </div>

        {/* Tabs */}
        <div className="tab-bar">
          <button id="tab-create" className={`tab-btn ${tab === 'create' ? 'active' : ''}`} onClick={() => setTab('create')}>Create</button>
          <button id="tab-join" className={`tab-btn ${tab === 'join' ? 'active' : ''}`} onClick={() => setTab('join')}>Join Code</button>
        </div>

        {tab === 'create' && (
          <form onSubmit={handleCreate} className="lobby-form">
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="max-players">Max Players</label>
                <select id="max-players" className="input-field" value={maxPlayers} onChange={e => setMaxPlayers(+e.target.value)}>
                  {[2,3,4,5,6,7,8].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="rounds">Rounds</label>
                <select id="rounds" className="input-field" value={rounds} onChange={e => setRounds(+e.target.value)}>
                  {[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="draw-time">Draw Time</label>
                <select id="draw-time" className="input-field" value={drawTime} onChange={e => setDrawTime(+e.target.value)}>
                  {[30,60,80,120].map(n => <option key={n} value={n}>{n}s</option>)}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="word-count">Word Options</label>
                <select id="word-count" className="input-field" value={wordCount} onChange={e => setWordCount(+e.target.value)}>
                  {[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="hint-count">Hints</label>
                <select id="hint-count" className="input-field" value={hintCount} onChange={e => setHintCount(+e.target.value)}>
                  {[0,1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group checkbox-group">
              <label className="checkbox-label">
                <input type="checkbox" checked={isPrivate} onChange={e => setIsPrivate(e.target.checked)} id="is-private" />
                Private Room
              </label>
            </div>
            <button id="create-room-btn" type="submit" className="btn-primary" disabled={!name.trim() || isLoading}>
              {isLoading ? 'Creating...' : 'Create Room'}
            </button>
          </form>
        )}

        {tab === 'join' && (
          <form onSubmit={handleJoin} className="lobby-form">
            <div className="form-group">
              <label htmlFor="room-code">Room Code</label>
              <input
                id="room-code"
                className="input-field"
                type="text"
                value={joinCode}
                onChange={e => setJoinCode(e.target.value)}
                placeholder="Paste code..."
                autoComplete="off"
              />
            </div>
            <button id="join-room-btn" type="submit" className="btn-primary" disabled={!name.trim() || !joinCode.trim() || isLoading}>
              {isLoading ? 'Joining...' : 'Join Room'}
            </button>
          </form>
        )}

        {errorMsg && <div className="error-msg">{errorMsg}</div>}
      </div>

      <div className="lobby-main">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h2>Public Rooms</h2>
          <button className="btn-ghost" onClick={onRefreshRooms} id="refresh-rooms-btn">Refresh</button>
        </div>
        <div className="room-list">
          {rooms.length === 0 ? (
            <div className="no-rooms">No public rooms available. Create one to get started.</div>
          ) : (
            rooms.map(room => (
              <div key={room.id} className="room-row">
                <div className="room-info">
                  <span className="room-players">{room.player_count ?? 0}/{room.max_players} players</span>
                  <span className="room-id-text">{room.id.slice(0, 8)}</span>
                </div>
                <button
                  className="btn-secondary"
                  onClick={() => onJoinRoom(room.id, name.trim())}
                  disabled={!name.trim() || isLoading}
                  id={`join-room-${room.id}`}
                >
                  Join
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
