from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.sql import func
from db.database import Base


class WordEntry(Base):
    __tablename__ = "word_list"
    id = Column(Integer, primary_key=True)
    word = Column(Text, nullable=False)
    difficulty = Column(String(20), default="medium")


class GameSession(Base):
    __tablename__ = "game_sessions"
    id = Column(String, primary_key=True)
    room_id = Column(String)
    played_at = Column(DateTime, server_default=func.now())
    winner_id = Column(String, nullable=True)
    winner_name = Column(String, nullable=True)
    player_count = Column(Integer, default=0)


class PlayerScore(Base):
    __tablename__ = "player_scores"
    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String, ForeignKey("game_sessions.id"))
    player_name = Column(String)
    score = Column(Integer)
