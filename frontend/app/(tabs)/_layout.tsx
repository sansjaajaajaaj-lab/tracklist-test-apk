import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { Text, View, StyleSheet } from "react-native";

import { TRACKLIST_RED } from "@/src/lib/api";
import { useGame } from "@/src/lib/game-context";

export default function TabsLayout() {
  const { code, playerId, loading, state } = useGame();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!code || !playerId)) {
      router.replace("/");
    }
  }, [loading, code, playerId, router]);

  const pendingAttacks = state?.pending_attacks?.length || 0;
  const pendingLocators = state?.pending_locators_for_me?.length || 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: TRACKLIST_RED,
        tabBarInactiveTintColor: "#999",
        tabBarStyle: {
          backgroundColor: "#FFFFFF",
          borderTopWidth: 2,
          borderTopColor: "#111",
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "700", letterSpacing: 1 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Accueil",
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="home-variant" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="camera"
        options={{
          title: "Caméra",
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="crosshairs" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: "Inventaire",
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="briefcase-variant" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="attacks"
        options={{
          title: "Attaques",
          tabBarIcon: ({ color, size }) => (
            <View>
              <MaterialCommunityIcons name="bullseye-arrow" size={size} color={color} />
              {pendingAttacks > 0 && (
                <View style={styles.badge}><Text style={styles.badgeTxt}>{pendingAttacks}</Text></View>
              )}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="locator"
        options={{
          title: "Localis.",
          tabBarIcon: ({ color, size }) => (
            <View>
              <MaterialCommunityIcons name="map-marker-radius" size={size} color={color} />
              {pendingLocators > 0 && (
                <View style={styles.badge}><Text style={styles.badgeTxt}>{pendingLocators}</Text></View>
              )}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Réglages",
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="cog" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    top: -6,
    right: -10,
    backgroundColor: TRACKLIST_RED,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  badgeTxt: { color: "#FFF", fontSize: 10, fontWeight: "900" },
});
