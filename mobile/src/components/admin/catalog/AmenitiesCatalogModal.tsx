import React from "react";
import { useTranslation } from "react-i18next";

import { CatalogHubModal } from "@/components/admin/catalog/CatalogHubModal";
import { AmenitiesCatalogPanel } from "@/components/admin/catalog/AmenitiesCatalogPanel";

export interface AmenitiesCatalogModalProps {
  visible: boolean;
  onClose: () => void;
}

export function AmenitiesCatalogModal({ visible, onClose }: AmenitiesCatalogModalProps) {
  const { t } = useTranslation();

  return (
    <CatalogHubModal
      visible={visible}
      onClose={onClose}
      icon="sofa"
      title={t("admin.manage_amenities", { defaultValue: "Manage amenities" })}
      subtitle={t("admin.amenities_modal_subtitle", {
        defaultValue: "Add or edit amenities used when assigning rooms. Changes apply to new selections immediately.",
      })}
    >
      <AmenitiesCatalogPanel />
    </CatalogHubModal>
  );
}
