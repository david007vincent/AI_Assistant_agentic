import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

load_dotenv(dotenv_path=Path(__file__).resolve().parents[2] / ".env", override=True)


def _normalize_database_url(raw_url: str) -> str:
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]

    # Azure Database for PostgreSQL requires SSL.
    if "postgresql+psycopg://" in url and "postgres.database.azure.com" in url and "sslmode=" not in url:
        separator = "&" if "?" in url else "?"
        url = f"{url}{separator}sslmode=require"
    return url


def _is_truthy(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


_raw_database_url = (os.getenv("DATABASE_URL") or "").strip()
_allow_sqlite_fallback = _is_truthy(os.getenv("ALLOW_SQLITE_FALLBACK", "true"))

if _raw_database_url:
    DATABASE_URL = _normalize_database_url(_raw_database_url)
elif _allow_sqlite_fallback:
    DATABASE_URL = "sqlite+aiosqlite:///./assistant.db"
else:
    raise RuntimeError(
        "DATABASE_URL manquante et ALLOW_SQLITE_FALLBACK=false. "
        "Configurez DATABASE_URL (Azure PostgreSQL) dans .env."
    )

engine = create_async_engine(DATABASE_URL, pool_pre_ping=True)
async_session_maker = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_async_session():
    async with async_session_maker() as session:
        yield session


async def create_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def migrate_db():
    """Add missing columns to existing tables (safe to run on every startup)."""
    migrations = [
        "ALTER TABLE user_agent ADD COLUMN category TEXT DEFAULT 'Général'",
    ]
    async with engine.begin() as conn:
        for stmt in migrations:
            try:
                await conn.execute(text(stmt))
            except Exception:
                pass  # Column already exists
