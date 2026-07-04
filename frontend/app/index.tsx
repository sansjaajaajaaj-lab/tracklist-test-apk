import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { TRACKLIST_RED } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

export default function Home() {
  const router = useRouter();
  const { code, playerId, pseudo, avatar, loading, joinRoom, setLocal, logout } = useGame();
  const [inputCode, setInputCode] = useState("");
  const [inputPseudo, setInputPseudo] = useState(pseudo);
  const [localAvatar, setLocalAvatar] = useState<string | null>(avatar);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && code && playerId) {
      router.replace("/(tabs)/camera");
    }
  }, [loading, code, playerId, router]);

  useEffect(() => { setInputPseudo(pseudo); setLocalAvatar(avatar); }, [pseudo, avatar]);

  const pickAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [1, 1], quality: 0.4, base64: true,
    });
    if (!res.canceled && res.assets[0].base64) {
      const b64 = `data:image/jpeg;base64,${res.assets[0].base64}`;
      setLocalAvatar(b64);
      setLocal(inputPseudo, b64);
    }
  };

  const submit = async () => {
    setErr(null);
    const c = inputCode.trim();
    if (c.length < 3) { setErr("Code trop court (min 3 caractères)"); return; }
    if (!inputPseudo.trim()) { setErr("Pseudo requis"); return; }
    setBusy(true);
    try {
      await joinRoom(c, inputPseudo.trim(), localAvatar);
      router.replace("/(tabs)/camera");
    } catch (e: any) {
      setErr(e.message || "Erreur");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <SafeAreaView style={s.center}><ActivityIndicator color={TRACKLIST_RED} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.logoRow}>
            <MaterialCommunityIcons name="run" size={44} color={TRACKLIST_RED} />
            <Text style={s.dots}>· · ·</Text>
            <MaterialCommunityIcons name="map-marker" size={44} color={TRACKLIST_RED} />
          </View>
          <Text style={s.title} testID="app-title">TRACKLIST</Text>
          <Text style={s.subtitle}>Compagnon de partie</Text>

          <View style={s.avatarBox}>
            <Pressable onPress={pickAvatar} testID="avatar-picker" style={s.avatarWrap}>
              {localAvatar ? (
                <Image source={{ uri: localAvatar }} style={s.avatar} />
              ) : (
                <MaterialCommunityIcons name="account-circle" size={100} color="#DDD" />
              )}
              <View style={s.avatarEdit}>
                <MaterialCommunityIcons name="camera" size={16} color="#FFF" />
              </View>
            </Pressable>
          </View>

          <Text style={s.label}>PSEUDO</Text>
          <TextInput
            testID="pseudo-input"
            value={inputPseudo}
            onChangeText={setInputPseudo}
            placeholder="Ton pseudo"
            placeholderTextColor="#999"
            style={s.input}
            maxLength={16}
          />

          <Text style={s.label}>CODE DE PARTIE</Text>
          <TextInput
            testID="code-input"
            value={inputCode}
            onChangeText={setInputCode}
            placeholder="Ex : 1234 ou PAUL42"
            placeholderTextColor="#999"
            style={s.input}
            autoCapitalize="characters"
            maxLength={12}
          />
          <Text style={s.hint}>Le même code doit être utilisé par les 2 joueurs</Text>

          {err && <Text testID="join-error" style={s.err}>{err}</Text>}

          <Pressable
            testID="play-button"
            onPress={submit}
            disabled={busy}
            style={({ pressed }) => [s.playBtn, pressed && { opacity: 0.85 }, busy && { opacity: 0.5 }]}
          >
            {busy ? <ActivityIndicator color="#FFF" /> : (
              <>
                <MaterialCommunityIcons name="crosshairs-gps" size={26} color="#FFF" />
                <Text style={s.playText}>JOUER</Text>
              </>
            )}
          </Pressable>

          {code && (
            <Pressable onPress={logout} style={s.smallLink} testID="logout-btn">
              <Text style={s.smallLinkText}>Se déconnecter du salon actuel</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  center: { flex: 1, backgroundColor: "#FFF", justifyContent: "center", alignItems: "center" },
  scroll: { padding: 24, paddingBottom: 48 },
  logoRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 12 },
  dots: { color: TRACKLIST_RED, fontSize: 32, marginHorizontal: 8, letterSpacing: 4 },
  title: { fontSize: 40, fontWeight: "900", color: "#111", textAlign: "center", letterSpacing: 3, marginTop: 8 },
  subtitle: { fontSize: 13, color: "#666", textAlign: "center", marginTop: 4, letterSpacing: 2 },
  avatarBox: { alignItems: "center", marginTop: 32 },
  avatarWrap: { position: "relative" },
  avatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, borderColor: TRACKLIST_RED },
  avatarEdit: { position: "absolute", right: 0, bottom: 0, backgroundColor: TRACKLIST_RED, borderRadius: 16, width: 32, height: 32, justifyContent: "center", alignItems: "center", borderWidth: 2, borderColor: "#FFF" },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 2, color: "#111", marginTop: 24, marginBottom: 8 },
  input: { borderWidth: 2, borderColor: "#111", padding: 14, fontSize: 18, fontWeight: "600", color: "#111", backgroundColor: "#FFF" },
  hint: { fontSize: 11, color: "#666", marginTop: 6 },
  err: { color: TRACKLIST_RED, marginTop: 16, fontWeight: "700", textAlign: "center" },
  playBtn: { marginTop: 28, backgroundColor: TRACKLIST_RED, paddingVertical: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  playText: { color: "#FFF", fontSize: 22, fontWeight: "900", letterSpacing: 4 },
  smallLink: { marginTop: 20, alignItems: "center" },
  smallLinkText: { color: "#666", fontSize: 12, textDecorationLine: "underline" },
});
