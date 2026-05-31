/**
 * Large catalog hub modal — room types, buildings/floors from Room Management.
 */
import React from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";

export interface CatalogHubModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  children: React.ReactNode;
}

export function CatalogHubModal({ visible, onClose, title, subtitle, icon = "folder-table", children }: CatalogHubModalProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const modalWidth = Math.min(1100, Math.max(320, width * 0.96));
  const modalHeight = Math.min(height * 0.92, height - insets.top - insets.bottom - 16);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <View
          style={[
            styles.sheet,
            {
              width: modalWidth,
              maxHeight: modalHeight,
              marginTop: insets.top + 8,
              marginBottom: Math.max(insets.bottom, 8),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <MaterialCommunityIcons name={icon} size={22} color={colors.white} />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={3}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={12}>
              <MaterialCommunityIcons name="close" size={22} color={colors.gray700} />
            </Pressable>
          </View>
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15, 23, 42, 0.45)" },
  sheet: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    overflow: "hidden",
    zIndex: 1,
    ...shadows.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[4],
    backgroundColor: "#faf5ff",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(91, 33, 182, 0.12)",
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: "#5b21b6",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: { flex: 1, minWidth: 0 },
  title: { ...typography.lg, fontWeight: "800", color: colors.gray900 },
  subtitle: { ...typography.sm, color: colors.gray600, marginTop: 4 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  bodyScroll: { flexGrow: 0 },
  bodyContent: { padding: spacing[4], paddingBottom: spacing[6] },
});
