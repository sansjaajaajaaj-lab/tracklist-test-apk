"""
Tracklist Backend - Companion app for a real-life photo-based shooting game between 2 players.
"""
from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

# ============================================================================
# GAME DATA (weapons, items, ammo definitions)
# ============================================================================

WEAPONS: Dict[str, Dict[str, Any]] = {
    "tactical_shotgun": {"id": "tactical_shotgun", "name": "Fusil à pompe tactique", "emoji": "👺",
        "body": 40, "head": 60, "reload_s": 7, "mag": 5, "ammo": "cartridges",
        "range_penalty": True, "zoom": False, "burst": False},
    "spas12": {"id": "spas12", "name": "Spas 12", "emoji": "👹",
        "body": 60, "head": 100, "reload_s": 16, "mag": 2, "ammo": "cartridges",
        "range_penalty": True, "zoom": False, "burst": False},
    "assault_rifle": {"id": "assault_rifle", "name": "Fusil d'assaut", "emoji": "🚀",
        "body": 30, "head": 50, "reload_s": 7, "mag": 10, "ammo": "normal",
        "range_penalty": False, "zoom": True, "burst": False},
    "sniper": {"id": "sniper", "name": "Sniper", "emoji": "👓",
        "body": 80, "head": 100, "reload_s": 15, "mag": 1, "ammo": "heavy",
        "range_penalty": False, "long_range_bonus": True, "zoom": True, "burst": False},
    "smg": {"id": "smg", "name": "PM", "emoji": "💥",
        "body": 10, "head": 20, "reload_s": 13, "mag": 13, "ammo": "light",
        "range_penalty": False, "zoom": False, "burst": True},
    "carbine": {"id": "carbine", "name": "Carabine", "emoji": "☄️",
        "body": 30, "head": 120, "reload_s": 17, "mag": 1, "ammo": "heavy",
        "range_penalty": False, "zoom": False, "burst": False},
    "sheriff": {"id": "sheriff", "name": "Shérif", "emoji": "🔫",
        "body": 0, "head": 150, "reload_s": 15, "mag": 2, "ammo": "cartridges",
        "range_penalty": False, "zoom": False, "burst": False},
    "double_agent_far": {"id": "double_agent_far", "name": "Agent double (distance)", "emoji": "👓",
        "body": 60, "head": 80, "reload_s": 20, "mag": 2, "ammo": "normal",
        "range_penalty": False, "zoom": True, "burst": False, "companion": "double_agent_close"},
    "double_agent_close": {"id": "double_agent_close", "name": "Agent double (vampire)", "emoji": "🩸",
        "body": 30, "head": 20, "reload_s": 8, "mag": 4, "ammo": "normal",
        "range_penalty": False, "zoom": False, "burst": False, "vampire_head_heal": 10, "companion": "double_agent_far"},
    "viper": {"id": "viper", "name": "Viper", "emoji": "🐍",
        "body": 20, "head": 30, "reload_s": 9, "mag": 11, "ammo": "normal",
        "range_penalty": False, "zoom": False, "burst": False, "streak": [20, 30, 40, 60], "head_bonus": 10},
    "minigun": {"id": "minigun", "name": "Minigun", "emoji": "💥",
        "body": 10, "head": 30, "reload_s": 60, "mag": 20, "ammo": "light",
        "range_penalty": False, "zoom": False, "burst": True, "warmup_s": 3},
}

ITEMS: Dict[str, Dict[str, Any]] = {
    "mini_potion": {"id": "mini_potion", "name": "Mini potion", "emoji": "🧃", "use_s": 3, "stack": 3,
        "effect": "shield", "amount": 30, "shield_cap": 60},
    "big_potion": {"id": "big_potion", "name": "Grosse potion", "emoji": "🍾", "use_s": 5, "stack": 1,
        "effect": "shield", "amount": 60, "shield_cap": 150},
    "flask": {"id": "flask", "name": "Gourde de l'alcoolique", "emoji": "🥃", "use_s": 15, "stack": 1,
        "effect": "shield", "amount": 100, "shield_cap": 150},
    "bandages": {"id": "bandages", "name": "Bandages", "emoji": "🩹", "use_s": 4, "stack": 3,
        "effect": "hp", "amount": 30, "hp_cap": 80},
    "medkit": {"id": "medkit", "name": "Kit de soins", "emoji": "💉", "use_s": 10, "stack": 1,
        "effect": "hp", "amount": 100, "hp_cap": 200},
    "jesus": {"id": "jesus", "name": "Jésus", "emoji": "✨", "use_s": 60, "stack": 1,
        "effect": "revive", "amount": 0},
    "video_grenade": {"id": "video_grenade", "name": "Grenade vidéo", "emoji": "🎥", "use_s": 4, "stack": 1,
        "effect": "special", "amount": 0},
    "campfire": {"id": "campfire", "name": "Feu de camp", "emoji": "🔥", "use_s": 3, "stack": 1,
        "effect": "hp", "amount": 150, "hp_cap": 200, "reveals": True},
    "locator": {"id": "locator", "name": "Localisateur", "emoji": "📍", "use_s": 0, "stack": 1,
        "effect": "locate", "precise": False},
    "precise_locator": {"id": "precise_locator", "name": "Localisateur précis", "emoji": "🎯", "use_s": 0, "stack": 1,
        "effect": "locate", "precise": True},
    "vest": {"id": "vest", "name": "Gilet pare-balles", "emoji": "🛡", "use_s": 0, "stack": 1,
        "effect": "vest"},
    "repulsive_grenade": {"id": "repulsive_grenade", "name": "Grenade répulsive", "emoji": "💣", "use_s": 4, "stack": 1,
        "effect": "special"},
    "knife": {"id": "knife", "name": "Couteau de survie", "emoji": "🔪", "use_s": 0, "stack": 1,
        "effect": "knife", "amount": 200},
}

AMMO_TYPES: Dict[str, Dict[str, Any]] = {
    "cartridges": {"id": "cartridges", "name": "Cartouches", "emoji": "🟥", "per_pack": 3},
    "normal": {"id": "normal", "name": "Balles normales", "emoji": "🟨", "per_pack": 5},
    "heavy": {"id": "heavy", "name": "Balles lourdes", "emoji": "⬛", "per_pack": 2},
    "light": {"id": "light", "name": "Balles légères", "emoji": "🟦", "per_pack": 8},
    "stun": {"id": "stun", "name": "Balle de stunt", "emoji": "⚡", "per_pack": 1, "special": True},
    "anti_shield": {"id": "anti_shield", "name": "Balle anti-shield", "emoji": "🟪", "per_pack": 1, "special": True},
    "thief": {"id": "thief", "name": "Balle voleuse", "emoji": "🟩", "per_pack": 1, "special": True},
}

DEFAULT_INVENTORY = {
    "weapon": None,
    "weapon_mag": 0,
    "items": [None, None],
    "ammo": {k: 0 for k in AMMO_TYPES.keys()},
}

# ============================================================================
# Models
# ============================================================================

class JoinRoomReq(BaseModel):
    code: str
    pseudo: str = "Joueur"
    avatar: Optional[str] = None  # base64 string
    player_id: Optional[str] = None  # if reconnecting

class ProfileUpdate(BaseModel):
    player_id: str
    pseudo: Optional[str] = None
    avatar: Optional[str] = None

class AttackReq(BaseModel):
    player_id: str
    weapon: str
    distance_far: bool = False  # >4m or >20m for range-modified weapons
    photos: List[str]  # base64 strings
    special_ammo: Optional[str] = None  # stun / anti_shield / thief

class ValidateAttackReq(BaseModel):
    player_id: str
    attack_id: str
    hits: List[str]  # "miss" | "body" | "head" per photo, same order

class UseItemReq(BaseModel):
    player_id: str
    slot: int  # 0 or 1 (regular slot), -1 = knife

class ReloadReq(BaseModel):
    player_id: str

class SwitchWeaponReq(BaseModel):
    player_id: str
    weapon: str  # weapon id (must be in owned_weapons)

class AddInventoryReq(BaseModel):
    player_id: str
    kind: str  # "weapon" | "item" | "ammo"
    id: str
    slot: Optional[int] = None  # for items

class LocatorReq(BaseModel):
    player_id: str
    precise: bool = False

class LocatorRespondReq(BaseModel):
    player_id: str
    locator_id: str
    message: str
    photo: Optional[str] = None

# ============================================================================
# Helpers
# ============================================================================

def now_iso():
    return datetime.now(timezone.utc).isoformat()

def new_player(pseudo: str, avatar: Optional[str]) -> Dict[str, Any]:
    return {
        "player_id": str(uuid.uuid4()),
        "pseudo": pseudo,
        "avatar": avatar,
        "hp": 200,
        "shield": 0,
        "deaths": 0,
        "kills": 0,
        "inventory": {
            "weapon": None,
            "weapon_mag": 0,
            "items": [None, None],
            "ammo": {k: 0 for k in AMMO_TYPES.keys()},
            "owned_weapons": [],
        },
        "reload_until": None,
        "vest_active": False,
        "viper_streak": 0,
        "stunned_until": None,
        "jesus_until": None,
        "notifications": [],
    }

def get_room_or_404(code: str):
    return db.rooms.find_one({"code": code}, {"_id": 0})

async def update_player(code: str, player_id: str, updates: Dict[str, Any]):
    set_fields = {}
    for k, v in updates.items():
        set_fields[f"players.$[p].{k}"] = v
    await db.rooms.update_one(
        {"code": code},
        {"$set": set_fields},
        array_filters=[{"p.player_id": player_id}],
    )

async def push_notification(code: str, player_id: str, notif: Dict[str, Any]):
    notif["id"] = str(uuid.uuid4())
    notif["timestamp"] = now_iso()
    await db.rooms.update_one(
        {"code": code},
        {"$push": {"players.$[p].notifications": notif}},
        array_filters=[{"p.player_id": player_id}],
    )

def find_player(room, player_id):
    for p in room["players"]:
        if p["player_id"] == player_id:
            return p
    return None

def find_opponent(room, player_id):
    for p in room["players"]:
        if p["player_id"] != player_id:
            return p
    return None

# ============================================================================
# ROUTES
# ============================================================================

@api_router.get("/")
async def root():
    return {"message": "Tracklist API"}

@api_router.get("/game-data")
async def game_data():
    return {"weapons": WEAPONS, "items": ITEMS, "ammo": AMMO_TYPES}

@api_router.post("/rooms/join")
async def join_room(req: JoinRoomReq):
    code = req.code.strip()
    if not code:
        raise HTTPException(400, "Code requis")

    room = await db.rooms.find_one({"code": code}, {"_id": 0})

    if room is None:
        # Create room. Give host a default inventory (knife always present via -1 slot).
        p = new_player(req.pseudo, req.avatar)
        room = {"code": code, "players": [p], "created_at": now_iso(),
                "attacks": [], "locators": []}
        await db.rooms.insert_one(dict(room))
        return {"player_id": p["player_id"], "created": True}

    # Existing room
    if req.player_id:
        existing = next((p for p in room["players"] if p["player_id"] == req.player_id), None)
        if existing:
            return {"player_id": req.player_id, "created": False}

    if len(room["players"]) >= 2:
        raise HTTPException(400, "Partie complète (2 joueurs max)")

    p = new_player(req.pseudo, req.avatar)
    await db.rooms.update_one({"code": code}, {"$push": {"players": p}})
    return {"player_id": p["player_id"], "created": False}

@api_router.post("/rooms/{code}/profile")
async def update_profile(code: str, req: ProfileUpdate):
    updates = {}
    if req.pseudo is not None:
        updates["pseudo"] = req.pseudo
    if req.avatar is not None:
        updates["avatar"] = req.avatar
    if updates:
        await update_player(code, req.player_id, updates)
    return {"ok": True}

@api_router.get("/rooms/{code}/state")
async def get_state(code: str, player_id: str):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room:
        raise HTTPException(404, "Partie introuvable")
    me = find_player(room, player_id)
    opp = find_opponent(room, player_id)
    if not me:
        raise HTTPException(404, "Joueur non trouvé")

    # Pending attacks TO me (I need to validate)
    pending_attacks = [a for a in room.get("attacks", [])
                       if a["target_id"] == player_id and a["status"] == "pending"]
    # Notifications for me
    notifs = me.get("notifications", [])

    # Pending locators FOR me (I need to respond)
    pending_locators_for_me = [l for l in room.get("locators", [])
                               if l["target_id"] == player_id and l["status"] == "pending"]
    # Responses to my locators
    my_locators = [l for l in room.get("locators", [])
                   if l["sender_id"] == player_id]

    return {
        "code": code,
        "me": me,
        "opponent_public": {
            "pseudo": opp["pseudo"] if opp else None,
            "avatar": opp["avatar"] if opp else None,
            "deaths": opp["deaths"] if opp else 0,
            "kills": opp["kills"] if opp else 0,
            "connected": opp is not None,
        },
        "pending_attacks": pending_attacks,
        "pending_locators_for_me": pending_locators_for_me,
        "my_locators": my_locators,
        "server_time": now_iso(),
    }

@api_router.post("/rooms/{code}/notifications/clear")
async def clear_notifs(code: str, req: ProfileUpdate):
    await update_player(code, req.player_id, {"notifications": []})
    return {"ok": True}

@api_router.post("/rooms/{code}/add-inventory")
async def add_inventory(code: str, req: AddInventoryReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    inv = me["inventory"]

    if req.kind == "weapon":
        if req.id not in WEAPONS:
            raise HTTPException(400, "Arme inconnue")
        inv["weapon"] = req.id
        inv["weapon_mag"] = WEAPONS[req.id]["mag"]
        if req.id not in inv.get("owned_weapons", []):
            inv.setdefault("owned_weapons", []).append(req.id)
    elif req.kind == "item":
        if req.id not in ITEMS:
            raise HTTPException(400, "Objet inconnu")
        if req.id == "knife":
            raise HTTPException(400, "Le couteau est déjà présent")
        slot = req.slot if req.slot in (0, 1) else 0
        current = inv["items"][slot]
        if current and current["id"] == req.id:
            item_def = ITEMS[req.id]
            current["count"] = min(current.get("count", 1) + 1, item_def.get("stack", 1))
        else:
            inv["items"][slot] = {"id": req.id, "count": 1}
    elif req.kind == "ammo":
        if req.id not in AMMO_TYPES:
            raise HTTPException(400, "Munition inconnue")
        inv["ammo"][req.id] = inv["ammo"].get(req.id, 0) + AMMO_TYPES[req.id]["per_pack"]
    else:
        raise HTTPException(400, "Type invalide")

    await update_player(code, req.player_id, {"inventory": inv})
    return {"ok": True, "inventory": inv}

@api_router.post("/rooms/{code}/remove-item")
async def remove_item(code: str, req: AddInventoryReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    inv = me["inventory"]
    if req.kind == "item" and req.slot in (0, 1):
        inv["items"][req.slot] = None
    elif req.kind == "weapon":
        inv["weapon"] = None
        inv["weapon_mag"] = 0
    await update_player(code, req.player_id, {"inventory": inv})
    return {"ok": True, "inventory": inv}

@api_router.post("/rooms/{code}/switch-weapon")
async def switch_weapon(code: str, req: SwitchWeaponReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    if req.weapon not in WEAPONS:
        raise HTTPException(400, "Arme inconnue")
    inv = me["inventory"]
    inv["weapon"] = req.weapon
    inv["weapon_mag"] = WEAPONS[req.weapon]["mag"]  # switching reloads
    if req.weapon not in inv.get("owned_weapons", []):
        inv.setdefault("owned_weapons", []).append(req.weapon)
    await update_player(code, req.player_id, {"inventory": inv, "reload_until": None, "viper_streak": 0})
    return {"ok": True, "inventory": inv}

@api_router.post("/rooms/{code}/reload")
async def reload_weapon(code: str, req: ReloadReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    inv = me["inventory"]
    if not inv.get("weapon"):
        raise HTTPException(400, "Aucune arme équipée")
    w = WEAPONS[inv["weapon"]]
    reload_end = datetime.now(timezone.utc).timestamp() + w["reload_s"]
    inv["weapon_mag"] = w["mag"]
    await update_player(code, req.player_id, {
        "inventory": inv,
        "reload_until": reload_end,
        "viper_streak": 0,
    })
    return {"ok": True, "reload_seconds": w["reload_s"]}

@api_router.post("/rooms/{code}/consume-shot")
async def consume_shot(code: str, req: ReloadReq):
    """Called on every photo capture (even canceled). Decrements weapon_mag by 1 AND ammo pool by 1 for the weapon's ammo type."""
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    inv = me["inventory"]
    if not inv.get("weapon"):
        raise HTTPException(400, "Aucune arme équipée")

    now_ts = datetime.now(timezone.utc).timestamp()
    if me.get("reload_until") and me["reload_until"] > now_ts:
        raise HTTPException(400, "Rechargement en cours")

    if inv["weapon_mag"] <= 0:
        raise HTTPException(400, "Chargeur vide")

    w = WEAPONS[inv["weapon"]]
    ammo_type = w["ammo"]
    inv["weapon_mag"] -= 1
    inv["ammo"][ammo_type] = max(0, inv["ammo"].get(ammo_type, 0) - 1)

    await update_player(code, req.player_id, {"inventory": inv})
    return {"ok": True, "mag": inv["weapon_mag"], "pool": inv["ammo"][ammo_type]}

@api_router.post("/rooms/{code}/attack")
async def send_attack(code: str, req: AttackReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    opp = find_opponent(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    if not opp: raise HTTPException(400, "L'adversaire n'a pas rejoint")

    if req.weapon not in WEAPONS:
        raise HTTPException(400, "Arme inconnue")
    w = WEAPONS[req.weapon]
    inv = me["inventory"]

    # Check reload
    now_ts = datetime.now(timezone.utc).timestamp()
    if me.get("reload_until") and me["reload_until"] > now_ts:
        raise HTTPException(400, "Rechargement en cours")

    # Check ammo count in inventory ammo pool
    ammo_type = w["ammo"]
    photos_count = len(req.photos)
    if photos_count == 0:
        raise HTTPException(400, "Aucune photo")

    # NOTE: mag and ammo pool are decremented on each photo capture (see /consume-shot).
    # This endpoint just packages the photos to the opponent for validation.

    # Special ammo handling (still consumed here since it's per-attack)
    special = req.special_ammo
    if special:
        if inv["ammo"].get(special, 0) < 1:
            raise HTTPException(400, "Munition spéciale indisponible")
        inv["ammo"][special] -= 1
        if photos_count > 1:
            raise HTTPException(400, "Une munition spéciale = 1 seule photo")

    # Save updated inventory (only relevant if special ammo consumed)
    await update_player(code, req.player_id, {"inventory": inv})

    # Create attack for target to validate
    attack = {
        "attack_id": str(uuid.uuid4()),
        "sender_id": req.player_id,
        "sender_pseudo": me["pseudo"],
        "target_id": opp["player_id"],
        "weapon": req.weapon,
        "weapon_name": w["name"],
        "weapon_emoji": w["emoji"],
        "distance_far": req.distance_far,
        "photos": req.photos,
        "special_ammo": special,
        "status": "pending",
        "created_at": now_iso(),
    }
    await db.rooms.update_one({"code": code}, {"$push": {"attacks": attack}})
    await push_notification(code, opp["player_id"], {
        "type": "attack",
        "title": "Tu as été touché",
        "body": f"{me['pseudo']} t'a attaqué avec {w['emoji']} {w['name']}",
        "attack_id": attack["attack_id"],
    })
    return {"ok": True, "attack_id": attack["attack_id"], "mag_left": inv["weapon_mag"]}

def compute_damage_for_shot(weapon: Dict, hit: str, distance_far: bool, streak_dmg: Optional[int] = None) -> tuple:
    """Returns (dmg, is_head)"""
    if hit == "miss":
        return 0, False
    is_head = hit == "head"
    if streak_dmg is not None:
        base = streak_dmg + (weapon.get("head_bonus", 0) if is_head else 0)
    else:
        base = weapon["head"] if is_head else weapon["body"]
        # Sniper long range bonus
        if weapon.get("long_range_bonus") and distance_far:
            base = 200 if is_head else 100
        # Range penalty
        if weapon.get("range_penalty") and distance_far:
            base = base // 2
    return base, is_head

@api_router.post("/rooms/{code}/validate-attack")
async def validate_attack(code: str, req: ValidateAttackReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")

    attack = next((a for a in room.get("attacks", []) if a["attack_id"] == req.attack_id), None)
    if not attack:
        raise HTTPException(404, "Attaque introuvable")
    if attack["target_id"] != req.player_id:
        raise HTTPException(403, "Pas ta cible")
    if attack["status"] != "pending":
        raise HTTPException(400, "Attaque déjà traitée")
    if len(req.hits) != len(attack["photos"]):
        raise HTTPException(400, "Nombre de validations invalide")

    weapon = WEAPONS[attack["weapon"]]
    special = attack.get("special_ammo")
    sender = find_player(room, attack["sender_id"])

    total_dmg = 0
    head_hits = 0
    hit_count = 0

    # Viper streak (only for viper): consecutive hits scale dmg
    viper_streak = sender.get("viper_streak", 0) if sender else 0

    for i, hit in enumerate(req.hits):
        if hit == "miss":
            if attack["weapon"] == "viper":
                viper_streak = 0
            continue
        hit_count += 1
        if hit == "head":
            head_hits += 1
        if attack["weapon"] == "viper":
            streak_dmg = weapon["streak"][min(viper_streak, len(weapon["streak"]) - 1)]
            dmg, _ = compute_damage_for_shot(weapon, hit, attack["distance_far"], streak_dmg)
            viper_streak += 1
        else:
            dmg, _ = compute_damage_for_shot(weapon, hit, attack["distance_far"])
        total_dmg += dmg

    # Special ammo effects
    stunned = False
    thief = False
    anti_shield_bonus = 0
    if special == "stun" and hit_count > 0:
        stunned = True
    if special == "thief" and hit_count > 0:
        thief = True
    if special == "anti_shield":
        anti_shield_bonus = 40 if me["shield"] > 0 and hit_count > 0 else 0
        if hit_count > 0 and me["shield"] == 0:
            total_dmg = max(0, total_dmg - 20)  # -20 penalty
        total_dmg += anti_shield_bonus

    # Vest absorbs the first hit fully
    if hit_count > 0 and me.get("vest_active"):
        total_dmg = 0
        me["vest_active"] = False

    # Apply damage: shield first, then hp
    dmg_left = total_dmg
    if me["shield"] > 0:
        absorbed = min(me["shield"], dmg_left)
        me["shield"] -= absorbed
        dmg_left -= absorbed
    me["hp"] = max(0, me["hp"] - dmg_left)

    # Vampire heal for sender if double_agent_close head hit
    sender_updates = {}
    if attack["weapon"] == "double_agent_close" and head_hits > 0 and sender:
        heal = 10 * head_hits
        sender["hp"] = min(200, sender["hp"] + heal)
        sender_updates["hp"] = sender["hp"]

    if attack["weapon"] == "viper" and sender:
        sender_updates["viper_streak"] = viper_streak

    # Handle death
    death_happened = False
    if me["hp"] <= 0:
        me["hp"] = 200
        me["shield"] = 0
        me["deaths"] = me.get("deaths", 0) + 1
        me["viper_streak"] = 0
        death_happened = True
        if sender:
            sender["kills"] = sender.get("kills", 0) + 1
            sender_updates["kills"] = sender["kills"]

    if stunned:
        me["stunned_until"] = datetime.now(timezone.utc).timestamp() + 15

    # Mark attack processed
    await db.rooms.update_one(
        {"code": code, "attacks.attack_id": req.attack_id},
        {"$set": {"attacks.$.status": "validated",
                  "attacks.$.hits": req.hits,
                  "attacks.$.total_dmg": total_dmg}}
    )

    # Update target player
    await update_player(code, req.player_id, {
        "hp": me["hp"],
        "shield": me["shield"],
        "deaths": me["deaths"],
        "stunned_until": me.get("stunned_until"),
        "vest_active": me.get("vest_active", False),
        "viper_streak": me.get("viper_streak", 0),
    })

    # Update sender if changes
    if sender_updates and sender:
        await update_player(code, sender["player_id"], sender_updates)

    # Push notifications
    if hit_count > 0:
        await push_notification(code, attack["sender_id"], {
            "type": "hit_confirmed",
            "title": f"Tirs validés : {hit_count}/{len(req.hits)}",
            "body": f"{head_hits} tête, dégâts totaux: {total_dmg}",
        })
    if death_happened:
        await push_notification(code, attack["sender_id"], {
            "type": "elimination",
            "title": "ÉLIMINATION !",
            "body": f"Tu as éliminé {me['pseudo']}",
        })
        await push_notification(code, req.player_id, {
            "type": "death",
            "title": "Tu es mort",
            "body": "PV et bouclier réinitialisés",
        })
    if thief:
        await push_notification(code, req.player_id, {
            "type": "thief",
            "title": "Balle voleuse !",
            "body": "Choisis un objet à détruire dans ton inventaire",
        })

    return {"ok": True, "total_damage": total_dmg, "hits": hit_count, "head_hits": head_hits, "death": death_happened}

@api_router.post("/rooms/{code}/use-item")
async def use_item(code: str, req: UseItemReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    opp = find_opponent(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    inv = me["inventory"]

    now_ts = datetime.now(timezone.utc).timestamp()
    if me.get("reload_until") and me["reload_until"] > now_ts:
        raise HTTPException(400, "Rechargement en cours")

    if req.slot == -1:
        # knife
        return {"ok": True, "item": "knife", "info": "Utilise le couteau IRL (one tap)"}

    if req.slot not in (0, 1):
        raise HTTPException(400, "Slot invalide")

    slot_item = inv["items"][req.slot]
    if not slot_item:
        raise HTTPException(400, "Slot vide")

    item_id = slot_item["id"]
    item_def = ITEMS[item_id]
    updates: Dict[str, Any] = {}
    notif_msg = ""

    effect = item_def["effect"]
    if effect == "hp":
        cap = item_def.get("hp_cap", 200)
        if me["hp"] >= cap:
            raise HTTPException(400, f"PV déjà à {cap} ou plus")
        me["hp"] = min(cap if item_def["amount"] < 200 else 200, me["hp"] + item_def["amount"])
        updates["hp"] = me["hp"]
        notif_msg = f"+{item_def['amount']} PV"
        # Campfire reveals position: send opponent a notification
        if item_def.get("reveals") and opp:
            await push_notification(code, opp["player_id"], {
                "type": "campfire",
                "title": "Feu de camp détecté !",
                "body": f"{me['pseudo']} a allumé un feu de camp",
            })
    elif effect == "shield":
        cap = item_def.get("shield_cap", 150)
        if me["shield"] >= cap:
            raise HTTPException(400, f"Bouclier déjà à {cap} ou plus")
        me["shield"] = min(cap if item_def["amount"] < 150 else 150, me["shield"] + item_def["amount"])
        updates["shield"] = me["shield"]
        notif_msg = f"+{item_def['amount']} bouclier"
    elif effect == "vest":
        me["vest_active"] = True
        updates["vest_active"] = True
        notif_msg = "Gilet activé"
    elif effect == "revive":
        me["jesus_until"] = now_ts + 60
        updates["jesus_until"] = me["jesus_until"]
        notif_msg = "Jésus actif (1 min)"
    elif effect == "locate":
        # Create pending locator
        locator = {
            "locator_id": str(uuid.uuid4()),
            "sender_id": req.player_id,
            "sender_pseudo": me["pseudo"],
            "target_id": opp["player_id"] if opp else None,
            "precise": bool(item_def.get("precise")),
            "status": "pending",
            "created_at": now_iso(),
            "message": None,
            "photo": None,
        }
        await db.rooms.update_one({"code": code}, {"$push": {"locators": locator}})
        if opp:
            await push_notification(code, opp["player_id"], {
                "type": "locator",
                "title": "Localisateur reçu !",
                "body": ("Envoie un message + photo" if item_def.get("precise") else "Envoie un message à l'adversaire"),
                "locator_id": locator["locator_id"],
                "precise": bool(item_def.get("precise")),
            })
        notif_msg = "Localisateur envoyé, en attente de réponse"
    elif effect == "special":
        notif_msg = "Grenade lancée (validation via attaque)"

    # Decrement count and remove if 0
    slot_item["count"] = slot_item.get("count", 1) - 1
    if slot_item["count"] <= 0:
        inv["items"][req.slot] = None
    updates["inventory"] = inv

    await update_player(code, req.player_id, updates)
    return {"ok": True, "info": notif_msg}

@api_router.post("/rooms/{code}/locator-respond")
async def locator_respond(code: str, req: LocatorRespondReq):
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    locator = next((l for l in room.get("locators", []) if l["locator_id"] == req.locator_id), None)
    if not locator: raise HTTPException(404, "Localisateur introuvable")
    if locator["target_id"] != req.player_id: raise HTTPException(403, "Pas ta cible")
    if locator["status"] != "pending": raise HTTPException(400, "Déjà répondu")

    await db.rooms.update_one(
        {"code": code, "locators.locator_id": req.locator_id},
        {"$set": {"locators.$.status": "answered",
                  "locators.$.message": req.message,
                  "locators.$.photo": req.photo,
                  "locators.$.answered_at": now_iso()}}
    )
    await push_notification(code, locator["sender_id"], {
        "type": "locator_reply",
        "title": "Réponse localisateur",
        "body": req.message[:60],
    })
    return {"ok": True}

@api_router.post("/rooms/{code}/reset")
async def reset_stats(code: str, req: ReloadReq):
    """Reset HP + shield only for the requesting player. Keeps inventory, weapons, ammo."""
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    await update_player(code, req.player_id, {
        "hp": 200,
        "shield": 0,
        "deaths": 0,
        "kills": 0,
        "vest_active": False,
        "viper_streak": 0,
        "reload_until": None,
        "stunned_until": None,
        "jesus_until": None,
    })
    return {"ok": True}


@api_router.post("/rooms/{code}/reset-inventory")
async def reset_inventory(code: str, req: ReloadReq):
    """Reset inventory: no weapon, empty item slots, all ammo counters to 0."""
    room = await db.rooms.find_one({"code": code}, {"_id": 0})
    if not room: raise HTTPException(404, "Partie introuvable")
    me = find_player(room, req.player_id)
    if not me: raise HTTPException(404, "Joueur non trouvé")
    fresh_inv = {
        "weapon": None,
        "weapon_mag": 0,
        "items": [None, None],
        "ammo": {k: 0 for k in AMMO_TYPES.keys()},
        "owned_weapons": [],
    }
    await update_player(code, req.player_id, {
        "inventory": fresh_inv,
        "reload_until": None,
        "vest_active": False,
        "viper_streak": 0,
    })
    return {"ok": True}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
