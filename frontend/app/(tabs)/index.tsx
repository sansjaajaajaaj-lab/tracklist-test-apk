import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, TRACKLIST_RED, TRACKLIST_GREEN } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

export default function AccueilScreen() {
  const { code, playerId, pseudo, avatar, state, refresh } = useGame();
  const [busy, setBusy] = useState(false);

  const me = state?.me;
  const opp = state?.opponent_public;

  const doReset = async () => {
    if (!code || !playerId) return;
    setBusy(true);
    try {
      await api.reset(code, { player_id: playerId });
      await refresh();
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={s.container} edges={["top"]}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.headerRow}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={s.avatar} />
          ) : (
            <MaterialCommunityIcons name="account-circle" size={64} color="#DDD" />
          )}
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={s.pseudo} testID="me-pseudo">{pseudo}</Text>
            <Text style={s.codeLbl}>Code : <Text style={s.code}>{code}</Text></Text>
          </View>
        </View>

        <View style={s.statsGrid}>
          <View style={[s.statCard, { borderColor: TRACKLIST_RED }]}>
            <Text style={s.statLabel}>PV</Text>
            <Text style={[s.statValue, { color: TRACKLIST_RED }]} testID="hp-value">{me?.hp ?? "-"}</Text>
            <Text style={s.statMax}>/ 200</Text>
          </View>
          <View style={[s.statCard, { borderColor: "#1a7d6a" }]}>
            <Text style={s.statLabel}>BOUCLIER</Text>
            <Text style={[s.statValue, { color: "#1a7d6a" }]} testID="shield-value">{me?.shield ?? 0}</Text>
            <Text style={s.statMax}>/ 150</Text>
          </View>
        </View>

        <View style={s.statsGrid}>
          <View style={s.statCardSmall}>
            <Text style={s.statLabelSm}>MORTS</Text>
            <Text style={s.statValueSm} testID="deaths-value">{me?.deaths ?? 0}</Text>
          </View>
          <View style={s.statCardSmall}>
            <Text style={s.statLabelSm}>ÉLIMINATIONS</Text>
            <Text style={[s.statValueSm, { color: TRACKLIST_RED }]} testID="kills-value">{me?.kills ?? 0}</Text>
          </View>
        </View>

        <View style={s.oppBox}>
          <Text style={s.oppLabel}>ADVERSAIRE</Text>
          {opp?.connected ? (
            <View style={s.oppRow}>
              {opp.avatar ? (
                <Image source={{ uri: opp.avatar }} style={s.oppAvatar} />
              ) : (
                <MaterialCommunityIcons name="account" size={44} color="#111" />
              )}
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={s.oppName} testID="opp-pseudo">{opp.pseudo}</Text>
                <Text style={s.oppSub}>Morts : {opp.deaths}  ·  Élim : {opp.kills}</Text>
              </View>
              <View style={s.dot} />
            </View>
          ) : (
            <Text style={s.oppWaiting}>En attente que ton ami rejoigne avec le code <Text style={{ fontWeight: "900" }}>{code}</Text></Text>
          )}
        </View>

        <Pressable onPress={doReset} disabled={busy} style={[s.resetBtn, busy && { opacity: 0.5 }]} testID="reset-btn">
          {busy ? <ActivityIndicator color="#FFF" /> : (
            <>
              <MaterialCommunityIcons name="refresh" size={20} color="#FFF" />
              <Text style={s.resetTxt}>RÉINITIALISER PV + BOUCLIER</Text>
            </>
          )}
        </Pressable>
        <Text style={s.hint}>La réinitialisation ne touche pas ton arme, tes objets ni tes munitions.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF" },
  scroll: { padding: 16, paddingBottom: 32 },
  headerRow: { flexDirection: "row", alignItems: "center", padding: 12, borderWidth: 2, borderColor: "#111" },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  pseudo: { fontSize: 20, fontWeight: "900", color: "#111" },
  codeLbl: { fontSize: 12, color: "#666", marginTop: 2 },
  code: { fontWeight: "900", color: TRACKLIST_RED, letterSpacing: 2 },
  statsGrid: { flexDirection: "row", gap: 8, marginTop: 12 },
  statCard: { flex: 1, borderWidth: 2, padding: 16, alignItems: "center" },
  statLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 2, color: "#111" },
  statValue: { fontSize: 56, fontWeight: "900", lineHeight: 60, marginTop: 4 },
  statMax: { fontSize: 12, color: "#666", marginTop: -4 },
  statCardSmall: { flex: 1, backgroundColor: "#111", padding: 12, alignItems: "center" },
  statLabelSm: { fontSize: 10, fontWeight: "700", letterSpacing: 2, color: "#FFF" },
  statValueSm: { fontSize: 32, fontWeight: "900", color: "#FFF", marginTop: 4 },
  oppBox: { borderWidth: 2, borderColor: "#111", padding: 12, marginTop: 16 },
  oppLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 2, color: "#666", marginBottom: 8 },
  oppRow: { flexDirection: "row", alignItems: "center" },
  oppAvatar: { width: 44, height: 44, borderRadius: 22 },
  oppName: { fontSize: 16, fontWeight: "900", color: "#111" },
  oppSub: { fontSize: 12, color: "#666" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: TRACKLIST_GREEN },
  oppWaiting: { color: "#666", fontSize: 13 },
  resetBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#111", padding: 16, marginTop: 20 },
  resetTxt: { color: "#FFF", fontWeight: "900", letterSpacing: 1 },
  hint: { fontSize: 11, color: "#666", marginTop: 8, textAlign: "center" },
});
