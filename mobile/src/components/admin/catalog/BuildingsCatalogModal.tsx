import React from "react";
import { useTranslation } from "react-i18next";

import { CatalogHubModal } from "@/components/admin/catalog/CatalogHubModal";
import { BuildingsCatalogPanel } from "@/components/admin/catalog/BuildingsCatalogPanel";

export interface BuildingsCatalogModalProps {
  visible: boolean;
  onClose: () => void;
}

export function BuildingsCatalogModal({ visible, onClose }: BuildingsCatalogModalProps) {
  const { t } = useTranslation();

  return (
    <CatalogHubModal
      visible={visible}
      onClose={onClose}
      icon="office-building"
      title={t("admin.manage_buildings_floors", { defaultValue: "Manage buildings & floors" })}
      subtitle={t("admin.buildings_modal_subtitle", {
        defaultValue: "Add buildings, then select one to manage its floors.",
      })}
    >
      <BuildingsCatalogPanel />
    </CatalogHubModal>
  );
}
