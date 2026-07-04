import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImageManipulator from "expo-image-manipulator";
import { useRef, useState } from "react";
import { Alert, Image as RNImage, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, TRACKLIST_RED } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

export default function LocatorScreen() {
  const { code, playerId, state, refresh } = useGame();
  const [permission, requestPermission] = useCameraPermissions();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyMsg, setReplyMsg] = useState("");
  const [replyPhoto, setReplyPhoto] = useState<string | null>(null);
  const [showCam, setShowCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const camRef = useRef<CameraView>(null);

  const pendingForMe = state?.pending_locators_for_me?.[0];
  const myLocators = state?.my_locators || [];
  const lastMine = myLocators[myLocators.length - 1];

  const takeReplyPhoto = async () => {
    if (!permission?.granted) { requestPermission(); return; }
    setShowCam(true);
  };

  const capture = async () => {
    if (!camRef.current) return;
    const photo = await camRef.current.takePictureAsync({ quality: 0.5, base64: true, skipProcessing: true });
    if (!photo?.base64) return;
    const compressed = await ImageManipulator.manipulateAsync(photo.uri, [{ resize: { width: 720 } }], { compress: 0.55, base64: true, format: ImageManipulator.SaveFormat.JPEG });
    setReplyPhoto(`data:image/jpeg;base64,${compressed.base64}`);
    setShowCam(false);
  };

  const sendReply = async () => {
    if (!code || !playerId || !pendingForMe) return;
    if (!replyMsg.trim()) { Alert.alert("Message requis"); return; }
    if (pendingForMe.precise && !replyPhoto) { Alert.alert("Photo requise (localisateur précis)"); return; }
    setBusy(true);
    try {
      await api.locatorRespond(code, {
        player_id: playerId,
        locator_id: pendingForMe.locator_id,
        message: replyMsg.trim(),
        photo: replyPhoto,
      });
      setReplyMsg(""); setReplyPhoto(null); setReplyOpen(false);
      await refresh();
    } catch (e: any) { Alert.alert("Erreur", e.message); }
    finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={s.container} edges={["top"]}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={s.h1}>LOCALISATEUR</Text>
            <Text style={s.sub}>Utilise un localisateur depuis l&apos;inventaire pour forcer l&apos;adversaire à répondre.</Text>

        {pendingForMe && (
          <View style={[s.card, { borderColor: TRACKLIST_RED }]}>
            <View style={s.rowHead}>
              <MaterialCommunityIcons name="alert" size={22} color={TRACKLIST_RED} />
              <Text style={[s.cardTitle, { color: TRACKLIST_RED }]}>TU DOIS RÉPONDRE</Text>
            </View>
            <Text style={s.cardBody}>
              {pendingForMe.sender_pseudo} a utilisé un {pendingForMe.precise ? "localisateur précis" : "localisateur"}.
              {pendingForMe.precise ? "\nEnvoie un message ET une photo de ton emplacement." : "\nEnvoie un message à l'adversaire."}
            </Text>
            <Pressable style={s.respondBtn} onPress={() => setReplyOpen(true)} testID="respond-locator">
              <Text style={s.respondTxt}>RÉPONDRE</Text>
            </Pressable>
          </View>
        )}

        {lastMine && lastMine.status === "pending" && (
          <View style={s.card}>
            <View style={s.rowHead}>
              <MaterialCommunityIcons name="timer-sand" size={22} color="#666" />
              <Text style={s.cardTitle}>EN ATTENTE</Text>
            </View>
            <Text style={s.cardBody}>Localisateur {lastMine.precise ? "précis" : ""} envoyé. En attente de la réponse.</Text>
          </View>
        )}

        {lastMine && lastMine.status === "answered" && (
          <View style={[s.card, { borderColor: "#1a7d6a" }]}>
            <View style={s.rowHead}>
              <MaterialCommunityIcons name="map-marker-check" size={22} color="#1a7d6a" />
              <Text style={[s.cardTitle, { color: "#1a7d6a" }]}>RÉPONSE REÇUE</Text>
            </View>
            <Text style={s.cardBody}>{lastMine.message}</Text>
            {lastMine.photo && <RNImage source={{ uri: lastMine.photo }} style={s.replyPhoto} />}
          </View>
        )}

        {!pendingForMe && !lastMine && (
          <View style={s.emptyCard}>
            <MaterialCommunityIcons name="map-marker-radius-outline" size={48} color="#DDD" />
            <Text style={s.emptyTxt}>Aucun localisateur actif</Text>
          </View>
        )}
      </ScrollView>

      {/* Reply modal */}
      <Modal visible={replyOpen} transparent animationType="slide" onRequestClose={() => setReplyOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.modalBg}>
          <View style={s.modal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>RÉPONDRE</Text>
              <Pressable onPress={() => setReplyOpen(false)}><MaterialCommunityIcons name="close" size={24} color="#111" /></Pressable>
            </View>
            <Text style={s.label}>Message</Text>
            <TextInput
              value={replyMsg}
              onChangeText={setReplyMsg}
              placeholder="Ex: Je suis à côté du terrain de foot"
              placeholderTextColor="#999"
              style={s.input}
              multiline
              testID="locator-msg"
            />
            {pendingForMe?.precise && (
              <>
                <Text style={s.label}>Photo obligatoire</Text>
                {replyPhoto ? (
                  <View>
                    <RNImage source={{ uri: replyPhoto }} style={s.previewImg} />
                    <Pressable style={s.retakeBtn} onPress={() => setReplyPhoto(null)}>
                      <Text style={{ color: "#FFF", fontWeight: "700" }}>REPRENDRE</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable style={s.takeBtn} onPress={takeReplyPhoto} testID="take-loc-photo">
                    <MaterialCommunityIcons name="camera" size={22} color="#FFF" />
                    <Text style={{ color: "#FFF", fontWeight: "900" }}>PRENDRE UNE PHOTO</Text>
                  </Pressable>
                )}
              </>
            )}
            <Pressable style={[s.sendBtn, busy && { opacity: 0.5 }]} onPress={sendReply} disabled={busy} testID="send-reply">
              <Text style={{ color: "#FFF", fontWeight: "900", letterSpacing: 2 }}>ENVOYER</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showCam} animationType="fade">
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          <CameraView ref={camRef} style={{ flex: 1 }} facing="back" />
          <View style={s.camBar}>
            <Pressable onPress={() => setShowCam(false)} style={s.camSide}>
              <MaterialCommunityIcons name="close" size={26} color="#FFF" />
            </Pressable>
            <Pressable onPress={capture} style={s.camShoot}>
              <View style={s.camShootInner} />
            </Pressable>
            <View style={s.camSide} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF" },
  scroll: { padding: 16 },
  h1: { fontSize: 28, fontWeight: "900", letterSpacing: 3, color: "#111" },
  sub: { fontSize: 12, color: "#666", marginTop: 4 },
  card: { borderWidth: 2, borderColor: "#111", padding: 16, marginTop: 16 },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: "900", letterSpacing: 2, color: "#111" },
  cardBody: { fontSize: 14, color: "#111", marginTop: 8 },
  respondBtn: { backgroundColor: TRACKLIST_RED, paddingVertical: 14, alignItems: "center", marginTop: 12 },
  respondTxt: { color: "#FFF", fontWeight: "900", letterSpacing: 2 },
  emptyCard: { alignItems: "center", padding: 32 },
  emptyTxt: { fontSize: 14, color: "#666", marginTop: 12 },
  replyPhoto: { width: "100%", height: 200, marginTop: 12, backgroundColor: "#000" },

  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modal: { backgroundColor: "#FFF", padding: 16 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: "900", letterSpacing: 2 },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 2, color: "#111", marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 2, borderColor: "#111", padding: 12, minHeight: 60, fontSize: 14, color: "#111" },
  previewImg: { width: "100%", height: 200, backgroundColor: "#000" },
  retakeBtn: { position: "absolute", right: 8, top: 8, backgroundColor: "rgba(0,0,0,0.7)", padding: 8 },
  takeBtn: { backgroundColor: "#111", padding: 14, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 },
  sendBtn: { backgroundColor: TRACKLIST_RED, padding: 16, alignItems: "center", marginTop: 16 },

  camBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", padding: 20, backgroundColor: "#000" },
  camSide: { width: 56, height: 56, alignItems: "center", justifyContent: "center" },
  camShoot: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: "#FFF", alignItems: "center", justifyContent: "center" },
  camShootInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#FFF" },
});
