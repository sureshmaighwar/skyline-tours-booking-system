/**
 * Login screen: email, password, validation (Zod), loading, links.
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Button, Input } from "@/components/ui";
import { loginSchema } from "@shared/validators/auth.validator";
import type { LoginInput } from "@shared/validators/auth.validator";
import { useAuthStore } from "@/store/authStore";
import type { AuthState } from "@shared/store";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function LoginScreen() {
  const router = useRouter();
  const login = useAuthStore((s: AuthState) => s.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof LoginInput, string>>>({});
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const flattened = result.error.flatten();
      const fieldErrors: Partial<Record<keyof LoginInput, string>> = {};
      const fe = flattened.fieldErrors;
      if (fe?.email?.[0]) fieldErrors.email = fe.email[0];
      if (fe?.password?.[0]) fieldErrors.password = fe.password[0];
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      // Placeholder: replace with real API call
      // const res = await authService.login(result.data);
      // login(res.data.user, res.data.access);
      login(
        { id: 0, uuid: "", email: result.data.email },
        "placeholder-token"
      );
      router.replace("/(tabs)");
    } catch {
      setErrors({ password: "Login failed" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Sign In</Text>

      <Input
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
        placeholder="you@example.com"
      />
      <Input
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        error={errors.password}
        placeholder="••••••••"
      />

      <Button title="Sign In" onPress={handleLogin} loading={loading} disabled={loading} />

      <Pressable onPress={() => router.push("/(auth)/forgot-password")} style={styles.linkWrap}>
        <Text style={styles.link}>Forgot password?</Text>
      </Pressable>

      <View style={styles.socialPlaceholder}>
        <Text style={styles.socialText}>Social login (placeholder)</Text>
      </View>

      <Pressable onPress={() => router.push("/(auth)/register")} style={styles.linkWrap}>
        <Text style={styles.link}>Don't have an account? Register</Text>
      </Pressable>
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
    marginBottom: spacing[6],
    textAlign: "center",
    color: colors.gray900,
  },
  linkWrap: { marginTop: spacing[3], alignItems: "center" },
  link: { ...typography.sm, color: colors.primary, fontWeight: "500" },
  socialPlaceholder: { marginTop: spacing[4], alignItems: "center" },
  socialText: { ...typography.sm, color: colors.gray500 },
});
