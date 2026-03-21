import os

CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
DRAW_TIME_SECONDS = int(os.getenv("DRAW_TIME", "80"))
MAX_STROKE_BUFFER = int(os.getenv("MAX_STROKE_BUFFER", "500"))
MAX_PLAYERS_PER_ROOM = int(os.getenv("MAX_PLAYERS", "8"))
ROUNDS_DEFAULT = int(os.getenv("ROUNDS_DEFAULT", "3"))
PING_INTERVAL = 25  # seconds
DB_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./skribbl.db")
