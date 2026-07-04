import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, Dimensions, Image as RNImage, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, TRACKLIST_RED, TRACKLIST_GREEN } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

const { width: SCREEN_W } = Dimensions.get("window");

export default function AttacksScreen() {
  const { code, playerId, state, refresh } = useGame();
  const attacks = state?.pending_attacks || [];
  const [currentAttack, setCurrentAttack] = useState<any>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [hits, setHits] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!currentAttack && attacks.length > 0) {
      setCurrentAttack(attacks[0]);
      setPhotoIdx(0);
      setHits([]);
    }
    if (currentAttack) {
      const stillPending = attacks.find((a: any) => a.attack_id === currentAttack.attack_id);
      if (!stillPending) { setCurrentAttack(null); setPhotoIdx(0); setHits([]); }
    }
  }, [attacks, currentAttack]);

  const registerHit = (h: string) => {
    const newHits = [...hits, h];
    setHits(newHits);
    if (newHits.length < currentAttack.photos.length) {
      setPhotoIdx(photoIdx + 1);
    } else {
      // submit
      submit(newHits);
    }
  };

  const submit = async (finalHits: string[]) => {
    if (!code || !playerId || !currentAttack) return;
    setBusy(true);
    try {
      const r = await api.validateAttack(code, {
        player_id: playerId,
        attack_id: currentAttack.attack_id,
        hits: finalHits,
      });
      await refresh();
      setCurrentAttack(null);
      setPhotoIdx(0);
      setHits([]);
      Alert.alert("Dégâts appliqués", `${r.total_damage} dégâts (${r.hits} touchés, ${r.head_hits} tête)${r.death ? "\n\n💀 TU ES MORT" : ""}`);
    } catch (e: any) { Alert.alert("Erreur", e.message); }
    finally { setBusy(false); }
  };

  if (attacks.length === 0) {
    return (
      <SafeAreaView style={s.emptyBg} edges={["top"]}>
        <MaterialCommunityIcons name="bullseye-arrow" size={64} color="#DDD" />
        <Text style={s.emptyTxt}>Aucune attaque en attente</Text>
        <Text style={s.emptySub}>Quand ton adversaire tirera, ses photos apparaîtront ici.</Text>
      </SafeAreaView>
    );
  }

  if (!currentAttack) return null;

  const photo = currentAttack.photos[photoIdx];
  const totalPhotos = currentAttack.photos.length;

  return (
    <SafeAreaView style={s.container} edges={["top"]}>
      <View style={s.header}>
        <Text style={s.title}>{currentAttack.weapon_emoji} {currentAttack.weapon_name}</Text>
        <Text style={s.sub}>De <Text style={{ fontWeight: "900" }}>{currentAttack.sender_pseudo}</Text> · Photo {photoIdx + 1}/{totalPhotos}</Text>
        {currentAttack.distance_far && <Text style={s.distanceLabel}>DISTANCE : LOIN</Text>}
        {currentAttack.special_ammo && <Text style={[s.distanceLabel, { color: TRACKLIST_RED }]}>MUNITION SPÉCIALE : {currentAttack.special_ammo.toUpperCase()}</Text>}
      </View>

      <View style={s.photoBox}>
        <RNImage source={{ uri: photo }} style={s.photo} resizeMode="cover" />
        <View style={s.crosshair} pointerEvents="none">
          <View style={s.crosshairCircle} />
          <View style={[s.crosshairTick, { top: -20, left: 0, width: 2, height: 12 }]} />
          <View style={[s.crosshairTick, { bottom: -20, left: 0, width: 2, height: 12 }]} />
          <View style={[s.crosshairTick, { left: -20, top: 0, width: 12, height: 2 }]} />
          <View style={[s.crosshairTick, { right: -20, top: 0, width: 12, height: 2 }]} />
        </View>
      </View>

      <View style={s.actions}>
        <Pressable style={[s.actionBtn, { backgroundColor: "#333" }]} onPress={() => registerHit("miss")} disabled={busy} testID="hit-miss">
          <MaterialCommunityIcons name="close-circle" size={22} color="#FFF" />
          <Text style={s.actionTxt}>RATÉ</Text>
        </Pressable>
        <Pressable style={[s.actionBtn, { backgroundColor: "#FF9800" }]} onPress={() => registerHit("body")} disabled={busy} testID="hit-body">
          <MaterialCommunityIcons name="human" size={22} color="#FFF" />
          <Text style={s.actionTxt}>CORPS</Text>
        </Pressable>
        <Pressable style={[s.actionBtn, { backgroundColor: TRACKLIST_RED }]} onPress={() => registerHit("head")} disabled={busy} testID="hit-head">
          <MaterialCommunityIcons name="skull" size={22} color="#FFF" />
          <Text style={s.actionTxt}>TÊTE</Text>
        </Pressable>
      </View>

      <View style={s.progress}>
        {currentAttack.photos.map((_: any, i: number) => (
          <View key={i} style={[s.dot, i < hits.length && s.dotDone, i === photoIdx && s.dotCurrent]} />
        ))}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF" },
  emptyBg: { flex: 1, backgroundColor: "#FFF", justifyContent: "center", alignItems: "center", padding: 32 },
  emptyTxt: { fontSize: 18, fontWeight: "900", marginTop: 16, color: "#111" },
  emptySub: { fontSize: 13, color: "#666", textAlign: "center", marginTop: 8 },
  header: { padding: 16, borderBottomWidth: 2, borderBottomColor: "#111" },
  title: { fontSize: 22, fontWeight: "900", color: "#111" },
  sub: { color: "#666", fontSize: 13, marginTop: 4 },
  distanceLabel: { marginTop: 4, fontSize: 11, fontWeight: "900", color: "#666", letterSpacing: 1 },
  photoBox: { flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center" },
  photo: { width: "100%", height: "100%" },
  crosshair: { position: "absolute", width: 20, height: 20, left: SCREEN_W / 2 - 10, top: "50%", marginTop: -10 },
  crosshairCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: TRACKLIST_RED },
  crosshairTick: { position: "absolute", backgroundColor: TRACKLIST_RED },
  actions: { flexDirection: "row", gap: 4 },
  actionBtn: { flex: 1, paddingVertical: 20, alignItems: "center", justifyContent: "center", gap: 4 },
  actionTxt: { color: "#FFF", fontWeight: "900", letterSpacing: 1, fontSize: 13 },
  progress: { flexDirection: "row", justifyContent: "center", gap: 4, padding: 12, backgroundColor: "#F5F5F5" },
  dot: { width: 12, height: 4, borderRadius: 2, backgroundColor: "#DDD" },
  dotDone: { backgroundColor: TRACKLIST_GREEN },
  dotCurrent: { backgroundColor: TRACKLIST_RED, width: 20 },
});
