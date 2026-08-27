/**
 * Map Booking.com unit-type / room title substrings to physical rooms (``ota_room_mappings``).
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Pressable,
} from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";
import {
  createOtaRoomMapping,
  deleteOtaRoomMapping,
  getAdminRooms,
  getBookingComPlatform,
  listOtaRoomMappings,
  type AdminOtaRoomMapping,
} from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";

export default function OtaRoomMappingsScreen() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [platformId, setPlatformId] = useState<number | null>(null);
  const [platformName, setPlatformName] = useState("");
  const [mappings, setMappings] = useState<AdminOtaRoomMapping[]>([]);
  const [match, setMatch] = useState("");
  const [roomId, setRoomId] = useState("");
  const [priority, setPriority] = useState("10");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const p = await getBookingComPlatform();
      setPlatformId(p.id);
      setPlatformName(p.name);
      const list = await listOtaRoomMappings({ platform_id: p.id, page_size: 200 });
      setMappings(list.results ?? []);
    } catch (e) {
      Alert.alert(t("errors.server_error", "Error"), getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onAdd = async () => {
    if (platformId == null) return;
    const rid = parseInt(roomId.trim(), 10);
    const pr = parseInt(priority.trim(), 10) || 0;
    const m = match.trim();
    if (!m || !Number.isFinite(rid)) {
      Alert.alert(t("common.error", "Error"), t("admin.ota_map_validation", "Enter substring and numeric room id."));
      return;
    }
    setSaving(true);
    try {
      await createOtaRoomMapping({ platform: platformId, match_substring: m, room: rid, priority: pr });
      setMatch("");
      setRoomId("");
      await refresh();
    } catch (e) {
      Alert.alert(t("errors.server_error", "Error"), getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = (row: AdminOtaRoomMapping) => {
    Alert.alert(
      t("admin.ota_map_delete_title", "Remove mapping?"),
      row.match_substring,
      [
        { text: t("common.cancel", "Cancel"), style: "cancel" },
        {
          text: t("common.delete", "Delete"),
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await deleteOtaRoomMapping(row.id);
                await refresh();
              } catch (e) {
                Alert.alert(t("errors.server_error", "Error"), getErrorMessage(e));
              }
            })();
          },
        },
      ]
    );
  };

  const loadRoomsHint = async () => {
    try {
      const r = await getAdminRooms({ page_size: 30, ordering: "room_number" });
      const lines = (r.results ?? [])
        .map((x: { id?: number; room_number?: string }) => `${x.id}: ${x.room_number ?? "?"}`)
        .join("\n");
      Alert.alert(t("admin.ota_map_room_ids", "Sample rooms"), lines || t("admin.ota_map_no_rooms", "No rooms."));
    } catch (e) {
      Alert.alert(t("errors.server_error", "Error"), getErrorMessage(e));
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: t("admin.ota_room_mappings", "OTA room mappings") }} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.lead}>
          {t(
            "admin.ota_map_intro",
            "Substring from Booking.com “Unit type” column → physical room. Higher priority wins."
          )}
        </Text>
        <Text style={styles.platform}>
          {platformName} (id {platformId})
        </Text>

        <Text style={styles.label}>{t("admin.ota_map_match", "Contains text (case-insensitive)")}</Text>
        <TextInput
          style={styles.input}
          value={match}
          onChangeText={setMatch}
          placeholder="e.g. Single Room with Private Bathroom"
          placeholderTextColor={colors.gray500}
        />

        <Text style={styles.label}>{t("admin.ota_map_room_id", "Stayline room id")}</Text>
        <TextInput
          style={styles.input}
          value={roomId}
          onChangeText={setRoomId}
          keyboardType="number-pad"
          placeholder="e.g. 12"
          placeholderTextColor={colors.gray500}
        />

        <Text style={styles.label}>{t("admin.ota_map_priority", "Priority")}</Text>
        <TextInput
          style={styles.input}
          value={priority}
          onChangeText={setPriority}
          keyboardType="number-pad"
          placeholder="10"
          placeholderTextColor={colors.gray500}
        />

        <View style={styles.row}>
          <Button title={t("admin.ota_map_add", "Add mapping")} onPress={() => void onAdd()} disabled={saving} />
          <Button
            title={t("admin.ota_map_show_rooms", "Show room ids")}
            variant="outline"
            onPress={() => void loadRoomsHint()}
          />
        </View>

        <Text style={styles.section}>{t("admin.ota_map_list", "Current mappings")}</Text>
        {mappings.length === 0 ? (
          <Text style={styles.empty}>{t("admin.ota_map_empty", "No mappings yet.")}</Text>
        ) : (
          mappings.map((row) => (
            <View key={row.id} style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{row.match_substring}</Text>
                <Text style={styles.cardMeta}>
                  → room #{row.room} ({row.room_number ?? "?"}) · priority {row.priority}
                </Text>
              </View>
              <Pressable onPress={() => onDelete(row)} hitSlop={8}>
                <Text style={styles.del}>{t("common.delete", "Delete")}</Text>
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.white },
  body: { padding: spacing[4], paddingBottom: spacing[8], backgroundColor: colors.white },
  lead: { ...typography.sm, color: colors.gray700, marginBottom: spacing[2] },
  platform: { ...typography.xs, color: colors.gray600, marginBottom: spacing[4] },
  label: { ...typography.sm, fontWeight: "600", color: colors.gray800, marginBottom: spacing[1] },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[2],
    marginBottom: spacing[3],
    color: colors.gray900,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2], marginBottom: spacing[4] },
  section: { ...typography.base, fontWeight: "700", marginBottom: spacing[2] },
  empty: { ...typography.sm, color: colors.gray600 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
    marginBottom: spacing[2],
    backgroundColor: colors.gray50,
  },
  cardTitle: { ...typography.sm, fontWeight: "600", color: colors.gray900 },
  cardMeta: { ...typography.xs, color: colors.gray600, marginTop: 2 },
  del: { ...typography.sm, color: colors.error, fontWeight: "600" },
});
