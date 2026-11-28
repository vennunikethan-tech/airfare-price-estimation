"""
AIRFAREQ — Database Configuration Module
========================================
Manages PostgreSQL connection lifecycle, SQLAlchemy session factory,
URL sanitization/normalization, and database telemetry probes.
"""

import os
import time
import logging
import urllib.parse
from typing import Generator
from contextlib import contextmanager

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session

# Load environment variables from .env
load_dotenv()

logger = logging.getLogger("airfareq.database")


def normalize_database_url(raw_url: str) -> str:
    """
    Safely handle database URLs where special characters (such as '@' or ':')
    in the password may cause standard URI parsers to misidentify the host.
    """
    if not raw_url:
        return ""

    raw_url = raw_url.strip()
    if "://" not in raw_url:
        return raw_url

    scheme, rest = raw_url.split("://", 1)
    if "/" in rest:
        authority, database = rest.split("/", 1)
    else:
        authority, database = rest, ""

    # If authority contains multiple '@' characters, password contains '@'
    if authority.count("@") > 1:
        userinfo, hostport = authority.rsplit("@", 1)
        if ":" in userinfo:
            user, pwd = userinfo.split(":", 1)
            # URL-encode password if it contains unencoded '@'
            encoded_pwd = urllib.parse.quote_plus(urllib.parse.unquote_plus(pwd))
            authority = f"{user}:{encoded_pwd}@{hostport}"
            raw_url = f"{scheme}://{authority}/{database}"

    return raw_url


# Retrieve DATABASE_URL from environment with fallback
DEFAULT_URL = "postgresql+psycopg://postgres:Nikethan%402008@localhost:5432/airfareq_db"
RAW_DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_URL)
DATABASE_URL = normalize_database_url(RAW_DATABASE_URL)

# Initialize SQLAlchemy engine with connection pool
engine = create_engine(
    DATABASE_URL,
    pool_size=10,
    max_overflow=20,
    pool_recycle=1800,
    pool_pre_ping=True
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency for yielding database sessions."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def db_session() -> Generator[Session, None, None]:
    """Context manager for database sessions outside route handlers."""
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def check_db_connection() -> dict:
    """Verify live PostgreSQL connectivity and measure round-trip latency."""
    t0 = time.time()
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        latency = round((time.time() - t0) * 1000, 2)
        return {
            "status": "connected",
            "database": "airfareq_db",
            "latency_ms": latency,
            "error": None
        }
    except Exception as e:
        logger.error("PostgreSQL health check failed: %s", e)
        return {
            "status": "disconnected",
            "database": "airfareq_db",
            "latency_ms": None,
            "error": str(e)
        }
