import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import * as ImageManipulator from "expo-image-manipulator";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Dimensions, Image as RNImage, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, TRACKLIST_RED } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

export default function CameraScreen() {
  const { code, playerId, state, gameData, refresh } = useGame();
  const [permission, requestPermission] = useCameraPermissions();
  const camRef = useRef<CameraView>(null);
  const [zoom, setZoom] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [burstShots, setBurstShots] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [distanceFar, setDistanceFar] = useState(false);
  const [specialAmmo, setSpecialAmmo] = useState<string | null>(null);
  const [reloadCountdown, setReloadCountdown] = useState(0);

  const me = state?.me;
  const inv = me?.inventory;
  const weaponId = inv?.weapon;
  const weapon = weaponId && gameData?.weapons?.[weaponId];
  const mag = inv?.weapon_mag ?? 0;

  // Reload countdown
  useEffect(() => {
    if (!me?.reload_until) { setReloadCountdown(0); return; }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil(me.reload_until - Date.now() / 1000));
      setReloadCountdown(remaining);
      if (remaining <= 0) refresh();
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [me?.reload_until, refresh]);

  useEffect(() => { if (!permission?.granted) requestPermission(); }, [permission, requestPermission]);

  if (!permission) return <SafeAreaView style={s.center}><ActivityIndicator color={TRACKLIST_RED} /></SafeAreaView>;
  if (!permission.granted) {
    return (
      <SafeAreaView style={s.center}>
        <Text style={{ marginBottom: 12 }}>Autorisation caméra nécessaire</Text>
        <Pressable style={s.smallBtn} onPress={requestPermission}><Text style={{ color: "#FFF" }}>Autoriser</Text></Pressable>
      </SafeAreaView>
    );
  }

  const canZoom = weapon?.zoom;
  const isBurst = weapon?.burst;

  const takeShot = async () => {
    if (!weapon) { Alert.alert("Aucune arme équipée", "Va dans l'onglet Inventaire pour choisir une arme."); return; }
    if (reloadCountdown > 0) return;
    if (mag <= 0) { Alert.alert("Chargeur vide", "Recharge ton arme depuis l'inventaire."); return; }
    if (!camRef.current) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    setBusy(true);
    try {
      const photo = await camRef.current.takePictureAsync({ quality: 0.55, base64: true, skipProcessing: true });
      if (!photo?.base64) return;
      // Overlay crosshair onto photo (simple: keep as-is; app-side rendering shows the crosshair)
      // Compress to save bandwidth
      const compressed = await ImageManipulator.manipulateAsync(photo.uri, [{ resize: { width: 720 } }], { compress: 0.6, base64: true, format: ImageManipulator.SaveFormat.JPEG });
      const b64 = `data:image/jpeg;base64,${compressed.base64}`;
      if (isBurst) {
        setBurstShots((prev) => [...prev, b64]);
      } else {
        setPreview(b64);
      }
    } catch (e) {
      console.log("take error", e);
    } finally {
      setBusy(false);
    }
  };

  const sendSingle = async () => {
    if (!preview || !code || !playerId || !weaponId) return;
    setBusy(true);
    try {
      await api.attack(code, {
        player_id: playerId,
        weapon: weaponId,
        distance_far: distanceFar,
        photos: [preview],
        special_ammo: specialAmmo,
      });
      setPreview(null);
      setSpecialAmmo(null);
      await refresh();
    } catch (e: any) { Alert.alert("Erreur", e.message); }
    finally { setBusy(false); }
  };

  const sendBurst = async () => {
    if (burstShots.length === 0 || !code || !playerId || !weaponId) return;
    setBusy(true);
    try {
      await api.attack(code, {
        player_id: playerId,
        weapon: weaponId,
        distance_far: distanceFar,
        photos: burstShots,
        special_ammo: null,
      });
      setBurstShots([]);
      await refresh();
    } catch (e: any) { Alert.alert("Erreur", e.message); }
    finally { setBusy(false); }
  };

  const doReload = async () => {
    if (!code || !playerId) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      await api.reload(code, { player_id: playerId });
      await refresh();
    } catch (e: any) { Alert.alert("Erreur", e.message); }
  };

  return (
    <View style={s.container}>
      <CameraView ref={camRef} style={StyleSheet.absoluteFillObject} facing="back" zoom={zoom} />

      {/* Crosshair overlay */}
      <View style={s.crosshairContainer} pointerEvents="none">
        <View style={s.crosshairCircle} />
        <View style={[s.crosshairTick, { top: -20, left: 0, width: 2, height: 12 }]} />
        <View style={[s.crosshairTick, { bottom: -20, left: 0, width: 2, height: 12 }]} />
        <View style={[s.crosshairTick, { left: -20, top: 0, width: 12, height: 2 }]} />
        <View style={[s.crosshairTick, { right: -20, top: 0, width: 12, height: 2 }]} />
      </View>

      {/* Top HUD */}
      <SafeAreaView style={s.topHud} edges={["top"]}>
        <View style={s.hudRow}>
          <View style={s.hudPill}>
            <MaterialCommunityIcons name="heart" size={14} color={TRACKLIST_RED} />
            <Text style={s.hudTxt}>{me?.hp ?? "-"}</Text>
          </View>
          <View style={s.hudPill}>
            <MaterialCommunityIcons name="shield" size={14} color="#1a7d6a" />
            <Text style={s.hudTxt}>{me?.shield ?? 0}</Text>
          </View>
          {weapon?.range_penalty || weapon?.long_range_bonus ? (
            <Pressable onPress={() => setDistanceFar(!distanceFar)} style={[s.rangeBtn, distanceFar && s.rangeBtnActive]} testID="range-toggle">
              <Text style={[s.rangeTxt, distanceFar && { color: "#FFF" }]}>
                {weapon.long_range_bonus ? (distanceFar ? "> 20m" : "≤ 20m") : (distanceFar ? "> 4m" : "≤ 4m")}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {canZoom && (
          <View style={s.zoomRow}>
            {[0, 0.3, 0.6, 0.9].map((z) => (
              <Pressable key={z} onPress={() => setZoom(z)} style={[s.zoomBtn, zoom === z && s.zoomBtnActive]} testID={`zoom-${z}`}>
                <Text style={[s.zoomTxt, zoom === z && { color: "#FFF" }]}>{z === 0 ? "1x" : z === 0.3 ? "2x" : z === 0.6 ? "4x" : "6x"}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </SafeAreaView>

      {/* Bottom HUD */}
      <View style={s.bottomHud}>
        <View style={s.weaponInfo}>
          <Text style={s.weaponEmoji}>{weapon?.emoji || "❓"}</Text>
          <Text style={s.weaponName} numberOfLines={1}>{weapon?.name || "Aucune arme"}</Text>
        </View>

        {/* Special ammo toggle row */}
        {weapon && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }} style={{ maxHeight: 44 }}>
            {["stun", "anti_shield", "thief"].map((ammoId) => {
              const count = inv?.ammo?.[ammoId] || 0;
              if (count === 0) return null;
              const isOn = specialAmmo === ammoId;
              return (
                <Pressable key={ammoId} testID={`special-${ammoId}`} onPress={() => setSpecialAmmo(isOn ? null : ammoId)} style={[s.chip, isOn && s.chipActive]}>
                  <Text style={s.chipEmoji}>{gameData?.ammo?.[ammoId]?.emoji}</Text>
                  <Text style={[s.chipTxt, isOn && { color: "#FFF" }]}>{gameData?.ammo?.[ammoId]?.name} ×{count}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <Text style={s.ammoCount} testID="mag-count">{mag} / {weapon?.mag ?? "-"}</Text>

        <View style={s.shootRow}>
          <Pressable onPress={doReload} style={s.sideBtn} testID="reload-btn">
            <MaterialCommunityIcons name="reload" size={26} color="#FFF" />
          </Pressable>
          <Pressable
            testID="shoot-btn"
            onPress={takeShot}
            disabled={busy || reloadCountdown > 0}
            style={({ pressed }) => [s.shootBtn, pressed && { transform: [{ scale: 0.94 }] }, (busy || reloadCountdown > 0) && { opacity: 0.5 }]}
          >
            <View style={s.shootBtnInner} />
          </Pressable>
          <View style={s.sideBtn}>
            {isBurst && burstShots.length > 0 && (
              <Pressable onPress={sendBurst} testID="send-burst">
                <MaterialCommunityIcons name="send" size={26} color="#FFF" />
                <Text style={{ color: "#FFF", fontSize: 11, marginTop: 2 }}>×{burstShots.length}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>

      {/* Preview modal for snapchat-style single shots */}
      <Modal visible={!!preview} animationType="slide" transparent>
        <SafeAreaView style={s.previewBg}>
          {preview && <RNImage source={{ uri: preview }} style={s.previewImg} />}
          <View style={s.previewCrosshair} pointerEvents="none">
            <View style={s.crosshairCircle} />
            <View style={[s.crosshairTick, { top: -20, left: 0, width: 2, height: 12 }]} />
            <View style={[s.crosshairTick, { bottom: -20, left: 0, width: 2, height: 12 }]} />
            <View style={[s.crosshairTick, { left: -20, top: 0, width: 12, height: 2 }]} />
            <View style={[s.crosshairTick, { right: -20, top: 0, width: 12, height: 2 }]} />
          </View>
          <View style={s.previewActions}>
            <Pressable onPress={() => { setPreview(null); }} style={s.trashBtn} testID="preview-cancel">
              <MaterialCommunityIcons name="close" size={24} color="#FFF" />
              <Text style={s.previewBtnTxt}>Annuler (balle perdue)</Text>
            </Pressable>
            <Pressable onPress={sendSingle} disabled={busy} style={s.sendBtn} testID="preview-send">
              {busy ? <ActivityIndicator color="#FFF" /> : (<>
                <MaterialCommunityIcons name="send" size={24} color="#FFF" />
                <Text style={s.previewBtnTxt}>Envoyer</Text>
              </>)}
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Reload overlay */}
      {reloadCountdown > 0 && (
        <View style={s.reloadOverlay} pointerEvents="auto">
          <Text style={s.reloadLabel}>RECHARGEMENT</Text>
          <Text style={s.reloadNum} testID="reload-countdown">{reloadCountdown}</Text>
          <Text style={s.reloadSub}>Impossible d&apos;agir</Text>
        </View>
      )}
    </View>
  );
}

const CROSSHAIR = 20;
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: { flex: 1, backgroundColor: "#FFF", justifyContent: "center", alignItems: "center" },
  smallBtn: { backgroundColor: TRACKLIST_RED, paddingHorizontal: 20, paddingVertical: 12 },

  crosshairContainer: {
    position: "absolute",
    left: SCREEN_W / 2 - CROSSHAIR / 2,
    top: SCREEN_H / 2 - CROSSHAIR / 2 - 40,
    width: CROSSHAIR, height: CROSSHAIR,
  },
  crosshairCircle: {
    width: CROSSHAIR, height: CROSSHAIR, borderRadius: CROSSHAIR / 2,
    borderWidth: 2, borderColor: TRACKLIST_RED, backgroundColor: "transparent",
  },
  crosshairTick: { position: "absolute", backgroundColor: TRACKLIST_RED },

  topHud: { position: "absolute", top: 0, left: 0, right: 0, padding: 12 },
  hudRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  hudPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4 },
  hudTxt: { color: "#FFF", fontWeight: "900", fontSize: 16 },
  rangeBtn: { backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4, borderWidth: 1, borderColor: "#FFF" },
  rangeBtnActive: { backgroundColor: TRACKLIST_RED, borderColor: TRACKLIST_RED },
  rangeTxt: { color: "#FFF", fontWeight: "700", fontSize: 12 },
  zoomRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  zoomBtn: { backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4, borderWidth: 1, borderColor: "#FFF" },
  zoomBtnActive: { backgroundColor: TRACKLIST_RED, borderColor: TRACKLIST_RED },
  zoomTxt: { color: "#FFF", fontWeight: "700", fontSize: 11 },

  bottomHud: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: "rgba(0,0,0,0.85)", paddingBottom: 24, paddingTop: 12 },
  weaponInfo: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8 },
  weaponEmoji: { fontSize: 22 },
  weaponName: { color: "#FFF", fontWeight: "900", fontSize: 15 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: "#FFF", paddingHorizontal: 8, paddingVertical: 5, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.1)" },
  chipActive: { backgroundColor: TRACKLIST_RED, borderColor: TRACKLIST_RED },
  chipEmoji: { fontSize: 12 },
  chipTxt: { color: "#FFF", fontSize: 11, fontWeight: "700" },
  ammoCount: { color: "#FFF", textAlign: "center", fontSize: 20, fontWeight: "900", marginTop: 8 },
  shootRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", marginTop: 8 },
  sideBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(255,255,255,0.15)", justifyContent: "center", alignItems: "center" },
  shootBtn: { width: 80, height: 80, borderRadius: 40, borderWidth: 5, borderColor: "#FFF", justifyContent: "center", alignItems: "center" },
  shootBtnInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#FFF" },

  previewBg: { flex: 1, backgroundColor: "#000", justifyContent: "space-between" },
  previewImg: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%", resizeMode: "cover" },
  previewCrosshair: { position: "absolute", left: SCREEN_W / 2 - 10, top: SCREEN_H / 2 - 10 - 40, width: 20, height: 20 },
  previewActions: { flexDirection: "row", gap: 8, padding: 16, marginTop: "auto" },
  trashBtn: { flex: 1, backgroundColor: "#444", padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  sendBtn: { flex: 1, backgroundColor: TRACKLIST_RED, padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  previewBtnTxt: { color: "#FFF", fontWeight: "900", fontSize: 13 },

  reloadOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.9)", justifyContent: "center", alignItems: "center" },
  reloadLabel: { color: TRACKLIST_RED, fontWeight: "900", fontSize: 24, letterSpacing: 3 },
  reloadNum: { color: "#FFF", fontSize: 120, fontWeight: "900", marginVertical: 20 },
  reloadSub: { color: "#999", fontSize: 14, letterSpacing: 2 },
});
