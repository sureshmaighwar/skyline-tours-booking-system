/**
 * Column selector modal — compact sheet; reuses ReportColumnGrid for consistency.
 */
import React, { useState, useEffect } from "react";

import { View, Text, StyleSheet, I18nManager, Platform } from "react-native";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";

import { ReportColumnGrid } from "./ReportColumnGrid";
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
  const { t } = useTranslation();
  const [localSelected, setLocalSelected] = useState<string[]>(selectedIds);
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  useEffect(() => {
    if (visible) {
      setLocalSelected([...selectedIds]);
    }
  }, [visible, selectedIds]);

  const noneSelected = localSelected.length === 0;

  const handleApply = () => {
    onApply(localSelected);
    onClose();
  };

  const handleGenerate = () => {
    if (localSelected.length === 0) return;
    onApply(localSelected);
    onGenerate?.(localSelected);
    onClose();
  };

  return (
    <Modal visible={visible} onClose={onClose} title={title} scrollable={false}>
      <View style={styles.sheet}>
        <ReportColumnGrid
          columns={columns}
          selectedIds={localSelected}
          onSelectedIdsChange={setLocalSelected}
          searchPlaceholder={t("reports.search_columns")}
          selectAllLabel={t("reports.select_all")}
          deselectAllLabel={t("reports.deselect_all")}
          selectedSummary={t("reports.columns_selected", { n: localSelected.length, total: columns.length })}
          noResultsLabel={t("reports.no_column_match")}
        />

        {noneSelected ? (
          <Text style={styles.warningText}>{t("reports.select_at_least_one_column")}</Text>
        ) : null}

        <View style={[styles.footer, { flexDirection: rowDir }]}>
          <Button title={t("common.cancel")} variant="outline" onPress={onClose} style={styles.footerBtn} />
          {showGenerateButton ? (
            <Button
              title={t("reports.generate")}
              variant="primary"
              onPress={handleGenerate}
              disabled={noneSelected}
              style={styles.footerBtn}
            />
          ) : (
            <Button title={t("common.apply")} variant="primary" onPress={handleApply} disabled={noneSelected} style={styles.footerBtn} />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: spacing[4],
    paddingBottom: spacing[6],
    maxHeight: 520,
    ...(Platform.OS === "web"
      ? ({
          maxWidth: 560,
          width: "100%",
          alignSelf: "center",
          borderTopLeftRadius: radius["2xl"],
          borderTopRightRadius: radius["2xl"],
          boxShadow: "0 -8px 40px rgba(15, 23, 42, 0.12)",
        } as object)
      : {}),
    ...shadows.sm,
  },
  warningText: {
    ...typography.sm,
    color: colors.error,
    marginTop: spacing[3],
    marginBottom: spacing[2],
  },
  footer: {
    marginTop: spacing[4],
    gap: spacing[3],
    justifyContent: "flex-end",
    flexWrap: "wrap",
  },
  footerBtn: {
    minWidth: 108,
  },
});
