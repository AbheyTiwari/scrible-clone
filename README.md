# Skribbl.io Clone — Production Edition

A high-performance, real-time multiplayer drawing and guessing game built with **FastAPI**, **React**, and **TypeScript**. 

This iteration abandons the generic "tutorial project" feel in favor of a **vibrant, asymmetric Modern SaaS aesthetic** inspired by Linear and Vercel, paired with a bulletproof **Pydantic-enforced WebSocket backend**.

---

## 🎨 Frontend Features

- **Asymmetric Split-Pane UI**: Dense, precise desktop layouts separating navigation/controls from core data.
- **"Color-Pop" SaaS Aesthetic**: Deep violets, electric accents, animated gradients, and subtle glowing orbs.
- **Micro-Interactions**: Entire app uses bouncy `cubic-bezier(0.34, 1.56, 0.64, 1)` easing, 12px border radii, and soft hover scaling for a premium tactile feel.
- **Robust Canvas Tools**: Quadratic bezier smoothed drawing, bucket fill, history-based undo, eraser, and active cursor tracking.
- **Progressive Gameplay**: 
  - Host configurable rounds, drawing times, hint counts, and word choice amounts.
  - Progressive letter-by-letter hint reveals.
  - Live chat system with instant correct-guess muting.

## ⚙️ Backend Architecture

- **Strict Validation Boundaries**: All inbound and outbound WebSocket payloads are fully validated via `Pydantic` models before reaching the game engine. No silent failures.
- **Clean Transport Separation**: A dedicated `WSHandler` acts as middleware between raw transport and the `GameEngine`.
- **Stateless Broadcasting**: Separated `StrokeBroadcaster` replays full sub-pixel drawings for late-joiners. 
- **Modular HTTP API**: Standardized JSON responses for `/rooms/` allowing lightweight lobby polling without WS overhead.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Python 3.10+

### 1. Start the Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
*(API Docs available at http://localhost:8000/docs)*

### 2. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```
*(App available at http://localhost:5173)*

---

## 🎮 How to Play

1. Open `http://localhost:5173` in your browser.
2. Enter your name and either **Create** a new public/private room or **Join** via an active code.
3. Share the Room Code to invite friends. The game uses real-time HTTP polling on the browse screen and full-duplex WebSockets in-room.
4. **The Drawer:** Gets N word choices. Upon selecting, draws the word. Can use undo, fill, and eraser utilities.
5. **The Guessers:** Type guesses into the chat. The system ignores case. First correct guesser scores maximum points based on time remaining!

---

## 🏗️ Technical Stack

| Layer | Technology |
|---|---|
| **API Transport** | FastAPI HTTP & async WebSockets |
| **Logic & State** | Python 3.11 In-Memory Game Engine FSM |
| **Data Validation**| Pydantic `BaseModel` |
| **Frontend Framework**| React 18, Vite |
| **Type Safety** | TypeScript (Strict Mode) |
| **Styling** | Vanilla CSS (CSS Variables, Grid, Flexbox) |
| **Graphics** | HTML5 `<canvas>` API |
