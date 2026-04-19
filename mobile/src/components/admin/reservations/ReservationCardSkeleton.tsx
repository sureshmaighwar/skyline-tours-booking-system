import React, { useEffect, useRef } from "react";
import { View, StyleSheet, Animated, Platform } from "react-native";

import { colors, radius, spacing } from "@/components/ui/theme";

export function ReservationCardSkeleton({ compact = false }: { compact?: boolean }) {
  const pulse = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View style={[styles.card, { opacity: pulse }]}>
      <View style={styles.lineLg} />
      <View style={styles.lineMd} />
      <View style={styles.lineSm} />
      <View style={styles.row}>
        <View style={styles.lineFlex} />
        <View style={styles.lineFlex} />
      </View>
    </Animated.View>
  );
}

const line = {
  height: 12,
  borderRadius: radius.sm,
  backgroundColor: colors.gray200,
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[4],
    marginBottom: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === "web" ? { boxShadow: "0 1px 3px rgba(0,0,0,0.06)" } : {}),
  },
  cardCompact: {
    padding: spacing[3],
    marginBottom: 0,
    flex: 1,
    minHeight: 200,
    alignSelf: "stretch",
  },
  lineLg: { ...line, width: "55%", marginBottom: spacing[3] },
  lineMd: { ...line, width: "80%", marginBottom: spacing[2] },
  lineSm: { ...line, width: "40%", marginBottom: spacing[4] },
  row: { flexDirection: "row", gap: spacing[2] },
  lineFlex: { ...line, flex: 1 },
});
