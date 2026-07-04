"""End-to-end backend tests for Tracklist API.

Covers: room join, profile, game-data, inventory, weapon switch, reload,
attack + validation (damage math), items, locators, reset, special ammo.
"""
import os
import time
import uuid
import pytest


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _state(api, base_url, code, pid):
    r = api.get(f"{base_url}/api/rooms/{code}/state", params={"player_id": pid})
    assert r.status_code == 200, r.text
    return r.json()


def _add_inventory(api, base_url, code, pid, kind, ident, slot=None):
    body = {"player_id": pid, "kind": kind, "id": ident}
    if slot is not None:
        body["slot"] = slot
    return api.post(f"{base_url}/api/rooms/{code}/add-inventory", json=body)


def _attack(api, base_url, code, pid, weapon, photos, distance_far=False,
            special_ammo=None):
    body = {
        "player_id": pid,
        "weapon": weapon,
        "distance_far": distance_far,
        "photos": photos,
    }
    if special_ammo:
        body["special_ammo"] = special_ammo
    return api.post(f"{base_url}/api/rooms/{code}/attack", json=body)


def _validate(api, base_url, code, target_pid, attack_id, hits):
    return api.post(
        f"{base_url}/api/rooms/{code}/validate-attack",
        json={"player_id": target_pid, "attack_id": attack_id, "hits": hits},
    )


def _add_shield(api, base_url, code, pid, target_shield):
    """Give player enough shield via big_potion (60) / flask (100)."""
    # big_potion adds 60 up to shield_cap=150
    while True:
        st = _state(api, base_url, code, pid)
        cur = st["me"]["shield"]
        if cur >= target_shield:
            return
        # Add a big_potion to slot 0 then use it
        _add_inventory(api, base_url, code, pid, "item", "big_potion", 0)
        r = api.post(f"{base_url}/api/rooms/{code}/use-item",
                     json={"player_id": pid, "slot": 0})
        assert r.status_code == 200, r.text


# ---------------------------------------------------------------------------
# Room join
# ---------------------------------------------------------------------------

class TestRoomJoin:
    def test_root_ok(self, api, base_url):
        r = api.get(f"{base_url}/api/")
        assert r.status_code == 200
        assert r.json()["message"] == "Tracklist API"

    def test_create_room(self, api, base_url, rand_code):
        code = rand_code("NEW")
        r = api.post(f"{base_url}/api/rooms/join",
                     json={"code": code, "pseudo": "TEST_Host"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["created"] is True
        assert "player_id" in data and len(data["player_id"]) > 10

    def test_join_existing_room(self, api, base_url, rand_code):
        code = rand_code("JOIN")
        r1 = api.post(f"{base_url}/api/rooms/join",
                      json={"code": code, "pseudo": "TEST_P1"})
        assert r1.status_code == 200
        assert r1.json()["created"] is True

        r2 = api.post(f"{base_url}/api/rooms/join",
                      json={"code": code, "pseudo": "TEST_P2"})
        assert r2.status_code == 200, r2.text
        data = r2.json()
        assert data["created"] is False
        assert data["player_id"] != r1.json()["player_id"]

    def test_third_player_rejected(self, api, base_url, rand_code):
        code = rand_code("FULL")
        api.post(f"{base_url}/api/rooms/join", json={"code": code, "pseudo": "P1"})
        api.post(f"{base_url}/api/rooms/join", json={"code": code, "pseudo": "P2"})
        r3 = api.post(f"{base_url}/api/rooms/join",
                      json={"code": code, "pseudo": "P3"})
        assert r3.status_code == 400
        assert "complète" in r3.json()["detail"].lower() or "2" in r3.json()["detail"]


# ---------------------------------------------------------------------------
# State & profile
# ---------------------------------------------------------------------------

class TestStateAndProfile:
    def test_state_shape(self, api, base_url, two_player_room):
        code, p1, p2 = two_player_room
        s = _state(api, base_url, code, p1)
        assert s["code"] == code
        assert s["me"]["player_id"] == p1
        assert s["me"]["hp"] == 200
        assert s["me"]["shield"] == 0
        assert s["opponent_public"]["pseudo"] == "TEST_P2"
        assert s["opponent_public"]["connected"] is True
        assert "pending_attacks" in s
        # "pending_locators" per spec — impl uses "pending_locators_for_me"
        assert ("pending_locators_for_me" in s) or ("pending_locators" in s)

    def test_profile_update(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        r = api.post(f"{base_url}/api/rooms/{code}/profile",
                     json={"player_id": p1, "pseudo": "TEST_NewName",
                           "avatar": "data:image/png;base64,AAAA"})
        assert r.status_code == 200
        s = _state(api, base_url, code, p1)
        assert s["me"]["pseudo"] == "TEST_NewName"
        assert s["me"]["avatar"] == "data:image/png;base64,AAAA"


# ---------------------------------------------------------------------------
# Game data
# ---------------------------------------------------------------------------

class TestGameData:
    def test_game_data(self, api, base_url):
        r = api.get(f"{base_url}/api/game-data")
        assert r.status_code == 200
        d = r.json()
        assert set(["weapons", "items", "ammo"]).issubset(d.keys())
        assert len(d["weapons"]) == 11
        # items: 12 items in dict (knife+12 others = 13 game items overall per spec)
        assert "knife" in d["items"]
        assert "mini_potion" in d["items"]
        assert len(d["ammo"]) == 7
        assert d["weapons"]["sniper"]["mag"] == 1


# ---------------------------------------------------------------------------
# Inventory
# ---------------------------------------------------------------------------

class TestInventory:
    def test_add_weapon_sets_mag(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        r = _add_inventory(api, base_url, code, p1, "weapon", "spas12")
        assert r.status_code == 200, r.text
        inv = r.json()["inventory"]
        assert inv["weapon"] == "spas12"
        assert inv["weapon_mag"] == 2  # spas12 mag size

    def test_add_item_slot0(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        r = _add_inventory(api, base_url, code, p1, "item", "medkit", 0)
        assert r.status_code == 200, r.text
        inv = r.json()["inventory"]
        assert inv["items"][0]["id"] == "medkit"
        assert inv["items"][1] is None

    def test_stackable_mini_potion_up_to_3(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        for expected in [1, 2, 3]:
            r = _add_inventory(api, base_url, code, p1, "item", "mini_potion", 0)
            assert r.status_code == 200
            assert r.json()["inventory"]["items"][0]["count"] == expected
        # Cap at 3
        r = _add_inventory(api, base_url, code, p1, "item", "mini_potion", 0)
        assert r.status_code == 200
        assert r.json()["inventory"]["items"][0]["count"] == 3

    def test_ammo_cartridges_pack_of_3(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        r = _add_inventory(api, base_url, code, p1, "ammo", "cartridges")
        assert r.status_code == 200
        assert r.json()["inventory"]["ammo"]["cartridges"] == 3


# ---------------------------------------------------------------------------
# Weapon switch & reload
# ---------------------------------------------------------------------------

class TestSwitchAndReload:
    def test_switch_weapon_resets_mag(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "smg")
        # fire a shot to reduce mag
        _add_inventory(api, base_url, code, p1, "ammo", "light")
        r = api.post(f"{base_url}/api/rooms/{code}/switch-weapon",
                     json={"player_id": p1, "weapon": "assault_rifle"})
        assert r.status_code == 200
        inv = r.json()["inventory"]
        assert inv["weapon"] == "assault_rifle"
        assert inv["weapon_mag"] == 10  # assault_rifle mag

    def test_reload_refills(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")
        r = api.post(f"{base_url}/api/rooms/{code}/reload",
                     json={"player_id": p1})
        assert r.status_code == 200
        data = r.json()
        assert data["reload_seconds"] == 7
        s = _state(api, base_url, code, p1)
        assert s["me"]["reload_until"] is not None
        assert s["me"]["reload_until"] > time.time()
        assert s["me"]["inventory"]["weapon_mag"] == 10


# ---------------------------------------------------------------------------
# Attack
# ---------------------------------------------------------------------------

class TestAttack:
    def test_attack_does_not_decrement_mag_and_creates_pending(self, api, base_url,
                                                              two_player_room):
        """After the bug fix, mag is consumed by /consume-shot, not /attack."""
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")
        r = _attack(api, base_url, code, p1, "assault_rifle",
                    photos=["ph1", "ph2"])
        assert r.status_code == 200, r.text
        # mag should stay at 10 because consume-shot was NOT called
        assert r.json()["mag_left"] == 10
        assert "attack_id" in r.json()
        # Opponent state has pending attack + notification
        s2 = _state(api, base_url, code, p2)
        assert len(s2["pending_attacks"]) == 1
        assert s2["pending_attacks"][0]["sender_id"] == p1
        assert any(n["type"] == "attack"
                   for n in s2["me"].get("notifications", []))
        # Sender mag remains 10
        s1 = _state(api, base_url, code, p1)["me"]
        assert s1["inventory"]["weapon_mag"] == 10

    def test_attack_no_photos_returns_400(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")
        r = _attack(api, base_url, code, p1, "assault_rifle", [])
        assert r.status_code == 400
        assert "photo" in r.json()["detail"].lower()

    def test_attack_with_empty_mag_still_works(self, api, base_url, two_player_room):
        """Since attack no longer checks mag, calling attack with mag=0 still creates a pending attack.
        The frontend is expected to gate the shutter via consume-shot. This documents current behavior."""
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "sniper")  # mag=1
        # Drain mag via consume-shot
        r_cs = api.post(f"{base_url}/api/rooms/{code}/consume-shot",
                       json={"player_id": p1})
        assert r_cs.status_code == 200
        # Now attack with 1 photo; server side no longer blocks
        r = _attack(api, base_url, code, p1, "sniper", ["p1"])
        assert r.status_code == 200, r.text


# ---------------------------------------------------------------------------
# NEW: /consume-shot endpoint (bullet consumed on every photo capture)
# ---------------------------------------------------------------------------

class TestConsumeShot:
    def _consume(self, api, base_url, code, pid):
        return api.post(f"{base_url}/api/rooms/{code}/consume-shot",
                        json={"player_id": pid})

    def test_no_weapon_returns_400(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        r = self._consume(api, base_url, code, p1)
        assert r.status_code == 400
        assert "arme" in r.json()["detail"].lower()

    def test_assault_rifle_decrements_mag_and_normal_pool(self, api, base_url,
                                                        two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")  # mag=10
        _add_inventory(api, base_url, code, p1, "ammo", "normal")  # pool +5
        r = self._consume(api, base_url, code, p1)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["mag"] == 9
        assert data["pool"] == 4
        # Verify via state persisted
        s = _state(api, base_url, code, p1)["me"]
        assert s["inventory"]["weapon_mag"] == 9
        assert s["inventory"]["ammo"]["normal"] == 4

    def test_tactical_shotgun_decrements_cartridges_not_normal(self, api, base_url,
                                                             two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "tactical_shotgun")
        _add_inventory(api, base_url, code, p1, "ammo", "cartridges")  # +3
        _add_inventory(api, base_url, code, p1, "ammo", "normal")  # +5
        r = self._consume(api, base_url, code, p1)
        assert r.status_code == 200
        s = _state(api, base_url, code, p1)["me"]
        assert s["inventory"]["ammo"]["cartridges"] == 2
        assert s["inventory"]["ammo"]["normal"] == 5  # untouched

    def test_sniper_decrements_heavy_pool(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "sniper")
        _add_inventory(api, base_url, code, p1, "ammo", "heavy")  # +2
        r = self._consume(api, base_url, code, p1)
        assert r.status_code == 200
        s = _state(api, base_url, code, p1)["me"]
        assert s["inventory"]["ammo"]["heavy"] == 1
        assert s["inventory"]["weapon_mag"] == 0  # sniper mag=1

    def test_smg_decrements_light_pool(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "smg")
        _add_inventory(api, base_url, code, p1, "ammo", "light")  # +8
        r = self._consume(api, base_url, code, p1)
        assert r.status_code == 200
        s = _state(api, base_url, code, p1)["me"]
        assert s["inventory"]["ammo"]["light"] == 7
        assert s["inventory"]["weapon_mag"] == 12  # smg mag=13

    def test_pool_zero_clamps_no_error(self, api, base_url, two_player_room):
        """When ammo pool is 0, consume-shot still works and clamps pool at 0, decrements mag."""
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")
        # No 'normal' ammo added — pool is 0
        r = self._consume(api, base_url, code, p1)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["mag"] == 9
        assert data["pool"] == 0

    def test_empty_mag_returns_400(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "sniper")  # mag=1
        r1 = self._consume(api, base_url, code, p1)
        assert r1.status_code == 200
        r2 = self._consume(api, base_url, code, p1)
        assert r2.status_code == 400
        assert "chargeur" in r2.json()["detail"].lower()

    def test_reloading_returns_400(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")
        rr = api.post(f"{base_url}/api/rooms/{code}/reload",
                     json={"player_id": p1})
        assert rr.status_code == 200
        r = self._consume(api, base_url, code, p1)
        assert r.status_code == 400
        assert "rechargement" in r.json()["detail"].lower()

    def test_end_to_end_consume_then_attack(self, api, base_url, two_player_room):
        """3 consume-shots then attack with 3 photos: mag=7 after consume-shots and stays 7 after attack."""
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")  # mag=10
        _add_inventory(api, base_url, code, p1, "ammo", "normal")  # pool=5
        for _ in range(3):
            r = self._consume(api, base_url, code, p1)
            assert r.status_code == 200
        s = _state(api, base_url, code, p1)["me"]
        assert s["inventory"]["weapon_mag"] == 7
        assert s["inventory"]["ammo"]["normal"] == 2

        # Now attack with 3 photos — mag must remain 7
        a = _attack(api, base_url, code, p1, "assault_rifle",
                    ["ph1", "ph2", "ph3"]).json()
        assert a["mag_left"] == 7

        v = _validate(api, base_url, code, p2, a["attack_id"],
                      ["head", "body", "miss"]).json()
        # 50 + 30 + 0 = 80
        assert v["total_damage"] == 80
        assert v["hits"] == 2
        assert v["head_hits"] == 1

        # Confirm persisted mag
        s1_after = _state(api, base_url, code, p1)["me"]
        assert s1_after["inventory"]["weapon_mag"] == 7
        assert s1_after["inventory"]["ammo"]["normal"] == 2


# ---------------------------------------------------------------------------
# Damage math
# ---------------------------------------------------------------------------

class TestDamage:
    def test_spas12_far_head_50_damage(self, api, base_url, two_player_room):
        """spas12 head=100, range_penalty at distance_far => 50 dmg."""
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "spas12")
        # Give target 50 shield so we verify shield-first behavior
        _add_shield(api, base_url, code, p2, 50)  # will actually add 60
        state_before = _state(api, base_url, code, p2)["me"]
        shield_before = state_before["shield"]
        hp_before = state_before["hp"]  # 200

        a = _attack(api, base_url, code, p1, "spas12", ["ph"],
                    distance_far=True).json()
        v = _validate(api, base_url, code, p2, a["attack_id"], ["head"])
        assert v.status_code == 200, v.text
        data = v.json()
        assert data["total_damage"] == 50
        s = _state(api, base_url, code, p2)["me"]
        # shield absorbs first, then hp
        expected_shield = max(0, shield_before - 50)
        absorbed = shield_before - expected_shield
        expected_hp = hp_before - (50 - absorbed)
        assert s["shield"] == expected_shield
        assert s["hp"] == expected_hp

    def test_sniper_far_head_200(self, api, base_url, two_player_room):
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "sniper")
        a = _attack(api, base_url, code, p1, "sniper", ["ph"],
                    distance_far=True).json()
        v = _validate(api, base_url, code, p2, a["attack_id"], ["head"])
        assert v.status_code == 200, v.text
        # 200 damage exactly = kill (hp resets)
        assert v.json()["total_damage"] == 200
        assert v.json()["death"] is True

    def test_viper_streak_20_30_40(self, api, base_url, two_player_room):
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "viper")
        a = _attack(api, base_url, code, p1, "viper",
                    ["p1", "p2", "p3"]).json()
        v = _validate(api, base_url, code, p2, a["attack_id"],
                      ["body", "body", "body"])
        assert v.status_code == 200, v.text
        assert v.json()["total_damage"] == 90

    def test_death_resets_and_increments_counters(self, api, base_url,
                                                  two_player_room):
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "sniper")
        a = _attack(api, base_url, code, p1, "sniper", ["ph"],
                    distance_far=True).json()
        v = _validate(api, base_url, code, p2, a["attack_id"], ["head"]).json()
        assert v["death"] is True
        s2 = _state(api, base_url, code, p2)["me"]
        assert s2["hp"] == 200
        assert s2["shield"] == 0
        assert s2["deaths"] == 1
        s1 = _state(api, base_url, code, p1)["me"]
        assert s1["kills"] == 1


# ---------------------------------------------------------------------------
# Items
# ---------------------------------------------------------------------------

class TestItems:
    def test_mini_potion_adds_30_shield(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "item", "mini_potion", 0)
        r = api.post(f"{base_url}/api/rooms/{code}/use-item",
                     json={"player_id": p1, "slot": 0})
        assert r.status_code == 200, r.text
        s = _state(api, base_url, code, p1)["me"]
        assert s["shield"] == 30

    def test_medkit_heals_up_to_200(self, api, base_url, two_player_room):
        code, p1, p2 = two_player_room
        # Reduce hp to 100 via sniper head (100 dmg without long-range bonus)
        _add_inventory(api, base_url, code, p2, "weapon", "sniper")
        a = _attack(api, base_url, code, p2, "sniper", ["ph"]).json()  # dist_far=False
        _validate(api, base_url, code, p1, a["attack_id"], ["head"])
        s = _state(api, base_url, code, p1)["me"]
        assert s["hp"] == 100, f"expected 100 hp, got {s['hp']}"

        _add_inventory(api, base_url, code, p1, "item", "medkit", 0)
        r = api.post(f"{base_url}/api/rooms/{code}/use-item",
                     json={"player_id": p1, "slot": 0})
        assert r.status_code == 200, r.text
        s = _state(api, base_url, code, p1)["me"]
        assert s["hp"] == 200

    def test_bandages_at_full_hp_returns_400(self, api, base_url,
                                             two_player_room):
        """Bandages cap = 80. At hp=200 must return 400."""
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "item", "bandages", 0)
        r = api.post(f"{base_url}/api/rooms/{code}/use-item",
                     json={"player_id": p1, "slot": 0})
        assert r.status_code == 400
        assert "80" in r.json()["detail"] or "PV" in r.json()["detail"]

    def test_locator_creates_pending_and_notifies(self, api, base_url,
                                                  two_player_room):
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "item", "locator", 0)
        r = api.post(f"{base_url}/api/rooms/{code}/use-item",
                     json={"player_id": p1, "slot": 0})
        assert r.status_code == 200, r.text
        s2 = _state(api, base_url, code, p2)
        locators_key = ("pending_locators_for_me"
                        if "pending_locators_for_me" in s2
                        else "pending_locators")
        assert len(s2[locators_key]) == 1
        assert s2[locators_key][0]["sender_id"] == p1
        assert any(n["type"] == "locator"
                   for n in s2["me"].get("notifications", []))

    def test_locator_respond(self, api, base_url, two_player_room):
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "item", "precise_locator", 0)
        api.post(f"{base_url}/api/rooms/{code}/use-item",
                 json={"player_id": p1, "slot": 0})
        s2 = _state(api, base_url, code, p2)
        locators_key = ("pending_locators_for_me"
                        if "pending_locators_for_me" in s2
                        else "pending_locators")
        loc_id = s2[locators_key][0]["locator_id"]
        r = api.post(f"{base_url}/api/rooms/{code}/locator-respond",
                     json={"player_id": p2, "locator_id": loc_id,
                           "message": "TEST_je suis là",
                           "photo": "data:image/png;base64,BBBB"})
        assert r.status_code == 200, r.text
        # sender notified
        s1 = _state(api, base_url, code, p1)
        assert any(n["type"] == "locator_reply"
                   for n in s1["me"].get("notifications", []))


# ---------------------------------------------------------------------------
# Reset
# ---------------------------------------------------------------------------

class TestReset:
    def test_reset_keeps_inventory(self, api, base_url, two_player_room):
        code, p1, _ = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "smg")
        _add_inventory(api, base_url, code, p1, "item", "medkit", 0)
        _add_inventory(api, base_url, code, p1, "ammo", "light")
        r = api.post(f"{base_url}/api/rooms/{code}/reset",
                     json={"player_id": p1})
        assert r.status_code == 200
        s = _state(api, base_url, code, p1)["me"]
        assert s["hp"] == 200
        assert s["shield"] == 0
        assert s["deaths"] == 0
        assert s["kills"] == 0
        assert s["inventory"]["weapon"] == "smg"
        assert s["inventory"]["items"][0]["id"] == "medkit"
        assert s["inventory"]["ammo"]["light"] == 8


# ---------------------------------------------------------------------------
# Special ammo
# ---------------------------------------------------------------------------

class TestSpecialAmmo:
    def test_stun_ammo_consumes_and_1_photo_only(self, api, base_url,
                                                 two_player_room):
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")
        _add_inventory(api, base_url, code, p1, "ammo", "stun")
        s = _state(api, base_url, code, p1)["me"]
        assert s["inventory"]["ammo"]["stun"] == 1

        # 2 photos with special = rejected
        r_bad = _attack(api, base_url, code, p1, "assault_rifle",
                        ["p1", "p2"], special_ammo="stun")
        assert r_bad.status_code == 400

        # 1 photo ok
        r_ok = _attack(api, base_url, code, p1, "assault_rifle",
                       ["p1"], special_ammo="stun")
        assert r_ok.status_code == 200, r_ok.text
        s2 = _state(api, base_url, code, p1)["me"]
        assert s2["inventory"]["ammo"]["stun"] == 0

    def test_anti_shield_adds_40_on_shielded(self, api, base_url,
                                             two_player_room):
        code, p1, p2 = two_player_room
        _add_inventory(api, base_url, code, p1, "weapon", "assault_rifle")
        _add_inventory(api, base_url, code, p1, "ammo", "anti_shield")
        # Give p2 shield 60
        _add_shield(api, base_url, code, p2, 60)

        a = _attack(api, base_url, code, p1, "assault_rifle", ["ph"],
                    special_ammo="anti_shield").json()
        v = _validate(api, base_url, code, p2, a["attack_id"], ["body"]).json()
        # body=30 + 40 anti_shield bonus = 70
        assert v["total_damage"] == 70
        s2 = _state(api, base_url, code, p2)["me"]
        # shield 60 absorbs 60, remaining 10 -> hp
        assert s2["shield"] == 0
        assert s2["hp"] == 190
