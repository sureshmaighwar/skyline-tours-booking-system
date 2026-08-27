import React from "react";
import { useTranslation } from "react-i18next";

import { CatalogHubModal } from "@/components/admin/catalog/CatalogHubModal";
import { RoomTypesCatalogPanel } from "@/components/admin/catalog/RoomTypesCatalogPanel";

export interface RoomTypesCatalogModalProps {
  visible: boolean;
  onClose: () => void;
}

export function RoomTypesCatalogModal({ visible, onClose }: RoomTypesCatalogModalProps) {
  const { t } = useTranslation();

  return (
    <CatalogHubModal
      visible={visible}
      onClose={onClose}
      icon="shape"
      title={t("admin.manage_room_types", { defaultValue: "Manage room types" })}
      subtitle={t("admin.room_types_modal_subtitle", {
        defaultValue: "Set default prices and defaults used when adding rooms.",
      })}
    >
      <RoomTypesCatalogPanel />
    </CatalogHubModal>
  );
}
