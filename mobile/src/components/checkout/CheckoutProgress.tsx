import React from "react";

import { View, Text, I18nManager, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, radius, spacing, surfaces, typography } from "@/components/ui/theme";

export interface CheckoutProgressProps {
  step: number;
  totalSteps: number;
  labels: string[];
}

export function CheckoutProgress({ step, totalSteps, labels }: CheckoutProgressProps) {
  const isRTL = I18nManager.isRTL;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      {labels.map((label, i) => {
        const done = i < step;
        const active = i === step;
        return (
          <View key={label} style={styles.segWrap}>
            <View style={styles.segTop}>
              <View
                style={[
                  styles.dot,
                  done && styles.dotDone,
                  active && styles.dotActive,
                ]}
              >
                {done ? (
                  <MaterialCommunityIcons name="check" size={14} color={colors.white} />
                ) : (
                  <Text style={[styles.dotNum, active && styles.dotNumActive]}>{i + 1}</Text>
                )}
              </View>
              {i < labels.length - 1 ? (
                <View style={[styles.line, i < step && styles.lineDone]} />
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              style={[styles.label, active && styles.labelActive, done && styles.labelDone]}
            >
              {label}
            </Text>
          </View>
        );
      })}
      <Text style={styles.caption} accessibilityRole="text">
        {step + 1} / {totalSteps}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing[1],
    paddingVertical: spacing[2],
  },
  wrapRTL: {
    flexDirection: "row-reverse",
  },
  segWrap: {
    flex: 1,
    minWidth: 0,
  },
  segTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing[1],
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: surfaces.card,
    alignItems: "center",
    justifyContent: "center",
  },
  dotDone: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dotActive: {
    borderColor: colors.primary,
    backgroundColor: "rgba(30, 64, 175, 0.1)",
  },
  dotNum: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.gray500,
  },
  dotNumActive: {
    color: colors.primary,
  },
  line: {
    flex: 1,
    height: 2,
    backgroundColor: colors.border,
    marginHorizontal: 4,
    borderRadius: 1,
  },
  lineDone: {
    backgroundColor: colors.primary,
  },
  label: {
    ...typography.xs,
    fontWeight: "600",
    color: colors.gray500,
    textAlign: "center",
  },
  labelActive: {
    color: colors.primary,
    fontWeight: "800",
  },
  labelDone: {
    color: colors.gray700,
  },
  caption: {
    position: "absolute",
    right: 0,
    top: 0,
    ...typography.xs,
    color: colors.gray500,
    fontWeight: "600",
  },
});
