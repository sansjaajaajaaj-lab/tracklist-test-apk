import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { TRACKLIST_RED } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

export default function SettingsScreen() {
  const router = useRouter();
  const { code, pseudo, logout } = useGame();
  const [sound, setSound] = useState(true);
  const [vibration, setVibration] = useState(true);

  useEffect(() => {
    (async () => {
      const s = await AsyncStorage.getItem("tl_sound");
      const v = await AsyncStorage.getItem("tl_vib");
      if (s !== null) setSound(s === "1");
      if (v !== null) setVibration(v === "1");
    })();
  }, []);

  const toggle = async (key: "tl_sound" | "tl_vib", val: boolean, setter: any) => {
    setter(val);
    await AsyncStorage.setItem(key, val ? "1" : "0");
  };

  const doLogout = async () => {
    await logout();
    router.replace("/");
  };

  return (
    <SafeAreaView style={s.container} edges={["top"]}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={s.h1}>RÉGLAGES</Text>

        <View style={s.card}>
          <Text style={s.section}>PARTIE</Text>
          <View style={s.infoRow}>
            <Text style={s.infoLabel}>Pseudo</Text>
            <Text style={s.infoVal}>{pseudo}</Text>
          </View>
          <View style={s.infoRow}>
            <Text style={s.infoLabel}>Code de partie</Text>
            <Text style={[s.infoVal, { color: TRACKLIST_RED, fontWeight: "900" }]} testID="settings-code">{code}</Text>
          </View>
        </View>

        <View style={s.card}>
          <Text style={s.section}>SONS ET VIBRATIONS</Text>
          <View style={s.rowToggle}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <MaterialCommunityIcons name="volume-high" size={20} color="#111" />
              <Text style={s.toggleLabel}>Sons</Text>
            </View>
            <Switch value={sound} onValueChange={(v) => toggle("tl_sound", v, setSound)} testID="sound-toggle" trackColor={{ true: TRACKLIST_RED }} />
          </View>
          <View style={s.rowToggle}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <MaterialCommunityIcons name="vibrate" size={20} color="#111" />
              <Text style={s.toggleLabel}>Vibrations</Text>
            </View>
            <Switch value={vibration} onValueChange={(v) => toggle("tl_vib", v, setVibration)} testID="vib-toggle" trackColor={{ true: TRACKLIST_RED }} />
          </View>
        </View>

        <Pressable style={s.logoutBtn} onPress={doLogout} testID="logout-btn">
          <MaterialCommunityIcons name="logout" size={20} color="#FFF" />
          <Text style={s.logoutTxt}>QUITTER LE SALON</Text>
        </Pressable>

        <Text style={s.footer}>Tracklist · v1.0 · Fait pour toi et ton ami</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF" },
  scroll: { padding: 16 },
  h1: { fontSize: 28, fontWeight: "900", letterSpacing: 3, color: "#111" },
  card: { marginTop: 16, borderWidth: 2, borderColor: "#111", padding: 12 },
  section: { fontSize: 11, fontWeight: "700", letterSpacing: 2, color: "#666", marginBottom: 8 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#EAEAEA" },
  infoLabel: { fontSize: 13, color: "#666" },
  infoVal: { fontSize: 14, fontWeight: "700", color: "#111" },
  rowToggle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8 },
  toggleLabel: { fontSize: 15, fontWeight: "600", color: "#111" },
  logoutBtn: { marginTop: 24, backgroundColor: "#111", padding: 16, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  logoutTxt: { color: "#FFF", fontWeight: "900", letterSpacing: 2 },
  footer: { fontSize: 11, color: "#999", textAlign: "center", marginTop: 24 },
});
