/**
 * Column selector modal for report generation.
 * Search, select all / deselect all, checkbox list, Generate / Cancel.
 */
import React, { useState, useMemo, useEffect } from "react";

import {
  View,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  I18nManager,
  StyleSheet,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Button } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { colors, spacing } from "@/components/ui/theme";

import type { ReportColumnDef } from "./reportColumns";

export interface ColumnSelectorProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  columns: ReportColumnDef[];
  selectedIds: string[];
  onApply: (selectedIds: string[]) => void;
  onGenerate?: (selectedIds: string[]) => void;
  showGenerateButton?: boolean;
}

export function ColumnSelector({
  visible,
  onClose,
  title = "Select Columns",
  columns,
  selectedIds,
  onApply,
  onGenerate,
  showGenerateButton = true,
}: ColumnSelectorProps) {
  const [search, setSearch] = useState("");
  const [localSelected, setLocalSelected] = useState<Set<string>>(new Set(selectedIds));
  const isRTL = I18nManager.isRTL;

  useEffect(() => {
    if (visible) {
      setLocalSelected(new Set(selectedIds));
      setSearch("");
    }
  }, [visible, selectedIds]);

  const filteredColumns = useMemo(() => {
    if (!search.trim()) return columns;
    const q = search.trim().toLowerCase();
    return columns.filter((c) => c.label.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
  }, [columns, search]);

  const selectedCount = useMemo(() => filteredColumns.filter((c) => localSelected.has(c.id)).length, [filteredColumns, localSelected]);
  const totalCount = columns.length;
  const allFilteredSelected = filteredColumns.length > 0 && filteredColumns.every((c) => localSelected.has(c.id));
  const noneSelected = localSelected.size === 0;

  const toggle = (id: string) => {
    setLocalSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setLocalSelected((prev) => {
      const next = new Set(prev);
      filteredColumns.forEach((c) => next.add(c.id));
      return next;
    });
  };

  const deselectAll = () => {
    setLocalSelected((prev) => {
      const next = new Set(prev);
      filteredColumns.forEach((c) => next.delete(c.id));
      return next;
    });
  };

  const handleApply = () => {
    onApply(Array.from(localSelected));
    onClose();
  };

  const handleGenerate = () => {
    const ids = Array.from(localSelected);
    if (ids.length === 0) return;
    onApply(ids);
    onGenerate?.(ids);
    onClose();
  };

  return (
    <Modal visible={visible} onClose={onClose} title={title} scrollable={false}>
      <View style={styles.content}>
        <View style={[styles.searchRow, isRTL && styles.searchRowRTL]}>
          <MaterialCommunityIcons name="magnify" size={20} color={colors.gray500} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search columns..."
            placeholderTextColor={colors.gray500}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <View style={[styles.actionsRow, isRTL && styles.actionsRowRTL]}>
          <Pressable onPress={selectAll} style={styles.actionBtn}>
            <Text style={styles.actionBtnText}>Select All</Text>
          </Pressable>
          <Pressable onPress={deselectAll} style={styles.actionBtn}>
            <Text style={styles.actionBtnText}>Deselect All</Text>
          </Pressable>
        </View>

        <View style={styles.countRow}>
          <Text style={styles.countText}>
            {localSelected.size} of {totalCount} columns selected
          </Text>
        </View>

        <ScrollView style={styles.listScroll} showsVerticalScrollIndicator>
          {filteredColumns.length === 0 ? (
            <Text style={styles.emptyText}>No columns match your search.</Text>
          ) : (
            filteredColumns.map((col) => {
              const isSelected = localSelected.has(col.id);
              return (
                <Pressable
                  key={col.id}
                  style={[styles.row, isRTL && styles.rowRTL]}
                  onPress={() => toggle(col.id)}
                >
                  <Text style={styles.label} numberOfLines={1}>
                    {col.label}
                  </Text>
                  <MaterialCommunityIcons
                    name={isSelected ? "checkbox-marked" : "checkbox-blank-outline"}
                    size={24}
                    color={isSelected ? colors.primary : colors.gray400}
                  />
                </Pressable>
              );
            })
          )}
        </ScrollView>

        {noneSelected && (
          <Text style={styles.warningText}>Select at least one column to generate the report.</Text>
        )}

        <View style={[styles.footer, isRTL && styles.footerRTL]}>
          <Button
            title="Cancel"
            variant="outline"
            onPress={onClose}
            style={styles.footerBtn}
          />
          {showGenerateButton ? (
            <Button
              title="Generate"
              variant="primary"
              onPress={handleGenerate}
              disabled={noneSelected}
              style={styles.footerBtn}
            />
          ) : (
            <Button
              title="Apply"
              variant="primary"
              onPress={handleApply}
              disabled={noneSelected}
              style={styles.footerBtn}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing[4],
    maxHeight: 480,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: 12,
    marginBottom: spacing[4],
  },
  searchRowRTL: {
    flexDirection: "row-reverse",
  },
  searchIcon: {
    marginLeft: spacing[3],
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    fontSize: 16,
    color: colors.gray900,
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing[2],
    marginBottom: spacing[2],
  },
  actionsRowRTL: {
    flexDirection: "row-reverse",
  },
  actionBtn: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.primary,
  },
  countRow: {
    marginBottom: spacing[2],
  },
  countText: {
    fontSize: 13,
    color: colors.gray600,
  },
  listScroll: {
    maxHeight: 260,
    marginBottom: spacing[4],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.gray200,
  },
  rowRTL: {
    flexDirection: "row-reverse",
  },
  label: {
    flex: 1,
    fontSize: 15,
    color: colors.gray900,
  },
  emptyText: {
    fontSize: 14,
    color: colors.gray500,
    paddingVertical: spacing[4],
    textAlign: "center",
  },
  warningText: {
    fontSize: 13,
    color: colors.error,
    marginBottom: spacing[3],
  },
  footer: {
    flexDirection: "row",
    gap: spacing[3],
    justifyContent: "flex-end",
  },
  footerRTL: {
    flexDirection: "row-reverse",
  },
  footerBtn: {
    minWidth: 100,
  },
});
