import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, TRACKLIST_RED } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

type PickerKind = "weapon" | "item" | "ammo";

export default function InventoryScreen() {
  const { code, playerId, state, gameData, refresh } = useGame();
  const [pickerKind, setPickerKind] = useState<PickerKind | null>(null);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const me = state?.me;
  const inv = me?.inventory;

  if (!inv || !gameData) return null;

  const openPicker = (kind: PickerKind, slot: number | null = null) => {
    setPickerKind(kind);
    setPickerSlot(slot);
  };

  const addToInv = async (id: string, kindOverride?: PickerKind) => {
    if (!code || !playerId) return;
    const kind = kindOverride ?? pickerKind;
    if (!kind) return;
    setBusy(true);
    try {
      await api.addInventory(code, { player_id: playerId, kind, id, slot: pickerSlot ?? undefined });
      await refresh();
      setPickerKind(null);
    } catch (e: any) { Alert.alert("Erreur", e.message); }
    finally { setBusy(false); }
  };

  const removeItem = async (slot: number) => {
    if (!code || !playerId) return;
    await api.removeItem(code, { player_id: playerId, kind: "item", slot, id: "" }).catch(() => {});
    await refresh();
  };

  const handleUseItem = async (slot: number) => {
    if (!code || !playerId) return;
    setBusy(true);
    try {
      const r = await api.useItem(code, { player_id: playerId, slot });
      await refresh();
      if (r.info) Alert.alert("OK", r.info);
    } catch (e: any) { Alert.alert("Erreur", e.message); }
    finally { setBusy(false); }
  };

  const doReload = async () => {
    if (!code || !playerId) return;
    setBusy(true);
    try { await api.reload(code, { player_id: playerId }); await refresh(); }
    catch (e: any) { Alert.alert("Erreur", e.message); }
    finally { setBusy(false); }
  };

  const currentWeapon = inv.weapon ? gameData.weapons[inv.weapon] : null;

  return (
    <SafeAreaView style={s.container} edges={["top"]}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={s.h1}>INVENTAIRE</Text>

        {/* Weapon slot */}
        <Text style={s.section}>ARME ÉQUIPÉE</Text>
        <Pressable style={s.slotBig} onPress={() => openPicker("weapon")} testID="weapon-slot">
          {currentWeapon ? (
            <>
              <Text style={s.slotEmoji}>{currentWeapon.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.slotName}>{currentWeapon.name}</Text>
                <Text style={s.slotSub}>Chargeur : {inv.weapon_mag} / {currentWeapon.mag}  ·  {currentWeapon.body}/{currentWeapon.head} dgt</Text>
              </View>
              <MaterialCommunityIcons name="chevron-down" size={22} color="#111" />
            </>
          ) : (
            <>
              <MaterialCommunityIcons name="pistol" size={28} color="#999" />
              <Text style={[s.slotName, { color: "#666", marginLeft: 12 }]}>Choisir une arme</Text>
            </>
          )}
        </Pressable>
        {currentWeapon && (
          <Pressable style={s.reloadBtn} onPress={doReload} disabled={busy} testID="inv-reload">
            <MaterialCommunityIcons name="reload" size={18} color="#FFF" />
            <Text style={s.reloadBtnTxt}>RECHARGER ({currentWeapon.reload_s}s)</Text>
          </Pressable>
        )}

        {/* Items */}
        <Text style={s.section}>OBJETS ({inv.items.filter(Boolean).length}/2)</Text>
        {[0, 1].map((slot) => {
          const it = inv.items[slot];
          const def = it && gameData.items[it.id];
          return (
            <View key={slot} style={s.itemRow}>
              <Pressable style={s.slotMed} onPress={() => openPicker("item", slot)} testID={`item-slot-${slot}`}>
                {def ? (
                  <>
                    <Text style={s.slotEmoji}>{def.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.slotName}>{def.name} {it.count > 1 && `×${it.count}`}</Text>
                      {def.use_s > 0 && <Text style={s.slotSub}>Utilisation : {def.use_s}s</Text>}
                    </View>
                  </>
                ) : (
                  <>
                    <MaterialCommunityIcons name="plus" size={22} color="#999" />
                    <Text style={{ color: "#666", marginLeft: 8 }}>Slot vide</Text>
                  </>
                )}
              </Pressable>
              {def && (
                <View style={{ gap: 4 }}>
                  <Pressable style={s.useBtn} onPress={() => handleUseItem(slot)} testID={`use-item-${slot}`}>
                    <Text style={s.useBtnTxt}>UTILISER</Text>
                  </Pressable>
                  <Pressable style={s.trashBtn} onPress={() => removeItem(slot)} testID={`remove-item-${slot}`}>
                    <MaterialCommunityIcons name="trash-can-outline" size={16} color="#FFF" />
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}

        {/* Knife */}
        <View style={s.itemRow}>
          <View style={[s.slotMed, { backgroundColor: "#F5F5F5" }]}>
            <Text style={s.slotEmoji}>🔪</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.slotName}>Couteau de survie</Text>
              <Text style={s.slotSub}>One tap · 200 PV</Text>
            </View>
          </View>
        </View>

        {/* Ammo */}
        <Text style={s.section}>MUNITIONS</Text>
        {Object.entries(gameData.ammo as Record<string, any>).map(([id, a]: any) => (
          <View key={id} style={s.ammoRow}>
            <Text style={s.slotEmoji}>{a.emoji}</Text>
            <Text style={s.ammoName}>{a.name}</Text>
            <Text style={s.ammoCount} testID={`ammo-${id}`}>{inv.ammo?.[id] || 0}</Text>
            <Pressable style={s.addBtn} onPress={() => addToInv(id, "ammo")} testID={`add-ammo-${id}`}>
              <Text style={s.addBtnTxt}>+{a.per_pack}</Text>
            </Pressable>
          </View>
        ))}
        <Text style={s.hint}>Tape sur + pour ajouter une boîte de munitions (loot IRL).</Text>

        <Pressable
          testID="reset-inventory-btn"
          style={s.resetInvBtn}
          onPress={() => {
            Alert.alert(
              "Réinitialiser l'inventaire ?",
              "Ton arme, tes objets et toutes tes munitions seront supprimés.",
              [
                { text: "Annuler", style: "cancel" },
                {
                  text: "Réinitialiser",
                  style: "destructive",
                  onPress: async () => {
                    if (!code || !playerId) return;
                    setBusy(true);
                    try {
                      await api.resetInventory(code, { player_id: playerId });
                      await refresh();
                    } catch (e: any) { Alert.alert("Erreur", e.message); }
                    finally { setBusy(false); }
                  },
                },
              ]
            );
          }}
          disabled={busy}
        >
          <MaterialCommunityIcons name="trash-can-outline" size={20} color="#FFF" />
          <Text style={s.resetInvTxt}>RÉINITIALISER L&apos;INVENTAIRE</Text>
        </Pressable>
      </ScrollView>

      {/* Picker modal */}
      <Modal visible={pickerKind !== null} animationType="slide" transparent onRequestClose={() => setPickerKind(null)}>
        <View style={s.modalBg}>
          <View style={s.modal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>
                {pickerKind === "weapon" ? "CHOISIR UNE ARME" : pickerKind === "item" ? "CHOISIR UN OBJET" : "CHOISIR UNE MUNITION"}
              </Text>
              <Pressable onPress={() => setPickerKind(null)} testID="picker-close"><MaterialCommunityIcons name="close" size={26} color="#111" /></Pressable>
            </View>
            <ScrollView style={{ maxHeight: 500 }}>
              {pickerKind === "weapon" && Object.entries(gameData.weapons as Record<string, any>).map(([id, w]: any) => (
                <Pressable key={id} style={s.pickerRow} onPress={() => addToInv(id)} testID={`pick-weapon-${id}`}>
                  <Text style={s.slotEmoji}>{w.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.slotName}>{w.name}</Text>
                    <Text style={s.slotSub}>{w.body}/{w.head} dgt · Chargeur {w.mag} · {w.reload_s}s</Text>
                  </View>
                </Pressable>
              ))}
              {pickerKind === "item" && Object.entries(gameData.items as Record<string, any>).filter(([id]) => id !== "knife").map(([id, it]: any) => (
                <Pressable key={id} style={s.pickerRow} onPress={() => addToInv(id)} testID={`pick-item-${id}`}>
                  <Text style={s.slotEmoji}>{it.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.slotName}>{it.name}</Text>
                    <Text style={s.slotSub}>{it.stack > 1 ? `Stack ×${it.stack}` : "Unique"}{it.use_s > 0 ? ` · ${it.use_s}s` : ""}</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF" },
  scroll: { padding: 16, paddingBottom: 48 },
  h1: { fontSize: 28, fontWeight: "900", letterSpacing: 3, color: "#111" },
  section: { fontSize: 11, fontWeight: "700", letterSpacing: 2, color: "#666", marginTop: 20, marginBottom: 8 },
  slotBig: { flexDirection: "row", alignItems: "center", padding: 14, borderWidth: 2, borderColor: "#111", gap: 12 },
  slotMed: { flex: 1, flexDirection: "row", alignItems: "center", padding: 12, borderWidth: 1, borderColor: "#111", gap: 12 },
  slotEmoji: { fontSize: 28 },
  slotName: { fontSize: 15, fontWeight: "900", color: "#111" },
  slotSub: { fontSize: 11, color: "#666", marginTop: 2 },
  reloadBtn: { marginTop: 8, backgroundColor: "#111", flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, padding: 10 },
  reloadBtnTxt: { color: "#FFF", fontWeight: "900", letterSpacing: 1, fontSize: 12 },
  itemRow: { flexDirection: "row", alignItems: "stretch", gap: 6, marginTop: 6 },
  useBtn: { backgroundColor: TRACKLIST_RED, paddingHorizontal: 14, justifyContent: "center", alignItems: "center", flex: 1 },
  useBtnTxt: { color: "#FFF", fontWeight: "900", letterSpacing: 1, fontSize: 11 },
  trashBtn: { backgroundColor: "#111", paddingHorizontal: 10, justifyContent: "center", alignItems: "center" },
  ammoRow: { flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: "#EAEAEA", paddingVertical: 10 },
  ammoName: { flex: 1, fontSize: 14, color: "#111", fontWeight: "600" },
  ammoCount: { fontSize: 18, fontWeight: "900", color: "#111", minWidth: 40, textAlign: "right" },
  addBtn: { backgroundColor: TRACKLIST_RED, paddingHorizontal: 12, paddingVertical: 6 },
  addBtnTxt: { color: "#FFF", fontWeight: "900" },
  hint: { fontSize: 11, color: "#666", marginTop: 12, textAlign: "center" },
  resetInvBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#111", padding: 16, marginTop: 24 },
  resetInvTxt: { color: "#FFF", fontWeight: "900", letterSpacing: 1 },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modal: { backgroundColor: "#FFF", padding: 16, maxHeight: "80%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: "900", letterSpacing: 2 },
  pickerRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#EAEAEA" },
});
