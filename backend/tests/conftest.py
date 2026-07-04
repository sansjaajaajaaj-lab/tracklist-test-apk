"""Shared pytest fixtures for Tracklist backend tests."""
import os
import uuid
import pytest
import requests
from dotenv import load_dotenv
from pathlib import Path

# Load frontend env to get public backend URL
FRONTEND_ENV = Path(__file__).resolve().parents[2] / "frontend" / ".env"
load_dotenv(FRONTEND_ENV)

BASE_URL = (
    os.environ.get("EXPO_BACKEND_URL")
    or os.environ.get("EXPO_PUBLIC_BACKEND_URL")
).rstrip("/")


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _rand_code(prefix="TEST"):
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


@pytest.fixture
def rand_code():
    return _rand_code


@pytest.fixture
def two_player_room(api):
    """Create a room with two players. Returns (code, p1_id, p2_id)."""
    code = _rand_code("ROOM")
    r1 = api.post(f"{BASE_URL}/api/rooms/join",
                  json={"code": code, "pseudo": "TEST_P1"})
    assert r1.status_code == 200, r1.text
    p1 = r1.json()["player_id"]

    r2 = api.post(f"{BASE_URL}/api/rooms/join",
                  json={"code": code, "pseudo": "TEST_P2"})
    assert r2.status_code == 200, r2.text
    p2 = r2.json()["player_id"]

    return code, p1, p2
