/**
 * Premium admin form modal — layered header, soft body panel, distinct footer.
 * Used for add/edit customer, employee, and user-type flows for visual consistency.
 */
import React from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  I18nManager,
  ActivityIndicator,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";

export type PremiumModalAccent = "guest" | "team" | "catalog";

const ACCENT = {
  guest: {
    headerTop: "#1e3a8a",
    headerBottom: "#172554",
    subtitle: "#bfdbfe",
    bodyTint: "#f0f9ff",
    footerBorder: "rgba(30, 64, 175, 0.12)",
    rim: "rgba(59, 130, 246, 0.35)",
  },
  team: {
    headerTop: "#0f766e",
    headerBottom: "#115e59",
    subtitle: "#99f6e4",
    bodyTint: "#f0fdfa",
    footerBorder: "rgba(15, 118, 110, 0.15)",
    rim: "rgba(45, 212, 191, 0.4)",
  },
  catalog: {
    headerTop: "#5b21b6",
    headerBottom: "#4c1d95",
    subtitle: "#ddd6fe",
    bodyTint: "#faf5ff",
    footerBorder: "rgba(91, 33, 182, 0.14)",
    rim: "rgba(167, 139, 250, 0.45)",
  },
} as const;

export interface AdminPremiumFormModalProps {
  visible: boolean;
  onClose: () => void;
  accent: PremiumModalAccent;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer: React.ReactNode;
  animationType?: "fade" | "slide";
  /** Wider modals (e.g. room editor on desktop). Defaults to 520. */
  contentMaxWidth?: number;
}

export function AdminPremiumFormModal({
  visible,
  onClose,
  accent,
  icon,
  title,
  subtitle,
  children,
  footer,
  animationType = "fade",
  contentMaxWidth,
}: AdminPremiumFormModalProps) {
  const palette = ACCENT[accent];
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const isWeb = Platform.OS === "web";

  const card = (
    <View style={[styles.cardRim, { borderColor: palette.rim }]}>
              <View style={styles.card}>
                <View style={[styles.header, { backgroundColor: palette.headerBottom }]}>
                  <View style={[styles.headerGlow, { backgroundColor: palette.headerTop }]} />
                  <View style={[styles.headerRow, { flexDirection: rowDir }]}>
                    <View style={styles.iconRing}>
                      <MaterialCommunityIcons name={icon} size={26} color={colors.white} />
                    </View>
                    <View style={styles.headerTextCol}>
                      <Text style={styles.title} numberOfLines={2}>
                        {title}
                      </Text>
                      {subtitle ? (
                        <Text style={[styles.subtitle, { color: palette.subtitle }]} numberOfLines={3}>
                          {subtitle}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable onPress={onClose} style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]} hitSlop={10}>
                      <MaterialCommunityIcons name="close" size={22} color="rgba(255,255,255,0.9)" />
                    </Pressable>
                  </View>
                </View>

                <ScrollView
                  style={[styles.bodyScroll, { backgroundColor: palette.bodyTint }]}
                  contentContainerStyle={styles.bodyContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {isWeb
                    ? React.createElement(
                        "form",
                        {
                          autoComplete: "on",
                          onSubmit: (e: React.FormEvent) => e.preventDefault(),
                          style: { display: "contents" },
                        },
                        children,
                      )
                    : children}
                </ScrollView>

                <View style={[styles.footer, { borderTopColor: palette.footerBorder, flexDirection: rowDir }]}>{footer}</View>
              </View>
            </View>
  );

  return (
    <Modal visible={visible} animationType={animationType} transparent onRequestClose={onClose}>
      {isWeb ? (
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close modal backdrop"
        >
          <KeyboardAvoidingView behavior={undefined} style={styles.kav} pointerEvents="box-none">
            <Pressable
              style={[styles.cardOuter, contentMaxWidth != null ? { maxWidth: contentMaxWidth } : null]}
              onPress={() => {}}
            >
              {card}
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      ) : (
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close modal backdrop">
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.kav} pointerEvents="box-none">
            <Pressable
              style={[styles.cardOuter, contentMaxWidth != null ? { maxWidth: contentMaxWidth } : null]}
              onPress={() => {}}
            >
              {card}
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      )}
    </Modal>
  );
}

/** Wraps standard `Input` with a frosted field shell for focus hierarchy inside premium modals. */
export function PremiumModalFieldShell({ children }: { children: React.ReactNode }) {
  /** RN-web: bare strings (e.g. stray "." from formatter/whitespace) cannot be children of View. */
  const safe = React.useMemo(
    () =>
      React.Children.toArray(children).filter(
        (c) => typeof c !== "string" && typeof c !== "number"
      ),
    [children]
  );
  return <View style={styles.fieldShell}>{safe}</View>;
}

export function PremiumModalActions({
  cancelLabel,
  onCancel,
  confirmLabel,
  onConfirm,
  confirmLoading,
  confirmDisabled,
  hideConfirm,
}: {
  cancelLabel: string;
  onCancel: () => void;
  confirmLabel: string;
  onConfirm: () => void;
  confirmLoading?: boolean;
  confirmDisabled?: boolean;
  hideConfirm?: boolean;
}) {
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  return (
    <View style={[actionStyles.row, { flexDirection: rowDir }]}>
      <Pressable
        onPress={onCancel}
        style={({ pressed }) => [actionStyles.btnGhost, pressed && actionStyles.btnGhostPressed]}
        accessibilityRole="button"
      >
        <Text style={actionStyles.btnGhostText}>{cancelLabel}</Text>
      </Pressable>
      {!hideConfirm ? (
        <Pressable
          onPress={onConfirm}
          disabled={confirmDisabled || confirmLoading}
          style={({ pressed }) => [
            actionStyles.btnPrimary,
            (confirmDisabled || confirmLoading) && actionStyles.btnPrimaryDisabled,
            pressed && actionStyles.btnPrimaryPressed,
          ]}
          accessibilityRole="button"
        >
          {confirmLoading ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <Text style={actionStyles.btnPrimaryText}>{confirmLabel}</Text>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const actionStyles = StyleSheet.create({
  row: { flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: spacing[3], width: "100%" },
  btnGhost: {
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[5],
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: "rgba(30, 64, 175, 0.35)",
    backgroundColor: "rgba(255,255,255,0.95)",
  },
  btnGhostPressed: { opacity: 0.88, backgroundColor: "#eff6ff" },
  btnGhostText: { ...typography.sm, fontWeight: "700", color: colors.primaryDark, letterSpacing: 0.2 },
  btnPrimary: {
    minWidth: 132,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[6],
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.primaryDark,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 10px 25px -8px rgba(30, 64, 175, 0.55)" } as object) : {}),
  },
  btnPrimaryPressed: { opacity: 0.92 },
  btnPrimaryDisabled: { opacity: 0.55 },
  btnPrimaryText: { ...typography.sm, fontWeight: "800", color: colors.white, letterSpacing: 0.3 },
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.78)",
    justifyContent: "center",
    padding: spacing[4],
    ...(Platform.OS === "web" ? ({ backdropFilter: "blur(6px)" } as object) : {}),
  },
  kav: { flex: 1, justifyContent: "center", maxHeight: "100%" },
  cardOuter: {
    maxWidth: 520,
    width: "100%",
    alignSelf: "center",
  },
  cardRim: {
    borderRadius: radius["2xl"] + 2,
    borderWidth: 1,
    padding: 2,
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.45), 0 0 0 1px rgba(255,255,255,0.06) inset" } as object)
      : shadows.lg),
  },
  card: {
    borderRadius: radius["2xl"],
    overflow: "hidden",
    backgroundColor: colors.white,
  },
  header: {
    paddingTop: spacing[5],
    paddingBottom: spacing[4],
    paddingHorizontal: spacing[4],
    position: "relative",
    overflow: "hidden",
  },
  headerGlow: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.55,
    borderBottomLeftRadius: radius["2xl"],
    borderBottomRightRadius: radius["2xl"],
  },
  headerRow: {
    alignItems: "flex-start",
    gap: spacing[3],
    zIndex: 1,
  },
  iconRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  headerTextCol: { flex: 1, minWidth: 0 },
  title: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.3,
    fontStyle: "italic",
  },
  subtitle: {
    ...typography.sm,
    marginTop: spacing[1],
    lineHeight: 20,
    opacity: 0.95,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  closeBtnPressed: { opacity: 0.85 },
  bodyScroll: { maxHeight: 420 },
  bodyContent: { padding: spacing[4], paddingBottom: spacing[6] },
  footer: {
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: spacing[3],
    flexWrap: "wrap",
  },
  fieldShell: {
    marginBottom: spacing[3],
    borderRadius: radius.lg,
    padding: spacing[1],
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.35)",
    ...(Platform.OS === "web" ? ({ boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)" } as object) : {}),
  },
});
