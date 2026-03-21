# Intern Assignment: skribbl.io Clone

## Overview
Build an end-to-end clone of skribbl.io – a free online multiplayer drawing and guessing (pictionary) game.

### How it works:
- Players join a room (public or private)
- Each round, one player draws a chosen word; others try to guess it
- Guessing correctly earns points; highest score wins
- Turns rotate so everyone draws

---

## Core Requirements

1. Multiplayer rooms (public + private)
2. Turn-based drawing
3. Real-time drawing via WebSockets
4. Word selection system
5. Scoring + leaderboard
6. Real-time sync (drawing, chat, guesses)

---

## Feature Breakdown

### Room & Lobby

| Feature        | Description |
|----------------|------------|
| Create room    | Host creates room with settings |
| Join room      | Via link or code |
| Lobby          | Player list, ready-up, start game |
| Private room   | Invite-only |
| Public room    | Open matchmaking |

---

### Game Flow

| Feature         | Description |
|----------------|------------|
| Word selection  | Pick 1 of N words (1–5) |
| Drawing         | Real-time synced strokes |
| Guessing        | Chat-based guessing |
| Hints           | Letters revealed over time |
| Round end       | Timer or correct guess |
| Game end        | Winner + leaderboard |

---

## Drawing Tools

| Feature      | Description |
|-------------|------------|
| Brush/Pen   | Basic drawing |
| Colors      | Multiple options |
| Brush size  | Thin / Thick |
| Eraser      | Remove strokes |
| Undo        | Undo last stroke |
| Clear       | Clear canvas (drawer only) |

---

## Chat & Guessing

| Feature                   | Description |
|--------------------------|------------|
| Guess input              | Send guess to server |
| Chat                     | General messages |
| Correct guess notification | “PlayerX guessed the word!” |
| Hint display             | Letters revealed over time |

---

## Room Settings

| Setting     | Options |
|------------|--------|
| Max players | 2–20 |
| Rounds      | 2–10 |
| Draw time   | 15–240 sec |
| Word count  | 1–5 |
| Hints       | 0–5 or disabled |
| Word mode   | Normal / Hidden / Combination |

---

## Tech Stack

| Layer      | Technology | Purpose |
|------------|-----------|--------|
| Frontend   | React / Next.js / Vue | UI |
| Canvas     | HTML5 Canvas / Fabric.js | Drawing |
| Backend    | Node.js / FastAPI | Game logic |
| Real-time  | Socket.IO / ws | Sync |
| Database   | PostgreSQL / MongoDB / SQLite | Storage |
| Words      | JSON / DB | Word lists |

---

## Recommended Stack

- Frontend: React + TypeScript + Vite  
- Canvas: HTML5 Canvas (or Fabric.js)  
- Backend: Node.js + Express  
- WebSockets: Socket.IO  
- Database: SQLite / PostgreSQL  

---

## WebSocket Events

### Room & Lobby

| Event         | Direction | Payload | Description |
|--------------|----------|--------|------------|
| create_room  | Client → Server | `{ hostName, settings }` | Create room |
| join_room    | Client → Server | `{ roomId, playerName }` | Join room |
| player_joined| Server → Clients | `{ player, players }` | Broadcast join |
| player_left  | Server → Clients | `{ playerId, players }` | Broadcast leave |
| start_game   | Client → Server | `{}` | Host starts game |

---

### Game State

| Event        | Payload |
|-------------|--------|
| game_state  | `{ phase, round, drawerId, word, hints }` |
| round_start | `{ drawerId, wordOptions, drawTime }` |
| word_chosen | `{ word }` |
| round_end   | `{ word, scores, nextDrawer }` |
| game_over   | `{ winner, leaderboard }` |

---

### Drawing Events

| Event        | Payload |
|-------------|--------|
| draw_start  | `{ x, y, color, size }` |
| draw_move   | `{ x, y }` |
| draw_end    | `{}` |
| draw_data   | `{ stroke }` |
| canvas_clear| `{}` |
| draw_undo   | `{}` |

---

### Chat & Guessing

| Event          | Payload |
|---------------|--------|
| guess         | `{ text }` |
| guess_result  | `{ correct, playerId, playerName, points }` |
| chat          | `{ text }` |
| chat_message  | `{ playerId, playerName, text }` |

---

## Functional Requirements

### Must Have
- Room creation
- Join via link/code
- Lobby system
- Turn-based gameplay
- Real-time drawing
- Word selection
- Guessing + scoring
- Leaderboard
- Game end state
- Basic drawing tools

---

### Should Have
- Hints
- Chat system
- Timer countdown
- Private rooms

---

### Nice to Have
- Categories
- Eraser tool
- Kick/ban
- Votekick
- Multi-language support

---

## Deployment

Use:
- Render (full-stack + WebSockets)
- Railway
- Vercel (frontend only)
- Netlify (frontend only)

**Requirement:**
- Must be publicly accessible
- Core flow must work (room → draw → guess → score)
- Include live URL in README

---

## Code Understanding

Be ready to explain:
- Drawing sync logic
- Game state management
- WebSocket communication
- Word matching logic
- Deployment setup

---

## Deliverables

1. Working deployed app  
2. README.md (setup + live URL)  
3. Architecture overview  
4. Code walkthrough readiness  

---

## Bonus Ideas

- OOP WebSocket server (Room, Game, Player classes)
- Configurable settings
- Word modes
- Moderation tools
- Custom words
- Avatars
- Spectator mode
- Replay system

---

## Resources

- skribbl.io (reference)
- Socket.IO Docs
- HTML5 Canvas API
- Fabric.js
- Render / Vercel / Railway / Netlify