/**
 * Checkout: multi-step form placeholder (Summary → Guest info → Payment → Confirmation).
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

const STEPS = ["Summary", "Guest info", "Payment", "Confirmation"] as const;

export default function CheckoutScreen() {
  const router = useRouter();
  const [step, setStep] = useState(0);

  const next = () => {
    if (step < STEPS.length - 1) setStep(step + 1);
    else router.replace("/(booking)/confirmation");
  };

  const prev = () => {
    if (step > 0) setStep(step - 1);
    else router.back();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.steps}>
        {STEPS.map((label, i) => (
          <View key={label} style={styles.stepWrap}>
            <View style={[styles.stepDot, i <= step && styles.stepDotActive]} />
            <Text style={[styles.stepLabel, i <= step && styles.stepLabelActive]}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.stepContent}>
        <Text style={styles.stepTitle}>Step {step + 1}: {STEPS[step]}</Text>
        <Text style={styles.placeholder}>Form content placeholder for this step.</Text>
      </View>

      <View style={styles.actions}>
        <Button title={step === 0 ? "Back" : "Previous"} onPress={prev} variant="outline" size="md" />
        <Button title={step === STEPS.length - 1 ? "Confirm" : "Next"} onPress={next} size="md" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing[4], paddingBottom: spacing[8] },
  steps: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing[6] },
  stepWrap: { alignItems: "center" },
  stepDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.gray300, marginBottom: spacing[1] },
  stepDotActive: { backgroundColor: colors.primary },
  stepLabel: { ...typography.xs, color: colors.gray500 },
  stepLabelActive: { color: colors.primary, fontWeight: "600" },
  stepContent: { marginBottom: spacing[6], padding: spacing[4], backgroundColor: colors.gray50, borderRadius: 8 },
  stepTitle: { ...typography.lg, fontWeight: "600", marginBottom: spacing[2], color: colors.gray900 },
  placeholder: { ...typography.sm, color: colors.gray500 },
  actions: { flexDirection: "row", gap: spacing[4], justifyContent: "center" },
});
