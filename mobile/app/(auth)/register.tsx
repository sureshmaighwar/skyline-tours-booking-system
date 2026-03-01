/**
 * Register screen: name, email, phone, password, terms checkbox, validation, login link.
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Button, Input } from "@/components/ui";
import { registerSchema } from "@shared/validators/auth.validator";
import type { RegisterInput } from "@shared/validators/auth.validator";
import { useAuthStore } from "@/store/authStore";
import type { AuthState } from "@shared/store";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function RegisterScreen() {
  const router = useRouter();
  const login = useAuthStore((s: AuthState) => s.login);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof RegisterInput | "terms", string>>>({});
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    const result = registerSchema.safeParse({ email, password, name: name || undefined, phone: phone || undefined });
    if (!result.success) {
      const flattened = result.error.flatten();
      const fieldErrors: Partial<Record<keyof RegisterInput, string>> = {};
      const fe = flattened.fieldErrors;
      if (fe?.email?.[0]) fieldErrors.email = fe.email[0];
      if (fe?.password?.[0]) fieldErrors.password = fe.password[0];
      setErrors(fieldErrors);
      return;
    }
    if (!termsAccepted) {
      setErrors((e) => ({ ...e, terms: "Please accept the terms" }));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      // Placeholder: replace with real API call
      login(
        { id: 0, uuid: "", email: result.data.email, name: result.data.name },
        "placeholder-token"
      );
      router.replace("/(tabs)");
    } catch {
      setErrors({ password: "Registration failed" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Create Account</Text>

      <Input label="Name" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" />
      <Input
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
        placeholder="you@example.com"
      />
      <Input label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Optional" />
      <Input
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        error={errors.password}
        placeholder="Min 8 characters"
      />

      <Pressable onPress={() => setTermsAccepted((v) => !v)} style={styles.termsRow}>
        <View style={[styles.checkbox, termsAccepted && styles.checkboxChecked]} />
        <Text style={styles.termsText}>I accept the terms and conditions</Text>
      </Pressable>
      {errors.terms ? <Text style={styles.errorText}>{errors.terms}</Text> : null}

      <Button title="Register" onPress={handleRegister} loading={loading} disabled={loading} />

      <Pressable onPress={() => router.push("/(auth)/login")} style={styles.linkWrap}>
        <Text style={styles.link}>Already have an account? Sign In</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing[6],
    paddingTop: spacing[12],
  },
  title: {
    ...typography["2xl"],
    fontWeight: "700",
    marginBottom: spacing[6],
    textAlign: "center",
    color: colors.gray900,
  },
  termsRow: { flexDirection: "row", alignItems: "center", marginBottom: spacing[4] },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: colors.gray400,
    borderRadius: 4,
    marginRight: spacing[2],
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  termsText: { ...typography.sm, color: colors.gray700, flex: 1 },
  errorText: { ...typography.xs, color: colors.error, marginBottom: spacing[2] },
  linkWrap: { marginTop: spacing[4], alignItems: "center" },
  link: { ...typography.sm, color: colors.primary, fontWeight: "500" },
});
