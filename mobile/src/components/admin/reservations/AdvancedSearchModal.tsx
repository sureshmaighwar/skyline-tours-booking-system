import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  ScrollView,
  TextInput,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Button } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";

const KEY_RECENT = "@stayline/admin/reservations/recent_searches";
const KEY_SAVED = "@stayline/admin/reservations/saved_searches";

export type SearchFieldToggle = {
  id: string;
  label: string;
  hint: string;
};

const DEFAULT_FIELDS: SearchFieldToggle[] = [
  { id: "id", label: "Reservation ID", hint: "RES-… or numeric id" },
  { id: "guest", label: "Guest name", hint: "" },
  { id: "email", label: "Email", hint: "" },
  { id: "phone", label: "Phone", hint: "Use main search" },
  { id: "room", label: "Room number / name", hint: "" },
  { id: "notes", label: "Notes", hint: "" },
];

export interface SavedSearchItem {
  name: string;
  query: string;
}

export interface AdvancedSearchModalProps {
  visible: boolean;
  initialQuery: string;
  onClose: () => void;
  onApply: (query: string) => void;
  labelFor: (key: string, def: string) => string;
}

export function AdvancedSearchModal({ visible, initialQuery, onClose, onApply, labelFor }: AdvancedSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [recent, setRecent] = useState<string[]>([]);
  const [saved, setSaved] = useState<SavedSearchItem[]>([]);
  const [saveName, setSaveName] = useState("");

  useEffect(() => {
    if (visible) setQuery(initialQuery);
  }, [visible, initialQuery]);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([AsyncStorage.getItem(KEY_RECENT), AsyncStorage.getItem(KEY_SAVED)]);
      if (r) setRecent(JSON.parse(r));
      if (s) setSaved(JSON.parse(s));
    } catch {
      setRecent([]);
      setSaved([]);
    }
  }, []);

  useEffect(() => {
    if (visible) void load();
  }, [visible, load]);

  const persistRecent = async (next: string[]) => {
    setRecent(next);
    await AsyncStorage.setItem(KEY_RECENT, JSON.stringify(next.slice(0, 5)));
  };

  const pushRecent = async (q: string) => {
    const t = q.trim();
    if (!t) return;
    const next = [t, ...recent.filter((x) => x !== t)].slice(0, 5);
    await persistRecent(next);
  };

  const persistSaved = async (next: SavedSearchItem[]) => {
    setSaved(next);
    await AsyncStorage.setItem(KEY_SAVED, JSON.stringify(next.slice(0, 20)));
  };

  const apply = async () => {
    await pushRecent(query);
    onApply(query.trim());
    onClose();
  };

  const clearHistory = async () => {
    await persistRecent([]);
  };

  const saveCurrent = async () => {
    const name = saveName.trim();
    if (!name || !query.trim()) return;
    const next = [{ name, query: query.trim() }, ...saved.filter((x) => x.name !== name)].slice(0, 20);
    await persistSaved(next);
    setSaveName("");
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{labelFor("reservations.advanced_search", "Advanced search")}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={24} color={colors.gray700} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.note}>
              {labelFor(
                "reservations.search_api_note",
                "The server uses one search string across ID, guest, email, room, OTA id, and notes."
              )}
            </Text>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={labelFor("reservations.search_placeholder", "Search…")}
              style={styles.input}
              multiline={Platform.OS !== "web"}
            />

            <Text style={styles.section}>{labelFor("reservations.search_fields", "Typical matches")}</Text>
            {DEFAULT_FIELDS.map((f) => (
              <View key={f.id} style={styles.fieldRow}>
                <MaterialCommunityIcons name="check-circle" size={18} color={colors.success} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{f.label}</Text>
                  {f.hint ? <Text style={styles.fieldHint}>{f.hint}</Text> : null}
                </View>
              </View>
            ))}

            <Text style={styles.section}>{labelFor("reservations.recent_searches", "Recent searches")}</Text>
            {recent.length === 0 ? (
              <Text style={styles.muted}>{labelFor("reservations.no_recent", "None yet")}</Text>
            ) : (
              recent.map((q) => (
                <Pressable key={q} style={styles.linkRow} onPress={() => setQuery(q)}>
                  <MaterialCommunityIcons name="history" size={18} color={colors.primary} />
                  <Text style={styles.linkText} numberOfLines={1}>
                    {q}
                  </Text>
                </Pressable>
              ))
            )}
            <Button title={labelFor("reservations.clear_history", "Clear history")} variant="outline" size="sm" onPress={clearHistory} />

            <Text style={[styles.section, { marginTop: spacing[4] }]}>
              {labelFor("reservations.save_search", "Save search")}
            </Text>
            <TextInput
              value={saveName}
              onChangeText={setSaveName}
              placeholder={labelFor("reservations.save_name_ph", "Name")}
              style={styles.inputSm}
            />
            <Button title={labelFor("reservations.save", "Save")} variant="outline" size="sm" onPress={saveCurrent} />

            {saved.length > 0 ? (
              <>
                <Text style={[styles.section, { marginTop: spacing[3] }]}>
                  {labelFor("reservations.saved_searches", "Saved")}
                </Text>
                {saved.map((s) => (
                  <Pressable key={s.name} style={styles.linkRow} onPress={() => setQuery(s.query)}>
                    <MaterialCommunityIcons name="bookmark" size={18} color={colors.accent} />
                    <Text style={styles.linkText} numberOfLines={1}>
                      {s.name}
                    </Text>
                  </Pressable>
                ))}
              </>
            ) : null}

            <View style={styles.actions}>
              <Button title={labelFor("common.cancel", "Cancel")} variant="outline" onPress={onClose} />
              <Button title={labelFor("reservations.apply_search", "Apply")} onPress={() => void apply()} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: spacing[4],
  },
  card: {
    maxHeight: "90%",
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { ...typography.lg, fontWeight: "700", color: colors.gray900 },
  body: { padding: spacing[4], paddingBottom: spacing[8] },
  note: { ...typography.xs, color: colors.gray600, marginBottom: spacing[2] },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
    ...typography.base,
    color: colors.gray900,
    minHeight: 48,
    marginBottom: spacing[3],
  },
  inputSm: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[2],
    ...typography.sm,
    marginBottom: spacing[2],
  },
  section: { ...typography.sm, fontWeight: "700", color: colors.gray800, marginTop: spacing[2], marginBottom: spacing[2] },
  fieldRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing[2], marginBottom: spacing[2] },
  fieldLabel: { ...typography.sm, color: colors.gray900 },
  fieldHint: { ...typography.xs, color: colors.gray500 },
  muted: { ...typography.sm, color: colors.gray500 },
  linkRow: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingVertical: spacing[2] },
  linkText: { ...typography.sm, color: colors.primary, fontWeight: "600", flex: 1 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing[2], marginTop: spacing[6] },
});
