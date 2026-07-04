import AsyncStorage from "@react-native-async-storage/async-storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

async function req(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const text = await res.text();
  let data: any;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { detail: text }; }
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

export const api = {
  gameData: () => req("/game-data"),
  join: (body: any) => req("/rooms/join", { method: "POST", body: JSON.stringify(body) }),
  state: (code: string, playerId: string) =>
    req(`/rooms/${code}/state?player_id=${playerId}`),
  profile: (code: string, body: any) =>
    req(`/rooms/${code}/profile`, { method: "POST", body: JSON.stringify(body) }),
  clearNotifs: (code: string, playerId: string) =>
    req(`/rooms/${code}/notifications/clear`, {
      method: "POST",
      body: JSON.stringify({ player_id: playerId }),
    }),
  addInventory: (code: string, body: any) =>
    req(`/rooms/${code}/add-inventory`, { method: "POST", body: JSON.stringify(body) }),
  removeItem: (code: string, body: any) =>
    req(`/rooms/${code}/remove-item`, { method: "POST", body: JSON.stringify(body) }),
  switchWeapon: (code: string, body: any) =>
    req(`/rooms/${code}/switch-weapon`, { method: "POST", body: JSON.stringify(body) }),
  reload: (code: string, body: any) =>
    req(`/rooms/${code}/reload`, { method: "POST", body: JSON.stringify(body) }),
  consumeShot: (code: string, body: any) =>
    req(`/rooms/${code}/consume-shot`, { method: "POST", body: JSON.stringify(body) }),
  attack: (code: string, body: any) =>
    req(`/rooms/${code}/attack`, { method: "POST", body: JSON.stringify(body) }),
  validateAttack: (code: string, body: any) =>
    req(`/rooms/${code}/validate-attack`, { method: "POST", body: JSON.stringify(body) }),
  useItem: (code: string, body: any) =>
    req(`/rooms/${code}/use-item`, { method: "POST", body: JSON.stringify(body) }),
  reset: (code: string, body: any) =>
    req(`/rooms/${code}/reset`, { method: "POST", body: JSON.stringify(body) }),
  resetInventory: (code: string, body: any) =>
    req(`/rooms/${code}/reset-inventory`, { method: "POST", body: JSON.stringify(body) }),
  locatorRespond: (code: string, body: any) =>
    req(`/rooms/${code}/locator-respond`, { method: "POST", body: JSON.stringify(body) }),
};

const SK = { code: "tl_code", pid: "tl_pid", pseudo: "tl_pseudo", avatar: "tl_avatar" };

export const session = {
  async save(code: string, playerId: string, pseudo: string, avatar: string | null) {
    await AsyncStorage.multiSet([
      [SK.code, code],
      [SK.pid, playerId],
      [SK.pseudo, pseudo],
      [SK.avatar, avatar || ""],
    ]);
  },
  async load() {
    const [c, p, ps, av] = await Promise.all([
      AsyncStorage.getItem(SK.code),
      AsyncStorage.getItem(SK.pid),
      AsyncStorage.getItem(SK.pseudo),
      AsyncStorage.getItem(SK.avatar),
    ]);
    return { code: c, playerId: p, pseudo: ps || "Joueur", avatar: av || null };
  },
  async clear() {
    await AsyncStorage.multiRemove([SK.code, SK.pid]);
  },
};

export const TRACKLIST_RED = "#D90429";
export const TRACKLIST_GREEN = "#A3E4D7";
