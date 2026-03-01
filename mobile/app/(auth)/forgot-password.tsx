/**
 * Forgot password: email input, send reset link, back to login.
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { Button, Input } from "@/components/ui";
import { passwordResetSchema } from "@shared/validators/auth.validator";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    const result = passwordResetSchema.safeParse({ email });
    if (!result.success) {
      setError(result.error.flatten().fieldErrors?.email?.[0] ?? "Invalid email");
      return;
    }
    setError("");
    setLoading(true);
    try {
      // Placeholder: call API to send reset link
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Reset Password</Text>
      <Text style={styles.subtitle}>
        Enter your email and we'll send you a link to reset your password.
      </Text>

      <Input
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        error={error}
        placeholder="you@example.com"
      />

      <Button
        title={sent ? "Link sent" : "Send Reset Link"}
        onPress={handleSend}
        loading={loading}
        disabled={loading || sent}
      />

      <Button title="Back to Sign In" onPress={() => router.back()} variant="outline" size="sm" style={styles.backBtn} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing[6],
    justifyContent: "center",
    paddingTop: spacing[12],
  },
  title: {
    ...typography["2xl"],
    fontWeight: "700",
    marginBottom: spacing[2],
    textAlign: "center",
    color: colors.gray900,
  },
  subtitle: {
    ...typography.sm,
    color: colors.gray600,
    marginBottom: spacing[6],
    textAlign: "center",
  },
  backBtn: { marginTop: spacing[4] },
});
