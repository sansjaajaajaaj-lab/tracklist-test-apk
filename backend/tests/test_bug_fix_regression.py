"""Regression tests for the 2 reported bugs in Tracklist (Jan 2026):
- BUG1: add-inventory with kind='ammo' and id='cartridges' still gives +3 (frontend now passes kind override)
- BUG2 is UI-only, verified via Playwright
- Full happy-path 2-player flow: assault_rifle + normal ammo + attack 3 photos + validate head/body/miss -> 80 dmg, mag -3
"""
import os
import uuid
import requests
import pytest

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")


@pytest.fixture(scope="module")
def code():
    # Use unique code to avoid collision with other tests / prior runs
    return f"REG{uuid.uuid4().hex[:5].upper()}"


@pytest.fixture(scope="module")
def players(code):
    """Create room with 2 players A and B."""
    a = requests.post(f"{BASE_URL}/api/rooms/join",
                     json={"code": code, "pseudo": "PlayerA"}).json()
    b = requests.post(f"{BASE_URL}/api/rooms/join",
                     json={"code": code, "pseudo": "PlayerB"}).json()
    return {"a": a["player_id"], "b": b["player_id"]}


# BUG1: verify add-inventory with kind='ammo' id='cartridges' increments by 3
class TestBug1AmmoAdd:
    def test_add_cartridges_ammo_increments_by_3(self, code, players):
        r = requests.post(f"{BASE_URL}/api/rooms/{code}/add-inventory",
                          json={"player_id": players["a"], "kind": "ammo",
                                "id": "cartridges"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["ok"] is True
        assert data["inventory"]["ammo"]["cartridges"] == 3

        # Add again to check pack of 3
        r2 = requests.post(f"{BASE_URL}/api/rooms/{code}/add-inventory",
                           json={"player_id": players["a"], "kind": "ammo",
                                 "id": "cartridges"})
        assert r2.json()["inventory"]["ammo"]["cartridges"] == 6

    def test_add_normal_ammo_increments_by_5(self, code, players):
        r = requests.post(f"{BASE_URL}/api/rooms/{code}/add-inventory",
                          json={"player_id": players["a"], "kind": "ammo",
                                "id": "normal"})
        assert r.status_code == 200
        assert r.json()["inventory"]["ammo"]["normal"] == 5


# Full happy-path regression
class TestHappyPath:
    def test_full_attack_flow(self):
        code = f"HAP{uuid.uuid4().hex[:5].upper()}"
        a = requests.post(f"{BASE_URL}/api/rooms/join",
                         json={"code": code, "pseudo": "A"}).json()["player_id"]
        b = requests.post(f"{BASE_URL}/api/rooms/join",
                         json={"code": code, "pseudo": "B"}).json()["player_id"]

        # A adds weapon assault_rifle
        r = requests.post(f"{BASE_URL}/api/rooms/{code}/add-inventory",
                          json={"player_id": a, "kind": "weapon",
                                "id": "assault_rifle"})
        assert r.status_code == 200
        inv = r.json()["inventory"]
        assert inv["weapon"] == "assault_rifle"
        assert inv["weapon_mag"] == 10  # assault_rifle mag

        # A adds ammo normal +5
        r = requests.post(f"{BASE_URL}/api/rooms/{code}/add-inventory",
                          json={"player_id": a, "kind": "ammo", "id": "normal"})
        assert r.json()["inventory"]["ammo"]["normal"] == 5

        # A attacks with 3 photos (base64 tiny 1x1 jpeg) — mag NOT decremented on attack anymore
        tiny = "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAr/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AB//Z"
        # First simulate frontend behavior: consume-shot 3 times
        for _ in range(3):
            rc = requests.post(f"{BASE_URL}/api/rooms/{code}/consume-shot",
                              json={"player_id": a})
            assert rc.status_code == 200, rc.text
        r = requests.post(f"{BASE_URL}/api/rooms/{code}/attack",
                          json={"player_id": a, "weapon": "assault_rifle",
                                "distance_far": False,
                                "photos": [tiny, tiny, tiny]})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["mag_left"] == 7  # 10-3 from consume-shot; attack doesn't touch mag
        attack_id = data["attack_id"]

        # B sees pending_attacks=1
        state_b = requests.get(f"{BASE_URL}/api/rooms/{code}/state",
                              params={"player_id": b}).json()
        assert len(state_b["pending_attacks"]) == 1

        # B validates with head/body/miss -> 50+30+0 = 80
        r = requests.post(f"{BASE_URL}/api/rooms/{code}/validate-attack",
                          json={"player_id": b, "attack_id": attack_id,
                                "hits": ["head", "body", "miss"]})
        assert r.status_code == 200, r.text
        v = r.json()
        assert v["total_damage"] == 80
        assert v["hits"] == 2
        assert v["head_hits"] == 1

        # Verify B's hp = 200 - 80 = 120
        state_b = requests.get(f"{BASE_URL}/api/rooms/{code}/state",
                              params={"player_id": b}).json()
        assert state_b["me"]["hp"] == 120

        # Verify A's mag persisted at 7
        state_a = requests.get(f"{BASE_URL}/api/rooms/{code}/state",
                              params={"player_id": a}).json()
        assert state_a["me"]["inventory"]["weapon_mag"] == 7
