import { StyleSheet, View } from "react-native";

import { TRACKLIST_RED } from "@/src/lib/api";

/**
 * Valorant-style crosshair:
 * - Small hollow ring in the center
 * - 4 outer ticks (2 vertical parallel top/bottom, 2 horizontal perpendicular left/right)
 * - Each tick is separated from the ring by a gap
 */
export function Crosshair({ color = TRACKLIST_RED }: { color?: string }) {
  return (
    <View style={styles.container} pointerEvents="none">
      {/* Center ring */}
      <View style={[styles.ring, { borderColor: color }]} />
      {/* 4 ticks: 2 vertical (top & bottom) + 2 horizontal (left & right) */}
      <View style={[styles.tickV, styles.tickTop, { backgroundColor: color }]} />
      <View style={[styles.tickV, styles.tickBottom, { backgroundColor: color }]} />
      <View style={[styles.tickH, styles.tickLeft, { backgroundColor: color }]} />
      <View style={[styles.tickH, styles.tickRight, { backgroundColor: color }]} />
    </View>
  );
}

const RING = 16;
const TICK_LEN = 12;
const TICK_THICKNESS = 2;
const GAP = 6;
const TOTAL = RING + 2 * (GAP + TICK_LEN);

const styles = StyleSheet.create({
  container: {
    width: TOTAL,
    height: TOTAL,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 2,
    backgroundColor: "transparent",
  },
  tickV: {
    position: "absolute",
    width: TICK_THICKNESS,
    height: TICK_LEN,
    left: TOTAL / 2 - TICK_THICKNESS / 2,
  },
  tickH: {
    position: "absolute",
    width: TICK_LEN,
    height: TICK_THICKNESS,
    top: TOTAL / 2 - TICK_THICKNESS / 2,
  },
  tickTop: { top: 0 },
  tickBottom: { bottom: 0 },
  tickLeft: { left: 0 },
  tickRight: { right: 0 },
});

export const CROSSHAIR_SIZE = TOTAL;
